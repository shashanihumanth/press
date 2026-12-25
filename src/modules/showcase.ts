import { mountPosterArt } from '../art/index';
import type { ArtHandle, FilterCategory, Format, FormatKey, Poster } from '../art/types';
import { FILTER_CATEGORIES, POSTERS } from '../data/posters';
import {
  CUSTOM_DEFAULT,
  artboardFor,
  clampCustom,
  formatDimensions,
  formatFor,
  formatRatio,
  formatReadout,
  parseDimension,
} from '../lib/formats';
import { prefersReducedMotion } from './motion';
import { initPosterDialog } from './poster-dialog';

interface Card {
  poster: Poster;
  el: HTMLButtonElement;
  artHost: HTMLElement;
  dimensionsEl: HTMLElement;
  mountedKey: string | null;
  art: ArtHandle | null;
}

function createCard(poster: Poster, format: Format): Card {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'poster-card';
  el.dataset.posterId = poster.id;
  el.dataset.category = poster.category;
  el.dataset.format = format.key;
  el.dataset.dimensions = formatDimensions(format);
  el.setAttribute('aria-haspopup', 'dialog');

  const description =
    poster.id === 'night-signal'
      ? `<span class="sr-only">${poster.description}</span>`
      : '';

  el.innerHTML = `
    <span class="poster-mount sheet-frame">
      <span class="poster-sheet sheet">
        <span class="poster-art" data-card-art aria-hidden="true"></span>
      </span>
    </span>
    <span class="poster-card__body">
      <span class="poster-card__meta">
        <span class="poster-card__category">${poster.category}</span>
        <span class="poster-card__dimensions" data-card-dimensions>${formatDimensions(format)}</span>
      </span>
      <span class="poster-card__title">${poster.title}</span>
      <span class="poster-card__hint">View specs <span aria-hidden="true">+</span></span>
      ${description}
    </span>`;

  const artHost = el.querySelector<HTMLElement>('[data-card-art]');
  const dimensionsEl = el.querySelector<HTMLElement>('[data-card-dimensions]');
  if (!artHost || !dimensionsEl) throw new Error('Poster card template is incomplete');

  return { poster, el, artHost, dimensionsEl, mountedKey: null, art: null };
}

