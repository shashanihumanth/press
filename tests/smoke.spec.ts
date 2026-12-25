import { expect, test, type Page } from '@playwright/test';

async function gotoHome(page: Page): Promise<void> {
  await page.goto('/');
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  await expect(page.locator('.poster-card')).toHaveCount(6);
}

for (const viewport of [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'mobile', width: 390, height: 844 },
] as const) {
  test(`loads cleanly at ${viewport.name} ${viewport.width}×${viewport.height}`, async ({
    page,
  }) => {
    const problems: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') problems.push(`console: ${message.text()}`);
    });
    page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
    page.on('requestfailed', (request) => {
      problems.push(`requestfailed: ${request.url()} (${request.failure()?.errorText ?? 'unknown'})`);
    });
    page.on('response', (response) => {
      if (response.status() >= 400) {
        problems.push(`response ${response.status()}: ${response.url()}`);
      }
    });

    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await gotoHome(page);
    await page.waitForTimeout(400);

    expect(problems).toEqual([]);
  });
}

test('required landmarks, headings, and skip link exist', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoHome(page);

  await expect(page.getByRole('banner')).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Primary' })).toBeVisible();
  await expect(page.getByRole('main')).toBeVisible();
  await expect(page.getByRole('contentinfo')).toBeVisible();
  await expect(page.locator('.skip-link')).toHaveAttribute('href', '#main');
  await expect(page.getByRole('heading', { level: 1, name: 'Press', exact: true })).toBeVisible();
  await expect(
    page.getByRole('heading', { level: 2, name: 'Anatomy of a print' }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { level: 2, name: 'Any poster. Every impression.' }),
  ).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Paper with a pulse.' })).toBeVisible();
  await expect(
    page.getByRole('heading', { level: 2, name: 'Have something worth printing?' }),
  ).toBeVisible();

  await expect(
    page.getByRole('region', { name: 'Anatomy of a print', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('region', { name: 'Any poster. Every impression.', exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('region', { name: 'Paper with a pulse.', exact: true })).toBeVisible();

  await expect(page.locator('.section-index')).toHaveText(['01', '02', '03']);
});

test('six poster cards render distinct, nonempty procedural art and no images', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoHome(page);

  const cards = page.locator('.poster-card');
  await expect(cards).toHaveCount(6);
  await expect(page.locator('img')).toHaveCount(0);

  const markup = new Set<string>();
  for (let index = 0; index < 6; index += 1) {
    const card = cards.nth(index);
    await expect(card).toBeVisible();
    const visual = card.locator('.poster-art svg, .poster-art canvas').first();
    await expect(visual).toBeVisible();
    const box = await visual.boundingBox();
    expect(box?.width ?? 0).toBeGreaterThan(50);
    expect(box?.height ?? 0).toBeGreaterThan(50);
    const content = await card.locator('.poster-art').innerHTML();
    expect(content.length).toBeGreaterThan(100);
    markup.add(content);
  }
  expect(markup.size).toBe(6);
});

test('no horizontal overflow from 320px through 1440px', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoHome(page);

  for (const viewport of [
    { width: 320, height: 720 },
    { width: 390, height: 844 },
    { width: 768, height: 1024 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(viewport);
    await page.waitForTimeout(250);

    const result = await page.evaluate(() => {
      const viewportWidth = window.innerWidth;
      const offenders: string[] = [];
      for (const element of document.querySelectorAll<HTMLElement>('body *')) {
        if (!(element instanceof HTMLElement)) continue;
        if (element.closest('.sr-only, .svg-defs, [aria-hidden="true"]')) continue;
        const style = getComputedStyle(element);
        if (style.display === 'none' || style.visibility === 'hidden') continue;
        const rect = element.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;
        if (rect.right > viewportWidth + 1 || rect.left < -1) {
          const classes =
            typeof element.className === 'string' ? element.className.trim().split(/\s+/).join('.') : '';
          offenders.push(
            `${element.tagName.toLowerCase()}${classes ? `.${classes}` : ''} left=${rect.left.toFixed(1)} right=${rect.right.toFixed(1)}`,
          );
        }
      }
      return {
        viewportWidth,
        scrollWidth: document.documentElement.scrollWidth,
        offenders: offenders.slice(0, 10),
      };
    });

    expect(
      result.scrollWidth,
      `document scrollWidth at ${viewport.width}px, offenders: ${result.offenders.join(', ')}`,
    ).toBeLessThanOrEqual(result.viewportWidth);
    expect(
      result.offenders,
      `elements exceeding viewport at ${viewport.width}px`,
    ).toEqual([]);
  }
});

test('makes no requests outside the origin', async ({ page }) => {
  const external: string[] = [];
  await page.setViewportSize({ width: 1440, height: 900 });
  page.on('request', (request) => {
    const url = request.url();
    if (
      !url.startsWith('http://127.0.0.1:4173/') &&
      !url.startsWith('data:') &&
      !url.startsWith('blob:')
    ) {
      external.push(url);
    }
  });

  await gotoHome(page);
  await page.waitForTimeout(500);
  expect(external).toEqual([]);
});

test('stock matrix has four complete rows and a stock-sample mailto CTA', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoHome(page);

  const rows = page.locator('.stock-table tbody tr');
  await expect(rows).toHaveCount(4);

  await expect(rows.nth(0)).toContainText('Cotton Rag');
  await expect(rows.nth(0)).toContainText('320gsm');
  await expect(rows.nth(0)).toContainText('Soft tooth, warm white, 100% cotton');
  await expect(rows.nth(0)).toContainText('Matte, deckle-friendly');
  await expect(rows.nth(0)).toContainText('Fine-art editions and exhibition posters');
  await expect(rows.nth(1)).toContainText('Uncoated Natural');
  await expect(rows.nth(2)).toContainText('Recycled Kraft');
  await expect(rows.nth(3)).toContainText('Newsprint');

  for (const row of await rows.all()) {
    await expect(row).toBeVisible();
  }

  const cta = page.getByRole('link', { name: 'Request stock samples' });
  await expect(cta).toHaveAttribute('href', /^mailto:studio@press\.example\?subject=/);
});

test('paper grain overlay is a 0.035 opacity feTurbulence SVG', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoHome(page);

  const grain = page.locator('.grain');
  await expect(grain).toHaveCSS('opacity', '0.035');
  await expect(grain).toHaveCSS('pointer-events', 'none');
  await expect(grain.locator('feTurbulence')).toHaveCount(1);
});

test('static page keeps the press, finished print, captions, readout, and note without JavaScript', async ({
  browser,
}) => {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    viewport: { width: 1440, height: 900 },
    baseURL: 'http://127.0.0.1:4173',
  });
  const page = await context.newPage();
  await page.goto('/');

  await expect(page.locator('[data-press-host] svg')).toHaveCount(1);
  await expect(page.locator('.anatomy-plate')).toHaveCount(4);
  await expect(page.locator('.anatomy__contrast')).toHaveCSS('opacity', '1');
  await expect(page.locator('.anatomy-step')).toHaveCount(3);
  await expect(page.locator('[data-readout-status]')).toHaveText('PRINTED');
  await expect(page.locator('[data-readout-pressure]')).toHaveText('420');
  await expect(page.locator('[data-readout-register]')).toHaveText('0.00');
  await expect(page.locator('.readout')).toContainText('320 GSM COTTON');
  await expect(page.locator('.noscript-note')).toBeVisible();
  await expect(page.locator('.stock-table tbody tr')).toHaveCount(4);
  await expect(page.getByRole('link', { name: 'Request stock samples' })).toHaveAttribute(
    'href',
    /^mailto:studio@press\.example/,
  );

  await context.close();
});
