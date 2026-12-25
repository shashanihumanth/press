# Press

![CI](https://github.com/shashanihumanth/press/actions/workflows/ci.yml/badge.svg)

Press is a single-page editorial site for a bespoke commercial paper press and fine-art print house, built with Vite and vanilla TypeScript.

The page opens with a code-generated SVG cylinder press, choreographs the anatomy of a print on scroll, presents six procedural posters with category filters and A3/A2/B1/Custom formats, and closes with a stock matrix and inquiry links. The build is static: no framework runtime, no external images, and no runtime requests to third-party services.

## What it includes

- An animated inline-SVG cylinder press with rotating rollers, a traveling sheet, ink-to-vermilion-to-cobalt passes, pointer parallax, and a static reduced-motion frame.
- A pinned ScrollTrigger anatomy sequence with four separable CMYK plates, a live pressure/register readout, and a shorter mobile travel.
- Six deterministic procedural posters: inline SVG pieces and one Canvas piece with a cached type layer and visibility-aware animation.
- Category filtering, A3/A2/B1/Custom format switching with validated custom dimensions (100–1200 mm), and a native inspection dialog with print specs.
- A four-stock comparison table with procedural CSS swatches and a direct samples inquiry.
- Self-hosted Instrument Serif, Inter, and JetBrains Mono; mailto inquiry links built around the placeholder inbox `studio@press.example`.

## Quick start

Requires Node.js 22 or newer.

```sh
git clone https://github.com/shashanihumanth/press.git
cd press
npm install
npm run dev
```

Open `http://127.0.0.1:5173/`. The Vite dev server serves the page with live reload.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the Vite dev server at `http://127.0.0.1:5173/`. |
| `npm run build` | Write the static production build to `dist/`. |
| `npm run preview` | Serve `dist/` at `http://127.0.0.1:4173/`. |
| `npm run typecheck` | Run strict TypeScript checks over `src`, `tests`, and the config files. |
| `npm run test:e2e` | Build the site and run the Playwright suite against the preview server. |

## Development

- The stack is static Vite, vanilla TypeScript, GSAP with ScrollTrigger, and self-hosted `@fontsource` Latin font files. React is not used.
- `docs/plan.md` is the approved design and implementation plan.
- Procedural artwork lives in `src/art/` and does not import GSAP or ScrollTrigger. Scroll and timeline choreography lives in `src/modules/`. Animated properties are `transform`, `opacity`, and `clip-path`; Canvas loops pause offscreen through `IntersectionObserver`.
- Page structure and copy live in `index.html`. The showcase cards and anatomy plates are mounted by `src/main.ts` and its modules.
- Inquiry addresses, subjects, and mailto links are built in `src/site-config.ts` and `src/lib/inquiry.ts`. No backend exists; every inquiry opens the visitor's mail client.
- All copy, print specifications, and the `studio@press.example` inbox are sample content. Replace them before any public launch.

## Testing

Playwright runs against the production build served by `vite preview`. The suite covers clean loading at desktop and mobile sizes, landmarks and artwork, no horizontal overflow from 320px to 1440px, same-origin requests, filters, format switching, custom validation, the dialog and focus return, inquiry links, the anatomy pin and plate registration, reduced motion, the skip link, hero motion/pausing, and the Canvas lifecycle.

```sh
npx playwright install chromium
npm run test:e2e
```

CI runs `npm ci`, `npm run typecheck`, `npm run build`, installs Chromium with `npx playwright install --with-deps chromium`, and runs `npm run test:e2e` on Node 24. The workflow is `.github/workflows/ci.yml`.

The production build in `dist/` is static-host ready; the repository does not include a deployment workflow.