export function initShowcase(): void {
  const root = document.querySelector<HTMLElement>('[data-showcase]');
  if (!root) return;

  const grid = root.querySelector<HTMLElement>('[data-poster-grid]');
  const readoutEl = root.querySelector<HTMLElement>('[data-format-readout]');
  const countEl = root.querySelector<HTMLElement>('[data-result-count]');
  const customPanel = root.querySelector<HTMLElement>('[data-custom-format]');
  const widthInput = root.querySelector<HTMLInputElement>('[data-custom-width]');
  const heightInput = root.querySelector<HTMLInputElement>('[data-custom-height]');
  const hintEl = root.querySelector<HTMLElement>('[data-custom-hint]');
  const filterButtons = [...root.querySelectorAll<HTMLButtonElement>('[data-filter]')];
  const formatButtons = [...root.querySelectorAll<HTMLButtonElement>('[data-format-key]')];

  if (
    !grid ||
    !readoutEl ||
    !countEl ||
    !customPanel ||
    !widthInput ||
    !heightInput ||
    !hintEl
  ) {
    return;
  }

  const defaultHint = hintEl.textContent ?? '';
  const dialog = initPosterDialog(() => currentFormat);

  let currentFormat: Format = formatFor('a3');
  let customSize: { width: number; height: number } = { ...CUSTOM_DEFAULT };
  let customDebounce: number | undefined;

  const cards: Card[] = POSTERS.map((poster) => createCard(poster, currentFormat));

  const setHint = (message: string, isError = false): void => {
    hintEl.textContent = message;
    hintEl.classList.toggle('is-error', isError);
  };

  const resetCustomFeedback = (): void => {
    widthInput.setAttribute('aria-invalid', 'false');
    heightInput.setAttribute('aria-invalid', 'false');
    setHint(defaultHint);
  };

  const writeCustomInputs = (): void => {
    const widthValue = String(customSize.width);
    const heightValue = String(customSize.height);
    if (widthInput.value !== widthValue) widthInput.value = widthValue;
    if (heightInput.value !== heightValue) heightInput.value = heightValue;
  };

  const mountArt = (card: Card, format: Format): void => {
    const dimensions = formatDimensions(format);
    card.el.dataset.format = format.key;
    card.el.dataset.dimensions = dimensions;
    card.dimensionsEl.textContent = dimensions;

    const key = format.isCustom ? `custom:${format.width}x${format.height}` : 'iso';
    if (card.mountedKey === key && card.art) return;

    card.art?.destroy();
    card.artHost.replaceChildren();
    card.art = mountPosterArt(card.poster.id, card.artHost, artboardFor(format), {
      reducedMotion: prefersReducedMotion,
    });
    card.mountedKey = key;
  };

  const setFormat = (next: Format, syncInputs = true): void => {
    currentFormat = next;
    root.dataset.format = next.key;
    root.style.setProperty('--sheet-ratio', String(formatRatio(next)));
    root.style.setProperty('--sheet-scale', String(next.scale));
    readoutEl.textContent = formatReadout(next);

    for (const button of formatButtons) {
      button.setAttribute('aria-pressed', String(button.dataset.formatKey === next.key));
    }

    customPanel.hidden = !next.isCustom;
    if (next.isCustom && syncInputs) writeCustomInputs();

    for (const card of cards) {
      card.el.dataset.format = next.key;
      card.el.dataset.dimensions = formatDimensions(next);
      card.dimensionsEl.textContent = formatDimensions(next);
      if (!card.el.hidden) mountArt(card, next);
    }
  };

  const applyFilter = (next: FilterCategory, animate: boolean): void => {
    root.dataset.filter = next.toLowerCase();
    for (const button of filterButtons) {
      const key = (button.dataset.filter ?? '').toLowerCase();
      button.setAttribute('aria-pressed', String(key === next.toLowerCase()));
    }

    let visible = 0;
    for (const card of cards) {
      const matches = next === 'All' || card.poster.category === next;
      card.el.hidden = !matches;
      if (!matches) continue;

      visible += 1;
      mountArt(card, currentFormat);
      if (animate && !prefersReducedMotion) {
        card.el.animate(
          [
            { opacity: 0, transform: 'translateY(10px)' },
            { opacity: 1, transform: 'translateY(0)' },
          ],
          { duration: 320, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' },
        );
      }
    }

    countEl.textContent = `Showing ${visible} of ${POSTERS.length} studies`;
  };

  const applyCustomFormat = (): void => {
    currentFormat = formatFor('custom', customSize);
    setFormat(currentFormat, false);
  };

  const applyLiveCustom = (): void => {
    const width = parseDimension(widthInput.value, 'Width');
    const height = parseDimension(heightInput.value, 'Height');
    widthInput.setAttribute('aria-invalid', String(!width.valid));
    heightInput.setAttribute('aria-invalid', String(!height.valid));

    if (!width.valid || !height.valid) {
      const message = width.error ?? height.error ?? defaultHint;
      setHint(`Check the format: ${message}`, true);
      return;
    }

    customSize = { width: width.value!, height: height.value! };
    setHint(defaultHint);
    applyCustomFormat();
  };

  const commitValue = (raw: string, lastValid: number): number => {
    const trimmed = raw.trim();
    if (trimmed === '') return lastValid;
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) return lastValid;
    return clampCustom(parsed);
  };

  const commitCustom = (): void => {
    window.clearTimeout(customDebounce);
    const width = parseDimension(widthInput.value, 'Width');
    const height = parseDimension(heightInput.value, 'Height');
    const nextWidth = width.valid
      ? width.value!
      : commitValue(widthInput.value, customSize.width);
    const nextHeight = height.valid
      ? height.value!
      : commitValue(heightInput.value, customSize.height);

    customSize = { width: nextWidth, height: nextHeight };
    widthInput.value = String(nextWidth);
    heightInput.value = String(nextHeight);
    resetCustomFeedback();
    if (currentFormat.isCustom) applyCustomFormat();
  };

  const onCustomInput = (): void => {
    if (!currentFormat.isCustom) return;
    window.clearTimeout(customDebounce);
    customDebounce = window.setTimeout(applyLiveCustom, 120);
  };

  for (const card of cards) {
    grid.append(card.el);
    card.el.addEventListener('click', () => dialog.open(card.poster, card.el));
  }

  for (const button of filterButtons) {
    button.addEventListener('click', () => {
      const key = (button.dataset.filter ?? '').toLowerCase();
      const label = FILTER_CATEGORIES.find((category) => category.toLowerCase() === key);
      if (!label) return;
      applyFilter(label, true);
    });
  }

  for (const button of formatButtons) {
    button.addEventListener('click', () => {
      const key = button.dataset.formatKey as FormatKey | undefined;
      if (!key) return;
      window.clearTimeout(customDebounce);
      resetCustomFeedback();
      if (key === 'custom') {
        setFormat(formatFor('custom', customSize), true);
      } else {
        setFormat(formatFor(key, customSize), false);
      }
    });
  }

  for (const input of [widthInput, heightInput]) {
    input.addEventListener('input', onCustomInput);
    input.addEventListener('blur', commitCustom);
    input.addEventListener('change', commitCustom);
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        commitCustom();
      }
    });
  }

  setFormat(formatFor('a3', customSize), false);
  applyFilter('All', false);
}
