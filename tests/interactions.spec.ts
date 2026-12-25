import { expect, test, type Page } from '@playwright/test';

async function gotoHome(page: Page, reducedMotion: 'reduce' | 'no-preference' = 'no-preference') {
  await page.emulateMedia({ reducedMotion });
  await page.goto('/');
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  await expect(page.locator('.poster-card')).toHaveCount(6);
}

async function scrollAnatomyTo(page: Page, progress: number): Promise<void> {
  await page.evaluate((targetProgress) => {
    const section = document.querySelector<HTMLElement>('[data-anatomy]');
    if (!section) throw new Error('Anatomy section missing');
    const top = section.getBoundingClientRect().top + window.scrollY;
    const travel = section.offsetHeight - window.innerHeight;
    window.scrollTo(0, top + travel * targetProgress);
  }, progress);
}

test('every category filter returns its expected count and pressed state', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoHome(page);

  const cases = [
    ['All', 6],
    ['Exhibition', 1],
    ['Typographic', 1],
    ['Botanical', 1],
    ['Architectural', 2],
    ['Concert', 1],
  ] as const;

  for (const [label, count] of cases) {
    const button = page.getByRole('button', { name: label, exact: true });
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'true');

    for (const [otherLabel] of cases) {
      if (otherLabel === label) continue;
      await expect(
        page.getByRole('button', { name: otherLabel, exact: true }),
      ).toHaveAttribute('aria-pressed', 'false');
    }

    await expect(page.locator('.poster-card:not([hidden])')).toHaveCount(count);
    await expect(page.locator('.poster-card[hidden]')).toHaveCount(6 - count);
    await expect(page.locator('[data-result-count]')).toHaveText(`Showing ${count} of 6 studies`);
  }
});

test('A3, A2, B1, and custom formats update readout, dimensions, scale, and art', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoHome(page);

  const readout = page.locator('[data-format-readout]');
  const card = page.locator('.poster-card[data-poster-id="counterform"]');
  const sheet = card.locator('.poster-sheet');

  await expect(readout).toHaveText('FORMAT A3 · 297 × 420 MM');
  const a3 = await sheet.boundingBox();
  expect(a3).not.toBeNull();

  await page.getByRole('button', { name: 'A2', exact: true }).click();
  await expect(readout).toHaveText('FORMAT A2 · 420 × 594 MM');
  await expect(card.locator('[data-card-dimensions]')).toHaveText('420 × 594 mm');
  const a2 = await sheet.boundingBox();
  expect(a2!.width).toBeGreaterThan(a3!.width);
  expect(a2!.height).toBeGreaterThan(a3!.height);

  await page.getByRole('button', { name: 'B1', exact: true }).click();
  await expect(readout).toHaveText('FORMAT B1 · 707 × 1000 MM');
  const b1 = await sheet.boundingBox();
  expect(b1!.width).toBeGreaterThan(a2!.width);
  expect(b1!.height).toBeGreaterThan(a2!.height);

  // ISO formats reuse one canonical ISO artboard.
  await expect(card.locator('.poster-art svg')).toHaveAttribute('viewBox', '0 0 297 420');

  await page.getByRole('button', { name: 'Custom', exact: true }).click();
  const customPanel = page.locator('[data-custom-format]');
  const widthInput = page.locator('#custom-width');
  const heightInput = page.locator('#custom-height');
  await expect(customPanel).toBeVisible();
  await expect(widthInput).toHaveValue('500');
  await expect(heightInput).toHaveValue('700');
  await expect(readout).toHaveText('FORMAT CUSTOM · 500 × 700 MM');

  await widthInput.fill('600');
  await heightInput.fill('900');
  await expect(readout).toHaveText('FORMAT CUSTOM · 600 × 900 MM');
  await expect(card.locator('[data-card-dimensions]')).toHaveText('600 × 900 mm');
  const tall = await sheet.boundingBox();
  expect(tall!.height / tall!.width).toBeGreaterThan(1.4);
  await expect(card.locator('.poster-art svg')).toHaveAttribute('viewBox', '0 0 600 900');

  await widthInput.fill('900');
  await heightInput.fill('300');
  await expect(readout).toHaveText('FORMAT CUSTOM · 900 × 300 MM');
  const landscape = await sheet.boundingBox();
  expect(landscape!.width / landscape!.height).toBeGreaterThan(2.5);
  await expect(card.locator('.poster-art svg')).toHaveAttribute('viewBox', '0 0 900 300');

  // Hidden cards pick up the new ratio when they become visible again.
  await page.getByRole('button', { name: 'Botanical', exact: true }).click();
  await expect(page.locator('.poster-card[data-poster-id="herbarium"]')).toBeVisible();
  await expect(
    page.locator('.poster-card[data-poster-id="herbarium"] .poster-art svg'),
  ).toHaveAttribute('viewBox', '0 0 900 300');
});

