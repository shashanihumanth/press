import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);
ScrollTrigger.config({ ignoreMobileResize: true });

const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
const finePointerQuery = window.matchMedia('(pointer: fine)');

/** Detected once for the lifetime of the page. */
export const prefersReducedMotion = reducedMotionQuery.matches;
export const MOTION_ENABLED = !prefersReducedMotion;
export const FINE_POINTER = finePointerQuery.matches;

/**
 * Height and pin CSS applies only once motion is approved, so the static page
 * and reduced-motion layout never inherit the tall scroll sections.
 */
export function enableMotionStyles(): void {
  if (MOTION_ENABLED) document.documentElement.classList.add('motion-enabled');
}

/** Refresh once after fonts and art have settled the final layout. */
export async function refreshScrollOnFontsReady(): Promise<void> {
  if (!MOTION_ENABLED) return;
  try {
    await document.fonts.ready;
  } catch {
    // Font loading is best-effort; layout still refreshes below.
  }
  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => resolve());
  });
  ScrollTrigger.refresh();
}

export { gsap, ScrollTrigger };
