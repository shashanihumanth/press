import { renderAnatomyPlates, type PlateKey } from '../art/anatomy-plates';
import { gsap, MOTION_ENABLED, ScrollTrigger } from './motion';

type StepKey = 'feed' | 'separate' | 'register';

interface PlateOffset {
  xPercent: number;
  yPercent: number;
  z: number;
}

const PLATE_ORDER: readonly PlateKey[] = ['yellow', 'cyan', 'magenta', 'key'];

const DESKTOP_OFFSETS: Record<PlateKey, PlateOffset> = {
  yellow: { xPercent: -11, yPercent: 9, z: 70 },
  cyan: { xPercent: -12, yPercent: -10, z: -40 },
  magenta: { xPercent: 11, yPercent: -8, z: 20 },
  key: { xPercent: 12, yPercent: 10, z: 110 },
};

const MOBILE_OFFSETS: Record<PlateKey, PlateOffset> = {
  yellow: { xPercent: -7, yPercent: 6, z: 36 },
  cyan: { xPercent: -8, yPercent: -7, z: -20 },
  magenta: { xPercent: 7, yPercent: -6, z: 12 },
  key: { xPercent: 8, yPercent: 7, z: 56 },
};

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export interface ReadoutState {
  status: 'FEED' | 'SEPARATE' | 'REGISTER' | 'IMPRESSION' | 'PRINTED';
  pressure: number;
  register: number;
  step: StepKey;
}

export function readoutAt(progress: number): ReadoutState {
  const p = clamp01(progress);

  let pressure = 0;
  if (p >= 0.06 && p < 0.28) {
    pressure = Math.round(120 * ((p - 0.06) / 0.22));
  } else if (p >= 0.28 && p < 0.36) {
    pressure = Math.round(120 * (1 - (p - 0.28) / 0.08));
  } else if (p >= 0.86 && p < 0.92) {
    pressure = Math.round(420 * ((p - 0.86) / 0.06));
  } else if (p >= 0.92) {
    pressure = 420;
  }

  let register = 0;
  if (p >= 0.36 && p < 0.62) {
    register = 18 * ((p - 0.36) / 0.26);
  } else if (p >= 0.62 && p < 0.68) {
    register = 18;
  } else if (p >= 0.68 && p < 0.86) {
    register = 18 * (1 - (p - 0.68) / 0.18);
  }

  let status: ReadoutState['status'] = 'PRINTED';
  if (p < 0.28) status = 'FEED';
  else if (p < 0.68) status = 'SEPARATE';
  else if (p < 0.86) status = 'REGISTER';
  else if (p < 0.92) status = 'IMPRESSION';

  let step: StepKey = 'register';
  if (p < 0.28) step = 'feed';
  else if (p < 0.68) step = 'separate';

  return { status, pressure, register, step };
}