test('custom inputs clamp on blur, retain the last valid size when empty, and report errors', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoHome(page);

  await page.getByRole('button', { name: 'Custom', exact: true }).click();
  const widthInput = page.locator('#custom-width');
  const heightInput = page.locator('#custom-height');
  const readout = page.locator('[data-format-readout]');
  const hint = page.locator('[data-custom-hint]');

  await widthInput.fill('50');
  await widthInput.blur();
  await expect(widthInput).toHaveValue('100');
  await expect(readout).toHaveText('FORMAT CUSTOM · 100 × 700 MM');

  await heightInput.fill('2000');
  await heightInput.blur();
  await expect(heightInput).toHaveValue('1200');
  await expect(readout).toHaveText('FORMAT CUSTOM · 100 × 1200 MM');

  await heightInput.fill('');
  await heightInput.blur();
  await expect(heightInput).toHaveValue('1200');
  await expect(readout).toHaveText('FORMAT CUSTOM · 100 × 1200 MM');

  await widthInput.fill('50');
  await expect(hint).toContainText('between 100 and 1200');
  await expect(widthInput).toHaveAttribute('aria-invalid', 'true');
  await expect(readout).toHaveText('FORMAT CUSTOM · 100 × 1200 MM');

  await widthInput.fill('640');
  await expect(hint).not.toContainText('Check the format');
  await expect(widthInput).toHaveAttribute('aria-invalid', 'false');
  await expect(readout).toHaveText('FORMAT CUSTOM · 640 × 1200 MM');
});

test('poster dialog opens at the current format, closes with Esc and backdrop, and restores focus', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoHome(page);

  await page.getByRole('button', { name: 'A2', exact: true }).click();
  const card = page.locator('.poster-card[data-poster-id="counterform"]');
  const dialog = page.locator('dialog[data-poster-dialog]');

  await card.click();
  await expect(dialog).toBeVisible();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.locator('html')).toHaveClass(/dialog-open/);

  await expect(dialog.locator('[data-dialog-title]')).toHaveText('Counterform');
  await expect(dialog.locator('[data-dialog-category]')).toHaveText('Exhibition');
  await expect(dialog.locator('[data-dialog-spec="format"]')).toHaveText('A2 · 420 × 594 mm');
  await expect(dialog.locator('[data-dialog-spec="paper"]')).toHaveText('Cotton Rag 320gsm');
  await expect(dialog.locator('[data-dialog-spec="ink"]')).toHaveText('3 passes');
  await expect(dialog.locator('[data-dialog-spec="finish"]')).toHaveText('Deckled edge');
  await expect(dialog.locator('[data-dialog-spec="turnaround"]')).toHaveText('5 working days');
  await expect(dialog.locator('.dialog-art svg')).toBeVisible();
  await expect(
    dialog.getByRole('link', { name: 'Inquire about this print' }),
  ).toHaveAttribute('href', /^mailto:studio@press\.example\?subject=/);

  const closeButton = dialog.getByRole('button', { name: 'Close poster inspection' });
  await expect(closeButton).toBeFocused();

  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  await expect(card).toBeFocused();
  await expect(page.locator('html')).not.toHaveClass(/dialog-open/);

  await card.click();
  await expect(dialog).toBeVisible();
  await page.mouse.click(8, 8);
  await expect(dialog).not.toBeVisible();
  await expect(card).toBeFocused();
});

