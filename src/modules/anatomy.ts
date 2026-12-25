import {
  ANATOMY_PLATE_ORDER,
  renderAnatomyPlates,
  type PlateKey,
} from '../art/anatomy-plates';
import { gsap, MOTION_ENABLED, ScrollTrigger } from './motion';

type StepKey = 'feed' | 'separate' | 'register';

interface PlateOffset {
  xPercent: number;
  yPercent: number;
  z: number;
}

const BEATS = {
  feedStart: 0.06,
  feedEnd: 0.28,
  platesIn: 0.28,
  platesReady: 0.36,
  separateEnd: 0.62,
  registerStart: 0.68,
  registerEnd: 0.86,
  impressionEnd: 0.92,
} as const;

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

interface ReadoutState {
  status: 'FEED' | 'SEPARATE' | 'REGISTER' | 'IMPRESSION' | 'PRINTED';
  pressure: number;
  register: number;
  step: StepKey;
}

function readoutAt(progress: number): ReadoutState {
  const p = clamp01(progress);

  let pressure = 0;
  if (p >= BEATS.feedStart && p < BEATS.feedEnd) {
    pressure = Math.round(
      120 * ((p - BEATS.feedStart) / (BEATS.feedEnd - BEATS.feedStart)),
    );
  } else if (p >= BEATS.platesIn && p < BEATS.platesReady) {
    pressure = Math.round(
      120 * (1 - (p - BEATS.platesIn) / (BEATS.platesReady - BEATS.platesIn)),
    );
  } else if (p >= BEATS.registerEnd && p < BEATS.impressionEnd) {
    pressure = Math.round(
      420 * ((p - BEATS.registerEnd) / (BEATS.impressionEnd - BEATS.registerEnd)),
    );
  } else if (p >= BEATS.impressionEnd) {
    pressure = 420;
  }

  let register = 0;
  if (p >= BEATS.platesReady && p < BEATS.separateEnd) {
    register = 18 * ((p - BEATS.platesReady) / (BEATS.separateEnd - BEATS.platesReady));
  } else if (p >= BEATS.separateEnd && p < BEATS.registerStart) {
    register = 18;
  } else if (p >= BEATS.registerStart && p < BEATS.registerEnd) {
    register =
      18 * (1 - (p - BEATS.registerStart) / (BEATS.registerEnd - BEATS.registerStart));
  }

  let status: ReadoutState['status'] = 'PRINTED';
  if (p < BEATS.feedEnd) status = 'FEED';
  else if (p < BEATS.registerStart) status = 'SEPARATE';
  else if (p < BEATS.registerEnd) status = 'REGISTER';
  else if (p < BEATS.impressionEnd) status = 'IMPRESSION';

  let step: StepKey = 'register';
  if (p < BEATS.feedEnd) step = 'feed';
  else if (p < BEATS.registerStart) step = 'separate';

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
  const plates = ANATOMY_PLATE_ORDER.map((key) => {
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
      timeline.to(
        sheet,
        {
          xPercent: 0,
          yPercent: 0,
          duration: BEATS.feedEnd - BEATS.feedStart,
          ease: 'power2.inOut',
        },
        BEATS.feedStart,
      );

      // 0.28–0.36: the four plates appear and the stage tilts into view.
      timeline.to(
        plates,
        {
          opacity: 1,
          duration: BEATS.platesReady - BEATS.platesIn,
          ease: 'power1.out',
        },
        BEATS.platesIn,
      );
      timeline.to(
        tilt,
        {
          rotationX: 6,
          rotationY: -10,
          duration: BEATS.platesReady - BEATS.platesIn,
          ease: 'power2.out',
        },
        BEATS.platesIn,
      );

      // 0.36–0.62: plates fan out across X, Y, and Z.
      plates.forEach((plate, index) => {
        const offset = offsets[ANATOMY_PLATE_ORDER[index]!];
        timeline.to(
          plate,
          {
            xPercent: offset.xPercent,
            yPercent: offset.yPercent,
            z: offset.z,
            force3D: true,
            duration: BEATS.separateEnd - BEATS.platesReady,
            ease: 'power2.inOut',
          },
          BEATS.platesReady,
        );
      });

      // 0.62–0.68: hold the exploded plates.

      // 0.68–0.86: stagger the snap back, landing on one registered frame.
      const registerStagger = 0.02;
      const registerDuration =
        BEATS.registerEnd - BEATS.registerStart - (plates.length - 1) * registerStagger;
      plates.forEach((plate, index) => {
        timeline.to(
          plate,
          {
            xPercent: 0,
            yPercent: 0,
            z: 0,
            force3D: true,
            duration: registerDuration,
            ease: 'power3.inOut',
          },
          BEATS.registerStart + index * registerStagger,
        );
      });

      // 0.86–0.92: impression builds and the contrast overlay settles.
      const impressionDuration = BEATS.impressionEnd - BEATS.registerEnd;
      timeline.fromTo(
        plates,
        { scale: 1.014 },
        { scale: 1, duration: impressionDuration, ease: 'power2.out' },
        BEATS.registerEnd,
      );
      timeline.to(
        contrast,
        { opacity: 1, duration: impressionDuration, ease: 'power1.out' },
        BEATS.registerEnd,
      );

      // 0.92–1.00: hold the finished print.
      timeline.to({}, { duration: 1 - BEATS.impressionEnd }, BEATS.impressionEnd);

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
