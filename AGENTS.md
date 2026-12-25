# Press

Press is being built as a static Vite and vanilla TypeScript single-page editorial site for a bespoke commercial paper press and fine-art print house.

## Start here

- [docs/plan.md](docs/plan.md) is the approved design and implementation plan. Read it before changing page structure, visual styling, motion, poster artwork, copy, dependencies, or tests.
- [Issue #3](https://github.com/shashanihumanth/press/issues/3) is the delivery ticket. Use it to track scope, progress, and acceptance criteria.

When implementation needs to diverge from the plan, update the plan in the same change or raise the conflict first.

## Project constraints

- Stack: Vite, vanilla TypeScript, GSAP and ScrollTrigger through npm, and self-hosted `@fontsource` fonts. The site stays static and makes no runtime requests to third-party services.
- Assets: every visual is inline SVG, Canvas, or CSS. There are no raster images or external image URLs.
- Art and motion: procedural artwork lives in `src/art/` and stays free of GSAP and ScrollTrigger. Scroll and timeline choreography lives in `src/modules/`. Animate `transform`, `opacity`, and `clip-path`; Canvas-only `requestAnimationFrame` loops pause offscreen through `IntersectionObserver`.
- Content: copy is sample content, and every inquiry link targets `studio@press.example` through `src/site-config.ts`.
- Motion access: content is visible by default. Animation initial states are applied in JavaScript only after the `prefers-reduced-motion` check, and reduced motion removes pins, loops, and parallax.
- Hosting: the Vite build in `dist/` stays static-host ready. Add a hosting workflow only when a ticket asks for one.

## Verification

Site changes are done when `npm run typecheck`, `npm run build`, and `npm run test:e2e` pass, the Playwright suite is green in CI, and the acceptance criteria in the ticket and plan are met.

## Subagents

Set `reasoning_effort` to `medium` on every subagent you start, including swarms.