test('poster, stock, and general inquiry links carry encoded details', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoHome(page);

  await page.getByRole('button', { name: 'Custom', exact: true }).click();
  await page.locator('#custom-width').fill('600');
  await page.locator('#custom-height').fill('900');
  await expect(page.locator('[data-format-readout]')).toHaveText(
    'FORMAT CUSTOM · 600 × 900 MM',
  );

  const card = page.locator('.poster-card[data-poster-id="herbarium"]');
  await card.click();
  const dialog = page.locator('dialog[data-poster-dialog]');
  const href = await dialog
    .getByRole('link', { name: 'Inquire about this print' })
    .getAttribute('href');
  expect(href).toBeTruthy();
  expect(href).toContain('%20');

  const url = new URL(href!);
  expect(url.protocol).toBe('mailto:');
  expect(url.pathname).toBe('studio@press.example');
  expect(url.searchParams.get('subject')).toBe('Print inquiry: Herbarium No. 7');
  const body = url.searchParams.get('body') ?? '';
  expect(body).toContain('Herbarium No. 7');
  expect(body).toContain('Botanical');
  expect(body).toContain('Format: Custom');
  expect(body).toContain('Dimensions: 600 × 900 mm');
  expect(body).toContain('Paper: Uncoated Natural 250gsm');
  expect(body).toContain('Ink passes: 4');
  expect(body).toContain('Finish: Hand-torn edge');
  expect(body).toContain('Turnaround: 7 working days');

  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();

  const stockHref = await page
    .getByRole('link', { name: 'Request stock samples' })
    .getAttribute('href');
  expect(stockHref).toBeTruthy();
  const stockUrl = new URL(stockHref!);
  expect(stockUrl.protocol).toBe('mailto:');
  expect(stockUrl.pathname).toBe('studio@press.example');
  expect(stockUrl.searchParams.get('subject')).toBe('Stock samples request');
  const stockBody = stockUrl.searchParams.get('body') ?? '';
  for (const stock of ['Cotton Rag', 'Uncoated Natural', 'Recycled Kraft', 'Newsprint']) {
    expect(stockBody).toContain(stock);
  }
  expect(stockBody).toContain('320gsm');

  const generalHref = await page
    .getByRole('link', { name: /Start an inquiry/ })
    .getAttribute('href');
  expect(generalHref).toBeTruthy();
  const generalUrl = new URL(generalHref!);
  expect(generalUrl.protocol).toBe('mailto:');
  expect(generalUrl.pathname).toBe('studio@press.example');
  expect(generalUrl.searchParams.get('subject')).toBe('Project inquiry');
});

test('anatomy pins on desktop for 300vh, separates with 3D transforms, and finishes registered', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoHome(page);

  const section = page.locator('.anatomy');
  await expect(page.locator('.pin-spacer')).toHaveCount(1);
  const height = await section.evaluate((element) => element.getBoundingClientRect().height);
  expect(height).toBeGreaterThan(900 * 2.9);
  expect(height).toBeLessThan(900 * 3.1);

  const plates = page.locator('.anatomy-plate');
  await expect(plates).toHaveCount(4);

  await scrollAnatomyTo(page, 0.5);
  await expect(page.locator('[data-readout-status]')).toHaveText('SEPARATE', { timeout: 5000 });
  await expect(page.locator('[data-readout-register]')).not.toHaveText('0.00', { timeout: 5000 });
  await expect(
    page.locator('.anatomy-step[data-anatomy-step="separate"]'),
  ).toHaveClass(/is-active/);

  const transforms = await plates.evaluateAll((elements) =>
    elements.map((element) => getComputedStyle(element).transform),
  );
  for (const transform of transforms) {
    expect(transform.startsWith('matrix3d(')).toBe(true);
  }

  const separated = await page.evaluate(() => {
    const print = document.querySelector<HTMLElement>('.anatomy__print')!.getBoundingClientRect();
    return [...document.querySelectorAll<HTMLElement>('.anatomy-plate')].map((element) => {
      const rect = element.getBoundingClientRect();
      return Math.abs(rect.left - print.left) + Math.abs(rect.top - print.top);
    });
  });
  expect(Math.max(...separated)).toBeGreaterThan(10);

  await scrollAnatomyTo(page, 1);
  await expect(page.locator('[data-readout-status]')).toHaveText('PRINTED', { timeout: 5000 });
  await expect(page.locator('[data-readout-pressure]')).toHaveText('420');
  await expect(page.locator('[data-readout-register]')).toHaveText('0.00');
  await expect(page.locator('.readout')).toContainText('320 GSM COTTON');
  await expect(
    page.locator('.anatomy-step[data-anatomy-step="register"]'),
  ).toHaveClass(/is-active/);

  const registered = await page.evaluate(() => {
    const print = document.querySelector<HTMLElement>('.anatomy__print')!.getBoundingClientRect();
    return [...document.querySelectorAll<HTMLElement>('.anatomy-plate')].map((element) => {
      const rect = element.getBoundingClientRect();
      return {
        left: Math.abs(rect.left - print.left),
        top: Math.abs(rect.top - print.top),
        width: Math.abs(rect.width - print.width),
        height: Math.abs(rect.height - print.height),
      };
    });
  });
  for (const box of registered) {
    expect(box.left).toBeLessThan(2);
    expect(box.top).toBeLessThan(2);
    expect(box.width).toBeLessThan(2);
    expect(box.height).toBeLessThan(2);
  }
});