export function initAnatomy(): void {
  const section = document.querySelector<HTMLElement>('[data-anatomy]');
  if (!section) return;

  const platesHost = section.querySelector<HTMLElement>('[data-anatomy-plates]');
  const sheet = section.querySelector<HTMLElement>('[data-anatomy-sheet]');
  const tilt = section.querySelector<HTMLElement>('[data-anatomy-tilt]');
  const contrast = section.querySelector<HTMLElement>('[data-anatomy-contrast]');
  const pin = section.querySelector<HTMLElement>('[data-anatomy-pin]');
  const statusEl = section.querySelector<HTMLElement>('[data-readout-status]');
  const pressureEl = section.querySelector<HTMLElement>('[data-readout-pressure]');
  const registerEl = section.querySelector<HTMLElement>('[data-readout-register]');
  const steps = [...section.querySelectorAll<HTMLElement>('[data-anatomy-step]')];
  if (!platesHost || !sheet || !tilt || !contrast || !pin || !statusEl || !pressureEl || !registerEl) {
    return;
  }

  const plateMarkup = renderAnatomyPlates({ width: 300, height: 400 });
  platesHost.replaceChildren();
  const plates = PLATE_ORDER.map((key) => {
    const layer = document.createElement('div');
    layer.className = `anatomy-plate anatomy-plate--${key}`;
    layer.dataset.plate = key;
    layer.setAttribute('aria-hidden', 'true');
    layer.innerHTML = plateMarkup[key];
    platesHost.append(layer);
    return layer;
  });

  const applyReadout = (progress: number): void => {
    const state = readoutAt(progress);
    statusEl.textContent = state.status;
    pressureEl.textContent = String(state.pressure).padStart(3, '0');
    registerEl.textContent = state.register.toFixed(2);
    registerEl.classList.toggle('is-off-register', state.register > 0.004);
    for (const step of steps) {
      const isActive = step.dataset.anatomyStep === state.step;
      step.classList.toggle('is-active', isActive);
    }
    section.dataset.anatomyStage = state.step;
  };

  if (!MOTION_ENABLED) {
    // The default markup is already the final registered print.
    applyReadout(1);
    return;
  }

  const mm = gsap.matchMedia();
  mm.add(
    {
      desktop: '(min-width: 768px)',
      mobile: '(max-width: 767px)',
    },
    (context) => {
      const isDesktop = context.conditions?.desktop === true;
      const offsets = isDesktop ? DESKTOP_OFFSETS : MOBILE_OFFSETS;
      const scrub = isDesktop ? 0.5 : true;

      gsap.set(plates, { opacity: 0, xPercent: 0, yPercent: 0, z: 0, force3D: true });
      gsap.set(sheet, { xPercent: -34, yPercent: 18 });
      gsap.set(contrast, { opacity: 0 });
      gsap.set(tilt, { rotationX: 0, rotationY: 0 });

      let timeline: gsap.core.Timeline;
      timeline = gsap.timeline({
        paused: true,
        defaults: { ease: 'none' },
        onUpdate: () => applyReadout(timeline.progress()),
      });

      // 0.06–0.28: raw stock slides from the feeder onto the platen.
      timeline.to(sheet, { xPercent: 0, yPercent: 0, duration: 0.22, ease: 'power2.inOut' }, 0.06);

      // 0.28–0.36: the four plates appear and the stage tilts into view.
      timeline.to(plates, { opacity: 1, duration: 0.08, ease: 'power1.out' }, 0.28);
      timeline.to(tilt, { rotationX: 6, rotationY: -10, duration: 0.08, ease: 'power2.out' }, 0.28);

      // 0.36–0.62: plates fan out across X, Y, and Z.
      plates.forEach((plate, index) => {
        const offset = offsets[PLATE_ORDER[index]!];
        timeline.to(
          plate,
          {
            xPercent: offset.xPercent,
            yPercent: offset.yPercent,
            z: offset.z,
            force3D: true,
            duration: 0.26,
            ease: 'power2.inOut',
          },
          0.36,
        );
      });

      // 0.62–0.68: hold the exploded plates.

      // 0.68–0.86: stagger the snap back, landing on one registered frame.
      plates.forEach((plate, index) => {
        timeline.to(
          plate,
          {
            xPercent: 0,
            yPercent: 0,
            z: 0,
            force3D: true,
            duration: 0.12,
            ease: 'power3.inOut',
          },
          0.68 + index * 0.02,
        );
      });

      // 0.86–0.92: impression builds and the contrast overlay settles.
      timeline.fromTo(
        plates,
        { scale: 1.014 },
        { scale: 1, duration: 0.06, ease: 'power2.out' },
        0.86,
      );
      timeline.to(contrast, { opacity: 1, duration: 0.06, ease: 'power1.out' }, 0.86);

      // 0.92–1.00: hold the finished print.
      timeline.to({}, { duration: 0.08 }, 0.92);

      ScrollTrigger.create({
        trigger: section,
        start: 'top top',
        end: 'bottom bottom',
        pin,
        anticipatePin: 1,
        invalidateOnRefresh: false,
        scrub,
        animation: timeline,
      });

      applyReadout(0);
    },
  );
}
