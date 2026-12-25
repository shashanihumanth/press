import { renderPressMachine } from '../art/press-machine';
import { FINE_POINTER, gsap, MOTION_ENABLED } from './motion';

const INK_KEYS = ['ink', 'vermilion', 'cobalt'] as const;

interface ParallaxLayer {
  element: HTMLElement;
  strengthX: number;
  strengthY: number;
}

export function initHero(): void {
  const hero = document.querySelector<HTMLElement>('.hero');
  const host = document.querySelector<HTMLElement>('[data-press-host]');
  if (!hero || !host) return;

  host.innerHTML = renderPressMachine();
  if (!MOTION_ENABLED) return;

  const timeline = createHeroTimeline(host);
  let inView = true;

  const sync = (): void => {
    if (inView && !document.hidden) timeline.play();
    else timeline.pause();
  };

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.target === hero) inView = entry.isIntersecting;
      }
      sync();
    },
    { threshold: 0.02 },
  );
  observer.observe(hero);
  document.addEventListener('visibilitychange', sync);
  sync();

  if (FINE_POINTER) initParallax(hero);
}

function createHeroTimeline(host: HTMLElement): gsap.core.Timeline {
  const sheet = host.querySelector<SVGGElement>('[data-press-sheet]');
  const rollers = host.querySelectorAll<SVGGElement>('[data-press-roller]');
  const targets = host.querySelectorAll<SVGGElement>('[data-press-target]');
  const gauge = host.querySelector<SVGGElement>('[data-press-gauge]');
  const inkClips = INK_KEYS.map((key) =>
    host.querySelector<SVGRectElement>(`[data-press-clip="${key}"]`),
  ).filter((element): element is SVGRectElement => element !== null);
  const stripeClips = INK_KEYS.map((key) =>
    host.querySelector<SVGRectElement>(`[data-press-stripe-clip="${key}"]`),
  ).filter((element): element is SVGRectElement => element !== null);

  const timeline = gsap.timeline({
    paused: true,
    repeat: -1,
    repeatDelay: 0.25,
    defaults: { ease: 'none' },
  });

  // Initial animated state is applied in JavaScript only after the motion check.
  timeline.set(sheet, { x: -360, y: 14, opacity: 1, rotation: 0 }, 0);
  timeline.set([...inkClips, ...stripeClips], { scaleX: 0, transformOrigin: 'left center' }, 0);
  timeline.set(rollers, { transformOrigin: '50% 50%' }, 0);
  timeline.set(targets, { transformOrigin: '50% 50%' }, 0);
  if (gauge) timeline.set(gauge, { rotation: 0, svgOrigin: '822 196' }, 0);

  // A sheet enters from the feeder stack and settles on the platen.
  timeline.to(sheet, { x: 0, y: 0, duration: 1.4, ease: 'power2.inOut' }, 0.6);

  // Pass one: ink.
  timeline.to(rollers, { rotation: 120, duration: 1.6, ease: 'power1.inOut' }, 0.6);
  timeline.to(inkClips[0], { scaleX: 1, duration: 0.8, ease: 'power2.out' }, 0.9);
  timeline.to(stripeClips[0], { scaleX: 1, duration: 0.7, ease: 'power2.out' }, 1.2);
  timeline.to(targets, { scale: 1.16, duration: 0.18, ease: 'power1.out' }, 1.2);
  timeline.to(targets, { scale: 1, duration: 0.28, ease: 'power1.inOut' }, 1.38);
  if (gauge) {
    timeline
      .to(gauge, { rotation: 30, duration: 0.5, ease: 'power2.out' }, 0.95)
      .to(gauge, { rotation: 0, duration: 0.7, ease: 'power2.inOut' }, 1.55);
  }

  // Pass two: vermilion.
  timeline.to(rollers, { rotation: 240, duration: 1.6, ease: 'power1.inOut' }, 2.2);
  timeline.to(inkClips[1], { scaleX: 1, duration: 0.8, ease: 'power2.out' }, 2.6);
  timeline.to(stripeClips[1], { scaleX: 1, duration: 0.7, ease: 'power2.out' }, 2.9);
  timeline.to(targets, { scale: 1.16, duration: 0.18, ease: 'power1.out' }, 2.9);
  timeline.to(targets, { scale: 1, duration: 0.28, ease: 'power1.inOut' }, 3.08);
  if (gauge) {
    timeline
      .to(gauge, { rotation: 30, duration: 0.5, ease: 'power2.out' }, 2.65)
      .to(gauge, { rotation: 0, duration: 0.7, ease: 'power2.inOut' }, 3.25);
  }

  // Pass three: cobalt.
  timeline.to(rollers, { rotation: 360, duration: 1.6, ease: 'power1.inOut' }, 3.8);
  timeline.to(inkClips[2], { scaleX: 1, duration: 0.8, ease: 'power2.out' }, 4.2);
  timeline.to(stripeClips[2], { scaleX: 1, duration: 0.7, ease: 'power2.out' }, 4.5);
  timeline.to(targets, { scale: 1.16, duration: 0.18, ease: 'power1.out' }, 4.5);
  timeline.to(targets, { scale: 1, duration: 0.28, ease: 'power1.inOut' }, 4.68);
  if (gauge) {
    timeline
      .to(gauge, { rotation: 30, duration: 0.5, ease: 'power2.out' }, 4.25)
      .to(gauge, { rotation: 0, duration: 0.7, ease: 'power2.inOut' }, 4.85);
  }

  // The finished sheet exits to the delivery tray, then the cycle resets.
  timeline.to(sheet, { x: 340, y: -6, duration: 1.5, ease: 'power2.inOut' }, 6.2);
  timeline.to(sheet, { opacity: 0, duration: 0.3, ease: 'power1.in' }, 8.35);

  return timeline;
}

function initParallax(hero: HTMLElement): void {
  const layers: ParallaxLayer[] = [
    { element: hero.querySelector<HTMLElement>('[data-parallax="wordmark"]'), strengthX: 16, strengthY: 8 },
    { element: hero.querySelector<HTMLElement>('[data-parallax="copy"]'), strengthX: 7, strengthY: 4 },
    { element: hero.querySelector<HTMLElement>('[data-parallax="marks"]'), strengthX: 20, strengthY: 10 },
  ].flatMap((row) =>
    row.element ? [{ element: row.element, strengthX: row.strengthX, strengthY: row.strengthY }] : [],
  );
  if (layers.length === 0) return;

  const movers = layers.map((layer) => ({
    ...layer,
    moveX: gsap.quickTo(layer.element, 'x', { duration: 0.9, ease: 'power3.out' }),
    moveY: gsap.quickTo(layer.element, 'y', { duration: 0.9, ease: 'power3.out' }),
  }));

  hero.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch') return;
    const rect = hero.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const nx = (event.clientX - rect.left) / rect.width - 0.5;
    const ny = (event.clientY - rect.top) / rect.height - 0.5;
    for (const mover of movers) {
      mover.moveX(nx * mover.strengthX);
      mover.moveY(ny * mover.strengthY);
    }
  });

  const reset = (): void => {
    for (const mover of movers) {
      mover.moveX(0);
      mover.moveY(0);
    }
  };
  hero.addEventListener('pointerleave', reset);
  hero.addEventListener('pointercancel', reset);
}