test('anatomy uses the shorter 240vh travel on mobile and ends on the final readout', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await gotoHome(page);

  await expect(page.locator('.pin-spacer')).toHaveCount(1);
  const height = await page
    .locator('.anatomy')
    .evaluate((element) => element.getBoundingClientRect().height);
  expect(height).toBeGreaterThan(844 * 2.3);
  expect(height).toBeLessThan(844 * 2.5);

  await scrollAnatomyTo(page, 1);
  await expect(page.locator('[data-readout-status]')).toHaveText('PRINTED', { timeout: 5000 });
  await expect(page.locator('[data-readout-pressure]')).toHaveText('420');
  await expect(page.locator('[data-readout-register]')).toHaveText('0.00');
  await expect(page.locator('.readout')).toContainText('320 GSM COTTON');
  await expect(page.locator('.anatomy-plate')).toHaveCount(4);
});

test('reduced motion removes the pin and loops and shows the complete static state', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoHome(page, 'reduce');

  await expect(page.locator('.pin-spacer')).toHaveCount(0);
  await expect(page.locator('html')).not.toHaveClass(/motion-enabled/);

  const height = await page
    .locator('.anatomy')
    .evaluate((element) => element.getBoundingClientRect().height);
  expect(height).toBeLessThan(900 * 2.5);

  await expect(page.locator('.anatomy-step')).toHaveCount(3);
  for (const step of await page.locator('.anatomy-step').all()) {
    await expect(step).toBeVisible();
  }
  await expect(page.locator('[data-readout-status]')).toHaveText('PRINTED');
  await expect(page.locator('[data-readout-pressure]')).toHaveText('420');
  await expect(page.locator('[data-readout-register]')).toHaveText('0.00');
  await expect(page.locator('.readout')).toContainText('320 GSM COTTON');
  await expect(page.locator('.anatomy-plate')).toHaveCount(4);
  await expect(page.locator('.anatomy__contrast')).toHaveCSS('opacity', '1');

  await expect(page.locator('[data-press-host] svg')).toHaveCount(1);
  await page.mouse.move(700, 300);
  await page.waitForTimeout(350);
  const wordmarkTransform = await page
    .locator('[data-parallax="wordmark"]')
    .evaluate((element) => getComputedStyle(element).transform);
  expect(wordmarkTransform).toBe('none');

  await page.getByRole('button', { name: 'Botanical', exact: true }).click();
  await expect(page.locator('.poster-card:not([hidden])')).toHaveCount(1);

  await page.locator('.poster-card:not([hidden])').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).not.toBeVisible();

  const canvases = page.locator('canvas[data-playing]');
  for (const canvas of await canvases.all()) {
    await expect(canvas).toHaveAttribute('data-playing', 'false');
  }
});

test('Night Signal canvas pauses when filtered out, resumes when visible, and stops when the dialog closes', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoHome(page);

  const card = page.locator('.poster-card[data-poster-id="night-signal"]');
  const canvas = card.locator('canvas');
  await expect(canvas).toHaveCount(1);
  await card.scrollIntoViewIfNeeded();
  await expect(canvas).toHaveAttribute('data-playing', 'true');

  await page.getByRole('button', { name: 'Exhibition', exact: true }).click();
  await expect(card).toBeHidden();
  await expect(canvas).toHaveAttribute('data-playing', 'false');

  await page.getByRole('button', { name: 'All', exact: true }).click();
  await expect(card).toBeVisible();
  await card.scrollIntoViewIfNeeded();
  await expect(canvas).toHaveAttribute('data-playing', 'true');

  await page.getByRole('button', { name: 'Concert', exact: true }).click();
  await card.scrollIntoViewIfNeeded();
  await card.click();
  const dialog = page.locator('dialog[data-poster-dialog]');
  await expect(dialog).toBeVisible();
  const dialogCanvas = dialog.locator('canvas');
  await expect(dialogCanvas).toHaveCount(1);
  await expect(dialogCanvas).toHaveAttribute('data-playing', 'true');

  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  await expect(dialog.locator('canvas')).toHaveCount(0);
});

