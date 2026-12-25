import { mountPosterArt } from '../art/index';
import type { ArtHandle, Format, Poster } from '../art/types';
import { artboardFor, formatDimensions, formatRatio } from '../lib/formats';
import { posterInquiry } from '../lib/inquiry';
import { prefersReducedMotion } from './motion';

export interface PosterDialog {
  open(poster: Poster, trigger: HTMLElement): void;
}

type SpecKey = 'format' | 'paper' | 'ink' | 'finish' | 'turnaround';

/**
 * Native modal dialog for poster inspection. Owns art mounting, scroll lock,
 * focus return, and the prefilled inquiry link.
 */
export function initPosterDialog(getFormat: () => Format): PosterDialog {
  const dialog = document.querySelector<HTMLDialogElement>('[data-poster-dialog]');
  if (!dialog) throw new Error('Poster dialog shell is missing');

  const closeButton = dialog.querySelector<HTMLButtonElement>('[data-dialog-close]');
  const titleEl = dialog.querySelector<HTMLElement>('[data-dialog-title]');
  const categoryEl = dialog.querySelector<HTMLElement>('[data-dialog-category]');
  const descriptionEl = dialog.querySelector<HTMLElement>('[data-dialog-description]');
  const sheetEl = dialog.querySelector<HTMLElement>('[data-dialog-sheet]');
  const artHost = dialog.querySelector<HTMLElement>('[data-dialog-art]');
  const inquiryLink = dialog.querySelector<HTMLAnchorElement>('[data-dialog-inquiry]');
  const specEls: Record<SpecKey, HTMLElement | null> = {
    format: dialog.querySelector<HTMLElement>('[data-dialog-spec="format"]'),
    paper: dialog.querySelector<HTMLElement>('[data-dialog-spec="paper"]'),
    ink: dialog.querySelector<HTMLElement>('[data-dialog-spec="ink"]'),
    finish: dialog.querySelector<HTMLElement>('[data-dialog-spec="finish"]'),
    turnaround: dialog.querySelector<HTMLElement>('[data-dialog-spec="turnaround"]'),
  };

  if (
    !closeButton ||
    !titleEl ||
    !categoryEl ||
    !descriptionEl ||
    !sheetEl ||
    !artHost ||
    !inquiryLink ||
    Object.values(specEls).some((element) => element === null)
  ) {
    throw new Error('Poster dialog is missing required elements');
  }

  let opener: HTMLElement | null = null;
  let artHandle: ArtHandle | null = null;
  let lockedScrollY = 0;

  const destroyArt = (): void => {
    artHandle?.destroy();
    artHandle = null;
    artHost.replaceChildren();
  };

  const handleClose = (): void => {
    document.documentElement.classList.remove('dialog-open');
    destroyArt();
    if (Math.abs(window.scrollY - lockedScrollY) > 1) {
      window.scrollTo(0, lockedScrollY);
    }
    const trigger = opener;
    opener = null;
    if (trigger && document.contains(trigger)) trigger.focus();
  };

  const open = (poster: Poster, trigger: HTMLElement): void => {
    const format = getFormat();
    const dimensions = formatDimensions(format);

    destroyArt();
    opener = trigger;
    titleEl.textContent = poster.title;
    categoryEl.textContent = poster.category;
    descriptionEl.textContent = poster.description;
    specEls.format!.textContent = `${format.label} · ${dimensions}`;
    specEls.paper!.textContent = poster.paper;
    specEls.ink!.textContent = `${poster.inkPasses} ${poster.inkPasses === 1 ? 'pass' : 'passes'}`;
    specEls.finish!.textContent = poster.finish;
    specEls.turnaround!.textContent = poster.turnaround;
    sheetEl.style.setProperty('--sheet-ratio', String(formatRatio(format)));
    sheetEl.style.setProperty('--sheet-scale', String(format.scale));
    dialog.dataset.posterId = poster.id;
    dialog.dataset.format = format.key;
    inquiryLink.href = posterInquiry(poster, format).href;

    lockedScrollY = window.scrollY;
    document.documentElement.classList.add('dialog-open');
    if (!dialog.open) dialog.showModal();
    closeButton.focus();
    artHandle = mountPosterArt(poster.id, artHost, artboardFor(format), {
      reducedMotion: prefersReducedMotion,
    });
  };

  closeButton.addEventListener('click', () => {
    if (dialog.open) dialog.close();
  });

  dialog.addEventListener('click', (event) => {
    if (event.target === dialog && dialog.open) dialog.close();
  });

  dialog.addEventListener('close', handleClose);

  return { open };
}