test('skip link is first in tab order and visible on focus', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoHome(page);

  await page.keyboard.press('Tab');
  const skipLink = page.locator('.skip-link');
  await expect(skipLink).toBeFocused();
  await expect(skipLink).toBeInViewport();
});

test('hero press animates in view, pauses offscreen, and answers a fine pointer', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoHome(page);

  const roller = page.locator('.press-roller').first();
  const readRoller = () => roller.evaluate((element) => getComputedStyle(element).transform);
  const initial = await readRoller();
  await expect.poll(readRoller, { timeout: 5000 }).not.toBe(initial);

  await page.locator('.site-footer').scrollIntoViewIfNeeded();
  await page.waitForTimeout(600);
  const pausedA = await readRoller();
  await page.waitForTimeout(500);
  const pausedB = await readRoller();
  expect(pausedB).toBe(pausedA);

  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(400);
  const wordmark = page.locator('[data-parallax="wordmark"]');
  const before = await wordmark.evaluate((element) => getComputedStyle(element).transform);
  const supportingCopy = page.locator('[data-parallax="copy"]').nth(1);
  const copyBefore = await supportingCopy.evaluate(
    (element) => getComputedStyle(element).transform,
  );
  const heroBox = await page.locator('.hero').boundingBox();
  expect(heroBox).not.toBeNull();
  await page.mouse.move(heroBox!.x + heroBox!.width * 0.85, heroBox!.y + heroBox!.height * 0.4);
  await expect
    .poll(() => wordmark.evaluate((element) => getComputedStyle(element).transform), {
      timeout: 3000,
    })
    .not.toBe(before);
  await expect
    .poll(() => supportingCopy.evaluate((element) => getComputedStyle(element).transform), {
      timeout: 3000,
    })
    .not.toBe(copyBefore);
});

test('dialog works as a bottom sheet on mobile and returns focus', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await gotoHome(page);

  const card = page.locator('.poster-card[data-poster-id="counterform"]');
  await card.scrollIntoViewIfNeeded();
  await card.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();

  const box = await dialog.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.width).toBeGreaterThan(380);
  expect(box!.y + box!.height).toBeGreaterThan(838);
  await expect(dialog.getByRole('button', { name: 'Close poster inspection' })).toBeFocused();
  await expect(page.locator('html')).toHaveClass(/dialog-open/);

  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  await expect(card).toBeFocused();
  await expect(page.locator('html')).not.toHaveClass(/dialog-open/);
});

test('every poster card opens its own dialog with specs and a prefilled inquiry link', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoHome(page);

  const expected = [
    {
      id: 'counterform',
      title: 'Counterform',
      category: 'Exhibition',
      paper: 'Cotton Rag 320gsm',
      ink: '3 passes',
      finish: 'Deckled edge',
      turnaround: '5 working days',
    },
    {
      id: 'herbarium',
      title: 'Herbarium No. 7',
      category: 'Botanical',
      paper: 'Uncoated Natural 250gsm',
      ink: '4 passes',
      finish: 'Hand-torn edge',
      turnaround: '7 working days',
    },
    {
      id: 'section-04',
      title: 'Section 04: Terrain',
      category: 'Architectural',
      paper: 'Cotton Rag 320gsm',
      ink: '3 passes',
      finish: 'Trimmed',
      turnaround: '6 working days',
    },
    {
      id: 'form-is-a-decision',
      title: 'Form Is a Decision',
      category: 'Typographic',
      paper: 'Uncoated Natural 250gsm',
      ink: '3 passes',
      finish: 'Trimmed',
      turnaround: '5 working days',
    },
    {
      id: 'night-signal',
      title: 'Night Signal',
      category: 'Concert',
      paper: 'Cotton Rag 320gsm',
      ink: '4 passes',
      finish: 'Deckled edge',
      turnaround: '6 working days',
    },
    {
      id: 'contour-study',
      title: 'Contour Study 03',
      category: 'Architectural',
      paper: 'Recycled Kraft 300gsm',
      ink: '2 passes',
      finish: 'Trimmed',
      turnaround: '4 working days',
    },
  ] as const;

  const dialog = page.locator('dialog[data-poster-dialog]');
  for (const entry of expected) {
    const card = page.locator(`.poster-card[data-poster-id="${entry.id}"]`);
    await card.scrollIntoViewIfNeeded();
    await card.click();
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('[data-dialog-title]')).toHaveText(entry.title);
    await expect(dialog.locator('[data-dialog-category]')).toHaveText(entry.category);
    await expect(dialog.locator('[data-dialog-spec="format"]')).toHaveText(
      'A3 · 297 × 420 mm',
    );
    await expect(dialog.locator('[data-dialog-spec="paper"]')).toHaveText(entry.paper);
    await expect(dialog.locator('[data-dialog-spec="ink"]')).toHaveText(entry.ink);
    await expect(dialog.locator('[data-dialog-spec="finish"]')).toHaveText(entry.finish);
    await expect(dialog.locator('[data-dialog-spec="turnaround"]')).toHaveText(
      entry.turnaround,
    );
    await expect(
      dialog.locator('[data-dialog-art] svg, [data-dialog-art] canvas'),
    ).toHaveCount(1);

    const href = await dialog
      .getByRole('link', { name: 'Inquire about this print' })
      .getAttribute('href');
    expect(href).toBeTruthy();
    const url = new URL(href!);
    expect(url.protocol).toBe('mailto:');
    expect(url.pathname).toBe('studio@press.example');
    expect(url.searchParams.get('subject')).toBe(`Print inquiry: ${entry.title}`);
    expect(url.searchParams.get('body')).toContain(entry.title);

    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();
    await expect(card).toBeFocused();
  }
});

test('stock rows highlight on hover without hiding any data', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoHome(page);

  const row = page.locator('.stock-table tbody tr').first();
  await row.scrollIntoViewIfNeeded();
  const swatch = row.locator('.stock-swatch');
  const rowBefore = await row.evaluate((element) => getComputedStyle(element).backgroundColor);
  const swatchBefore = await swatch.evaluate(
    (element) => getComputedStyle(element).transform,
  );
  const barBefore = await row.locator('th').evaluate(
    (element) => getComputedStyle(element, '::before').transform,
  );

  await row.hover();
  await expect
    .poll(() => row.evaluate((element) => getComputedStyle(element).backgroundColor))
    .not.toBe(rowBefore);
  await expect
    .poll(() => swatch.evaluate((element) => getComputedStyle(element).transform))
    .not.toBe(swatchBefore);
  await expect
    .poll(() =>
      row.locator('th').evaluate((element) => getComputedStyle(element, '::before').transform),
    )
    .not.toBe(barBefore);

  for (const text of [
    'Cotton Rag',
    '320gsm',
    'Soft tooth, warm white, 100% cotton',
    'Matte, deckle-friendly',
    'Fine-art editions and exhibition posters',
  ]) {
    await expect(row).toContainText(text);
  }
});

test('procedural poster text stays inside the sheet at landscape, tall, and extreme custom ratios', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoHome(page);
  await page.getByRole('button', { name: 'Custom', exact: true }).click();

  for (const [width, height] of [
    [900, 300],
    [400, 900],
    [700, 100],
    [100, 1200],
  ] as const) {
    await page.locator('#custom-width').fill(String(width));
    await page.locator('#custom-height').fill(String(height));
    await expect(page.locator('[data-format-readout]')).toHaveText(
      `FORMAT CUSTOM · ${width} × ${height} MM`,
    );

    const result = await page.evaluate(() => {
      const offenders: string[] = [];
      let maxOverflow = 0;
      for (const card of document.querySelectorAll<HTMLElement>('.poster-card')) {
        const svg = card.querySelector<SVGSVGElement>('.poster-art svg');
        if (!svg) continue;
        const sheetRect = svg.getBoundingClientRect();
        for (const text of svg.querySelectorAll<SVGTextElement>('text')) {
          const rect = text.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) continue;
          const overflow = Math.max(
            sheetRect.left - rect.left,
            rect.right - sheetRect.right,
            sheetRect.top - rect.top,
            rect.bottom - sheetRect.bottom,
          );
          maxOverflow = Math.max(maxOverflow, overflow);
          if (overflow > 1) {
            offenders.push(
              `${card.dataset.posterId} "${(text.textContent ?? '').slice(0, 28)}" by ${overflow.toFixed(1)}px`,
            );
          }
        }
      }
      return { offenders, maxOverflow };
    });

    expect(result.offenders, `${width}×${height}`).toEqual([]);
    expect(result.maxOverflow).toBeLessThan(1);
  }
});
