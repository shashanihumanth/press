# Press: Project Plan

**Status:** Implemented; this plan remains the source of truth.
**Date:** 2026-12-25

## 1. Summary

Press is a single-page editorial site for a bespoke commercial paper press and fine-art print house. It should feel like a piece of printed matter: warm stock, hard ink, precise registration, and copy that talks like a printer.

The page has four jobs:

1. Establish Press as a high-craft print house with a memorable opening.
2. Make the printing process tangible with a pinned, scroll-driven anatomy sequence.
3. Prove the press can handle any poster format with a filterable, format-switching showcase of six procedural artworks.
4. Close with a clear stock comparison and a direct inquiry path.

The site is static. There is no backend, CMS, cart, or real-time pricing.

## 2. Decisions locked

| Area | Decision |
| --- | --- |
| Stack | Vite 8 with vanilla TypeScript. React is not introduced. The placeholder Node CLI (`src/index.ts`) is retired. |
| Motion | GSAP 3 plus ScrollTrigger installed through npm and bundled. CSS transitions handle hover and other micro-interactions. No smooth-scroll library. |
| Fonts | Self-hosted through `@fontsource`: Instrument Serif for display, Inter for body, JetBrains Mono for specifications and registration data. |
| Assets | No external images. All artwork is inline SVG, Canvas, or CSS. Fonts, scripts, and styles are served locally. |
| Content | Polished sample studio copy. All contact-driven actions use one placeholder inbox, `studio@press.example`, kept in `src/site-config.ts`. |
| Hosting | No deployment workflow in this pass. The Vite build in `dist/` is static-host ready. |
| Verification | Strict typecheck, production build, and a Playwright smoke suite in CI at 390px and 1440px, including reduced-motion cases. |
| Git and CI | Node 22+ locally, Node 24 in CI. Existing CI is extended with the browser suite. No deploy job. |

## 3. Scope

### In scope

- One responsive page with an overlay header, hero, process anatomy, poster showcase, stock matrix, and footer.
- A code-generated SVG hero press with continuous motion, offscreen pausing, pointer parallax, and reduced-motion fallback.
- A pinned ScrollTrigger sequence with four color plates, three visual beats, and a live monospace readout.
- Six procedural poster artworks, category filters, A3/A2/B1/Custom format switching, and an inspection dialog.
- A stock matrix with four stocks, hover highlighting, and inquiry CTAs.
- A Playwright test suite that covers the core interactions, layout failures, and error-free loading.
- README updates for running, building, and testing the site.

### Out of scope

- Real email delivery, forms, or any server-side behavior. Every CTA is a `mailto:` link.
- Commerce, checkout, user accounts, saved selections, or price calculation.
- A CMS or editable copy interface.
- Analytics, tracking, cookies, or third-party embeds.
- Public hosting, DNS, and deployment automation.
- Print-ready PDF export. This is a web experience.
- Extra pages or routes.

## 4. Visual direction

### 4.1 Color tokens

| Token | Value | Role |
| --- | --- | --- |
| `--paper` | `#F4F1EA` | Base ground, sheet stock, light text on ink |
| `--ink` | `#141413` | Primary text, key ink, dark poster grounds |
| `--vermilion` | `#D94B2B` | First spot ink, highlights, off-register warning |
| `--vermilion-on-ink` | `#E8613F` | Off-register readout value on the ink readout; a lighter vermilion tint that clears AA at small sizes |
| `--cobalt` | `#1F4E79` | Second spot ink, links, focus states, blueprint ground |
| `--ink-muted` | `#5E5A52` | Secondary text with sufficient contrast on paper |
| `--ink-soft` | `rgba(20, 20, 19, 0.62)` | Decorative rules and non-essential marks only |
| `--paper-deep` | `#E8E3D8` | Mounts, hover grounds, swatch frames |
| `--rule` | `rgba(20, 20, 19, 0.14)` | Hairline rules, crop marks, table dividers |

The anatomy diagram adds functional process colors: cyan `#00A3C7`, magenta `#D5006D`, yellow `#F2C200`, and key black `#141413`. These are diagram colors for the four-plate separation and are not used as brand accents elsewhere.

Contrast guardrails:

- Vermilion on paper is approximately 3.7:1. Use it for large display type, graphics, and non-text indication only, never for essential small text.
- Cobalt on paper and ink on paper pass body-text contrast.
- On ink grounds, body copy and small labels use paper, not cobalt.
- Focus rings use cobalt on paper and paper on ink.

### 4.2 Typography

- **Display:** Instrument Serif 400 and italic. Used for the hero wordmark, section headings, and oversized poster type.
- **Body:** Inter Variable 400 to 600. Used for paragraphs, navigation, buttons, and captions.
- **Specification:** JetBrains Mono Variable 400 to 600. Used for readouts, dimensions, registration marks, labels, and print specifications. Tabular numerals are mandatory in the anatomy readout.

Suggested scale:

- Hero wordmark: `clamp(7rem, 22vw, 22rem)`, line-height around 0.78 (sized to keep the press in the first viewport).
- Section headings: `clamp(2.75rem, 6.5vw, 6.5rem)`, line-height around 0.9.
- Poster titles: `clamp(1.5rem, 2.8vw, 2.5rem)`.
- Body: `1rem` to `1.125rem`, line-height 1.55.
- Mono labels: `0.6875rem` to `0.75rem`, uppercase, tracking around 0.08em.

Fonts are bundled from Latin subsets only. No runtime request is made to Google Fonts.

### 4.3 Layout and print artifacts

- A 12-column desktop grid, 6-column tablet grid, and 4-column mobile grid, with fluid gutters from `clamp(1rem, 4vw, 4rem)` and a 1600px maximum content width. The poster archive, anatomy, and footer align to those columns; other sections use component grids on the same container.
- Hairline rules use `1px solid var(--rule)`.
- Every major section has corner crop marks, a small section index, and one registration target. These are decorative, non-interactive, and hidden from assistive technology.
- A fixed paper-grain layer spans the viewport. It is an inline SVG using `feTurbulence`, rendered once, at `opacity: 0.035`, with `pointer-events: none`. It does not animate and sits below the top-layer dialog.
- Decorative marks never create layout width. Mobile crop marks stay inside the page gutters.
- Buttons are rectangular and key-like, not pill-shaped. Focus states are always visible.
- Motion is quiet: things move with weight and settle, rather than bounce.

### 4.4 Copy

Tone: direct, confident, print-literate, and short. No lorem ipsum, no exclamation marks, no unsupported certification claims, and no fake client names.

Draft key copy:

- Hero eyebrow: `Bespoke press · Fine-art editions`
- Hero wordmark: `Press`
- Hero positioning: `Bespoke letterpress and fine-art editions, pulled one sheet at a time. Spot inks, cotton stocks, exacting registration.`
- Hero CTA: `Follow a sheet`
- Anatomy heading: `Anatomy of a print`
- Anatomy intro: `A sheet moves from raw stock to locked registration. Scroll to work the press.`
- Showcase heading: `Any poster. Every impression.`
- Showcase intro: `Six studies from the Press archive. Filter by discipline, then change the format to see the sheet respond.`
- Stock heading: `Paper with a pulse.`
- Stock intro: `Four house stocks, chosen for how they hold ink and how they feel in the hand.`
- Footer heading: `Have something worth printing?`
- Footer copy: `Tell us the format, the stock, and the date. We'll handle the registration.`
- Footer note: `Studio visits by appointment. Prices on application.`
- Primary CTA label: `Start an inquiry`

The final copy can be tightened during implementation without changing structure.

## 5. Page structure

### 5.1 Header

A slim, non-sticky header overlays the top of the hero.

- Left: small `Press` wordmark.
- Right: anchor links for `Process`, `Posters`, `Stocks`, and `Inquire`.
- Below 640px, keep only `Posters` and `Inquire`.
- No hamburger menu and no sticky header. The footer repeats navigation.
- Anchor links use native jumps with `scroll-margin-top` where needed. No scroll hijacking and no custom smooth scrolling.
- A skip link appears first in the tab order and jumps to `main`.

### 5.2 Hero: The Living Offset Press

- Minimum height of `100svh`, with a `100vh` fallback. The hero can grow taller on very short screens instead of clipping content.
- Desktop composition: header at top, oversized wordmark and positioning copy in the upper half, press installation spanning the lower part of the viewport.
- Mobile composition: wordmark, short copy, then the installation. The press remains fully visible rather than being hidden.
- The `<h1>` is the wordmark `Press`. Position it as the single page-level heading.
- Supporting metadata in mono: `CYLINDER PRESS / FOUR-PLATE REGISTER / EDITIONED BY HAND`.
- One anchor CTA, `Follow a sheet`, jumps to `#process`.
- The press illustration is an inline SVG built by `src/art/press-machine.ts` and animated by `src/modules/hero.ts`.

The SVG is a stylized side elevation of a cylinder press:

- Feeder stack on the left.
- Four registration rollers across the top, each with a target mark.
- Impression cylinder and platen in the center.
- Delivery tray on the right.
- A small pressure gauge beside the impression cylinder.
- A sheet that travels left to right across the platen.
- Three stacked ink bands for ink, vermilion, and cobalt. Clip and transform reveals shift the active color rhythmically instead of animating fill colors.

The press is decorative but described: wrap it in a `<figure>` with a short `figcaption` or accessible label, and hide the animated internals from assistive technology.

### 5.3 Anatomy: Scroll-choreographed process

- Section heading: `Anatomy of a print`.
- Outer section height: 300vh on desktop, 240vh below 768px.
- The viewport-height stage is pinned for the middle of that travel.
- Desktop layout: stage on the left, three numbered stage captions and the readout on the right.
- Mobile layout: compact stage above a condensed caption and readout block.
- The example artwork is a procedural process-color specimen made from four separable plates. A single geometry description drives the cyan, magenta, yellow, and key layers so that registered layers reconstruct the final print exactly.
- All four plates are full-art layers stacked in the same box. In the separated state they fan along X, Y, and Z using `translate3d()`. A slight stage rotation and perspective make the Z offsets readable without turning the poster into a 3D toy.
- The final print is the same composition with all layers registered and a slight contrast overlay.

Scroll beats use normalized progress from 0 to 1:

| Progress | Beat | Picture | Readout |
| --- | --- | --- | --- |
| 0.00 to 0.06 | Hold | Blank stock stack waits at the feeder | `FEED`, `000 PSI`, `0.00 mm` |
| 0.06 to 0.28 | Raw stock feed | Sheets slide and settle onto the platen | Pressure ramps `000` to `120 PSI`, register stays `0.00 mm` |
| 0.28 to 0.36 | Plates ready | Four plates appear and the stage tilts into view | Pressure returns to `000 PSI` |
| 0.36 to 0.62 | Separation | Plates fan out along X, Y, and Z | Register climbs `0.00` to `18.00 mm`; the value turns to the lighter vermilion on-ink tint while off-register |
| 0.62 to 0.68 | Hold | Exploded plates stay readable | Register holds `18.00 mm` |
| 0.68 to 0.86 | Registration | Plates snap back to perfect overlap | Register falls `18.00` to `0.00 mm` |
| 0.86 to 0.92 | Impression | Pressure builds and the final print sharpens | Pressure rises `000` to `420 PSI` |
| 0.92 to 1.00 | Finished print | Settled final print | `PRINTED`, `420 PSI`, `0.00 mm`, `320 GSM COTTON` |

Readout contents:

- A small status line: `FEED`, `SEPARATE`, `REGISTER`, `IMPRESSION`, or `PRINTED`.
- `PRESSURE`: interpolated integer, shown as three digits plus `PSI`.
- `REGISTER`: interpolated value with two decimals plus `mm`, rendered in tabular numerals.
- `STOCK`: constant `320 GSM COTTON`.
- Three primary stage captions remain visible, with the active one emphasized by color and opacity.

Scrub behavior:

- Desktop: `scrub: 0.5` for a weighted, mechanical follow.
- Mobile: `scrub: true` for immediate response.
- The pinned element starts when the section top reaches the viewport top and ends when the section bottom reaches the viewport bottom.
- Use `100svh` for the pinned stage.
- `ScrollTrigger.config({ ignoreMobileResize: true })` avoids pin recalculation from mobile browser chrome.
- Plate offsets shrink on mobile: roughly 7% to 9% of the sheet width instead of 10% to 12%, with reduced Z travel.

The section must remain readable without JavaScript. Its default static state is the finished print plus all three stage captions and final readout values. GSAP is allowed to establish the animated starting state only after the reduced-motion check passes.

### 5.4 Showcase: Any poster

- Section heading: `Any poster. Every impression.`
- Category filter: `All`, `Exhibition`, `Typographic`, `Botanical`, `Architectural`, `Concert`.
- Format toggle: `A3`, `A2`, `B1`, `Custom`.
- The filter and format controls are grouped button sets. Active buttons use `aria-pressed="true"` and a strong ink or vermilion underline.
- The current result count is announced through a polite live region, for example `Showing 2 of 6 studies`.
- Cards are real `<button>` elements with the poster art, title, category, and a small `View specs` hint. Pressing Enter or Space opens the dialog.
- Grid: three columns at wide desktop, two at tablet, one on mobile. Each card keeps a fixed-height mounting stage so filtering and format changes do not scramble the grid.

Format behavior:

| Key | Label | Dimensions | Card sheet presentation |
| --- | --- | --- | --- |
| `a3` | A3 | `297 × 420 mm` | Sheet scaled to about 0.82 of the mount's usable fit |
| `a2` | A2 | `420 × 594 mm` | Sheet scaled to about 0.91 |
| `b1` | B1 | `707 × 1000 mm` | Sheet scaled to full usable fit |
| `custom` | Custom | Width × height in mm, `500 × 700` default | Sheet fits the mount and takes the custom ratio |

Important details:

- A3, A2, and B1 share the ISO ratio. The sheet scale, dimension chip, and modal specifications make the size change visible even though the ratio is unchanged.
- Custom reveals width and height inputs with `min="100"`, `max="1200"`, and `step="1"`. Changes are debounced by roughly 120ms while typing. Values clamp on blur and on submission of the value. Empty or invalid fields keep the last valid size.
- The selected format is shared across all posters, filters, and the open dialog. It is kept in memory only, not persisted across reloads.
- Custom is a preview format, not a price or availability promise.
- Format changes update dimension labels, sheet scale, sheet aspect ratio, and all visible poster art. Hidden cards update when they become visible.
- A3/A2/B1 reuse the ISO artwork. Custom regenerates art for the new aspect ratio.
- A compact format dimension readout sits with the toggle, for example `FORMAT A2 · 420 × 594 MM`.

Filter behavior:

- Non-matching cards receive the `hidden` attribute so they leave the accessibility tree and tab order.
- Visible cards enter with a short opacity and translate animation when motion is allowed.
- Filter changes do not change the selected format.
- Empty states are not needed because every category has at least one poster.

### 5.5 Poster inspection dialog

Use the native `<dialog>` element with `showModal()`.

- Desktop: centered dialog, maximum width around 1120px, two columns with the large poster on the left and metadata on the right.
- Mobile: bottom sheet style, full available width, max height around `92svh`, internal scrolling, single column.
- The dialog shows the poster mounted at the current format, title, category, a short description, and the specification list:
  - Format and dimensions
  - Paper and GSM
  - Ink passes
  - Finish
  - Turnaround
- Include a single primary action: `Inquire about this print`.
- The inquiry `mailto:` includes the poster title, category, current format, dimensions, paper, ink passes, finish, and turnaround in the body.
- A visible close button is first in focus order. `Esc` closes the dialog, as does clicking the backdrop outside the panel.
- Lock page scrolling while open by toggling a class on the root element, and restore it on close. Preserve the page scroll position.
- Return focus to the card that opened the dialog.
- The format controls behind the dialog are inert while it is open.
- The artwork is mounted fresh in the dialog at the current format. The Night Signal canvas observes its own visibility and pauses when the dialog closes.

### 5.6 Stock matrix and footer

The stock section uses a semantic `<table>` with four rows and columns for stock, weight, character, finish, and best use. On mobile, each row becomes a stacked card using CSS grid while preserving table semantics.

| Stock | Weight | Character | Finish | Best for |
| --- | --- | --- | --- | --- |
| Cotton Rag | 320gsm | Soft tooth, warm white, 100% cotton | Matte, deckle-friendly | Fine-art editions and exhibition posters |
| Uncoated Natural | 250gsm | Warm ivory, fine tooth, uncoated | Dry and tactile | Typographic posters and overprint |
| Recycled Kraft | 300gsm | Fibrous, speckled, warm brown | Rough and absorbent | Book arts and poster editions with grit |
| Newsprint | 90gsm | Cool grey, light, absorbent | Smooth and economical | Broadsides and editioned ephemera |

- Each stock has a small procedural swatch generated with inline SVG or CSS: cotton fibers, natural tooth, kraft flecks, and newsprint grain. These are not photographs.
- Hovering a row deepens its ground to `--paper-deep`, reveals a vermilion edge bar, and lifts the swatch slightly. The effect uses only opacity and transform for motion. All information is visible without hover, so touch and keyboard users lose nothing.
- A direct CTA, `Request stock samples`, opens the inquiry mail client with a stock-sample subject line.
- The footer repeats the closing message, a large `Start an inquiry` CTA, the placeholder email as a visible link, anchor navigation, and a short colophon.
- Footer metadata: `Set in Instrument Serif, Inter, and JetBrains Mono. Printed in the browser.` plus a 2026 copyright line and decorative registration marks.
- No social links unless real destinations exist. No broken placeholder URLs.

## 6. Poster set

Six posters ship in the first version. Each maps to one generator and one data record. Print specifications are sample data, not real pricing.

| Title | Category | Art direction | Paper | Ink passes | Finish | Turnaround |
| --- | --- | --- | --- | --- | --- | --- |
| Counterform | Exhibition | Bauhaus exhibition poster. Interlocking arcs, circles, and quarter rounds computed on a Swiss grid; heavy stacked sans type; ink, vermilion, and cobalt on paper. | Cotton Rag 320gsm | 3 | Deckled edge | 5 working days |
| Herbarium No. 7 | Botanical | Woodcut botanical study. Seeded stems and leaf silhouettes, carved edge steps, and stippled halftone shading clipped to the leaf forms. | Uncoated Natural 250gsm | 4 | Hand-torn edge | 7 working days |
| Section 04: Terrain | Architectural | Cobalt-ground blueprint. Isometric wireframe of a terraced pavilion, dimension callouts, leader lines, and registration marks in paper and ink. | Cotton Rag 320gsm | 3 | Trimmed | 6 working days |
| Form Is a Decision | Typographic | Oversized stacked letterforms with tight negative leading and skewed baselines. Ink, vermilion, and cobalt overprint using `mix-blend-mode: multiply`. | Uncoated Natural 250gsm | 3 | Trimmed | 5 working days |
| Night Signal | Concert | Ink-ground jazz poster. Algorithmic Lissajous curves and concentric acoustic waveforms drawn on Canvas, with a cached static type layer and a slow phase drift. | Cotton Rag 320gsm | 4 | Deckled edge | 6 working days |
| Contour Study 03 | Architectural | Topographic survey. Deterministic scalar field, marching-squares contours at several thresholds, major and minor stroke weights, index labels, and spot-color accents. | Recycled Kraft 300gsm | 2 | Trimmed | 4 working days |

Category counts:

- All: 6
- Exhibition: 1
- Typographic: 1
- Botanical: 1
- Architectural: 2
- Concert: 1

The Topographic poster stays under `Architectural` as a terrain and site study. The filter labels stay exactly as specified. No seventh poster and no extra filter category.

Artwork rules:

- Every generator is deterministic. Seeded pseudo-random values produce the same composition on every render.
- Generators receive a logical artboard width and height derived from the selected format. Layout is proportional, not fixed-pixel, so custom landscape and tall formats recompose instead of cropping or letterboxing.
- Typography inside posters uses SVG text for the SVG pieces. Critical fit text uses `textLength` and `lengthAdjust` where needed so it does not overflow at narrow or wide ratios.
- No external fonts, image tags, bitmaps, or filters that require network access.
- Each SVG art piece has a paper ground and fills its sheet edge to edge.
- `mix-blend-mode: multiply` is used for the manifesto overprint and the anatomy plate registration. No other poster depends on blend modes for legibility.
- The Night Signal Canvas caches its static background and type on an offscreen canvas, then redraws only the animated curves over that base. It draws a fallback base immediately and rebuilds the cached type layer after `document.fonts.ready`.
- The other five posters are inline SVG. Only Night Signal uses Canvas and `requestAnimationFrame`.

## 7. Motion and interaction rules

### 7.1 Shared rules

- Detect `prefers-reduced-motion: reduce` once and share it through `src/modules/motion.ts`. Use `gsap.matchMedia()` so ScrollTriggers and timelines are created only for the matching condition.
- Start from a complete, visible static page. Do not hide content in HTML or CSS in anticipation of GSAP. Set animation initial states from JavaScript only after motion is approved.
- During scroll choreography, animate only `transform`, `opacity`, and `clip-path`. Readout text updates are the only non-compositor changes, and they are limited to small spans.
- Do not animate `top`, `left`, `width`, `height`, `box-shadow`, or filters during scroll.
- Use `will-change` only while an element is actively animated, and only where measurement shows it helps. Do not smear it across every element.
- CSS transitions handle hover, focus, pressed states, and dialog entry. The reduced-motion media query removes transforms and long transitions but keeps color and opacity feedback.
- No smooth-scroll library and no scroll snapping. Native scrolling stays in control.
- Pause the hero timeline when the hero leaves the viewport through an `IntersectionObserver`, and pause it when the document becomes hidden.
- Canvas installations pause offscreen through `IntersectionObserver`. They also stop when hidden by a filter or when the document is hidden.
- No animation may run continuously for reduced-motion users. A static, composed frame must still look intentional.

### 7.2 Hero installation

The hero uses one GSAP timeline with a seamless repeat.

- Rollers rotate continuously with a slight ease in and out at each pass.
- A sheet enters from the feeder stack, travels under the rollers, settles on the platen, and exits to the delivery tray.
- Three stacked ink bands reveal in sequence: ink, vermilion, cobalt. A matching stripe on the sheet appears at each pass. The reveals use transform and clip-path, not animated fills.
- Registration targets tick with each pass.
- Total loop length is roughly 8 to 10 seconds. Timing should read as a machine cycle, not a loading spinner.
- Pointer parallax uses small translations on separate wrapper elements for the wordmark, supporting type, and foreground crop marks. It never targets an element that GSAP is also translating for the press timeline.
- Parallax is disabled for coarse pointers and for reduced motion, and it resets smoothly on pointer leave.
- Keep the visual within the hero bounds. Overflow from parallax and crop marks must not create horizontal scrolling.

### 7.3 Anatomy animation

- Build the example plate layers once with `art/anatomy-plates.ts`.
- Use a single normalized timeline from 0 to 1 for the beats in section 5.3.
- Plate transforms, stage tilt, blank sheet movement, final print overlay, and readout updates are all keyed to that same timeline.
- Use percentage translations for X and Y so the fan-out scales with the stage, and small pixel offsets for Z.
- Stagger the plate fan-in slightly, but land all four plates on the same final registration frame. The finished print must be pixel-aligned.
- Update the readout inside the timeline's `onUpdate` from timeline progress, not from a separate scroll listener or an independent rAF loop.
- Active stage captions change by class toggles and opacity. Do not use `aria-live` on continuously scrubbing values.
- After fonts and poster art are mounted, call `ScrollTrigger.refresh()` once so pin distances account for final layout.
- Do not let the pin spacer leave leftover empty height. The section height and pin end must be derived from the same values on desktop and mobile.

### 7.4 Reduced-motion experience

- Hero: static final-frame press, no loop, no parallax.
- Anatomy: no pin, no fixed 300vh or 240vh height. Show the final registered print next to three always-visible stage captions describing feed, separation, and registration. The readout is frozen at `PRINTED`, `420 PSI`, `0.00 mm`, `320 GSM COTTON`.
- Showcase: no entrance animation. Filters, format switching, and dialog still work normally.
- Night Signal: draw one static frame; no phase drift.
- CSS transitions may still use opacity for focus and pressed states, but transform movement is removed.
- Under reduced motion, `gsap` and `ScrollTrigger` may still load, but no scrubbed or repeating timeline is created.

## 8. Architecture

### 8.1 File map

```text
Press/
  index.html
  package.json
  package-lock.json
  tsconfig.json
  vite.config.ts
  playwright.config.ts
  src/
    main.ts
    site-config.ts
    data/
      posters.ts
      stocks.ts
    lib/
      formats.ts
      inquiry.ts
    modules/
      motion.ts
      hero.ts
      anatomy.ts
      showcase.ts
      poster-dialog.ts
    art/
      types.ts
      rng.ts
      svg.ts
      press-machine.ts
      anatomy-plates.ts
      bauhaus.ts
      botanical.ts
      blueprint.ts
      manifesto.ts
      soundwave.ts
      topographic.ts
      index.ts
    styles/
      tokens.css
      base.css
      layout.css
      sections.css
      motion.css
  tests/
    smoke.spec.ts
    interactions.spec.ts
```

### 8.2 Responsibilities

- `index.html`: semantic shell, copy, section landmarks, hero and anatomy hosts, showcase controls, dialog shell, stock table, footer, inline SVG symbol definitions for registration marks, and the paper-grain overlay.
- `src/main.ts`: imports styles, loads data, initializes modules, and coordinates font-ready refresh.
- `src/site-config.ts`: brand name, placeholder email, nav labels, inquiry subjects and helpers.
- `src/data/posters.ts`: poster records, category labels, titles, descriptions, print specs, and generator references.
- `src/data/stocks.ts`: four stock records for the matrix and inquiry copy.
- `src/lib/formats.ts`: format records, custom limits, sheet-fit calculations, and dimension formatting.
- `src/lib/inquiry.ts`: builds encoded `mailto:` links for general inquiries, poster inquiries, and stock samples.
- `src/modules/motion.ts`: GSAP registration, reduced-motion detection, shared ScrollTrigger setup, and refresh timing.
- `src/modules/hero.ts`: mounts the press SVG and owns only the hero timeline, parallax, and observers.
- `src/modules/anatomy.ts`: owns the pin, normalized timeline, readout binding, and mobile variants.
- `src/modules/showcase.ts`: owns category and format state, cards, filter and format controls, and art lifecycle.
- `src/modules/poster-dialog.ts`: opens and closes the native dialog, populates content, manages scroll lock and focus return, and builds the poster inquiry link.
- `src/art/*`: pure SVG generators, Canvas mounting, seeded randomness, and artboard types. No GSAP imports. No scroll logic.
- `src/styles/*`: tokens, reset and base typography, grid and layout, section styles, and motion media queries.

### 8.3 Art interface

All poster generators expose the same small contract so `showcase.ts` and `poster-dialog.ts` do not need to know whether an artwork is SVG or Canvas.

- A generator is mounted into a host element for a given artboard and the shared reduced-motion preference detected by `src/modules/motion.ts`.
- It returns a handle with `destroy()` and, for Canvas work, any internal resize or visibility control it needs.
- SVG generators render markup from the logical artboard. They are remounted when the aspect ratio changes.
- Canvas generators own their renderer, but the module that mounts them owns when they start, stop, and are destroyed.
- `art/types.ts` defines the artboard, format, poster, and handle types. `art/index.ts` maps poster ids to mounting functions.

### 8.4 Tooling

- `tsconfig.json`: strict TypeScript, `ESNext` modules, bundler resolution, DOM libraries, Vite client types, and Node types for config and tests. Typecheck covers `src` and `tests`.
- Vite scripts: `dev`, `build`, `preview`, `typecheck`, and `test:e2e`.
- A small Vite HTML transform injects the static press frame, the finished anatomy plate stack, the shared site config (email, brand, nav, custom limits), and the initial format readout into `index.html`, so the static page is complete without JavaScript.
- Remove the old `start` script and the `src/index.ts` CLI entry point.
- `.gitignore`: keep `dist/` and `node_modules/`, and ignore Playwright artifacts (`test-results/`, `playwright-report/`, `blob-report/`).
- Playwright uses the production build through `vite preview`, not the dev server. The e2e script builds before running tests.
- CI: `npm ci`, `npm run typecheck`, `npm run build`, install Chromium for Playwright, then run the e2e suite. Keep Node 24 and the existing trigger rules. No deploy step.

## 9. Accessibility

- Landmarks: `header`, `nav`, `main`, three numbered `section` elements with accessible names, and `footer`.
- Headings: one `h1`, section `h2`s, card titles as `h3`-equivalent text inside buttons, and dialog title referenced by `aria-labelledby`.
- Skip link at the top of the tab order.
- All controls are native buttons, inputs, links, or dialog elements. No custom keyboard traps.
- Focus is always visible, with cobalt on paper and paper on ink. The focus ring is never removed without a replacement.
- Poster cards carry their title, category, and purpose in their accessible name. Artwork is decorative once the button label carries the meaning. Canvas posters use the button label and an offscreen text description.
- Filter and format buttons use `aria-pressed`. The result count is announced politely. The scrubbing readout is not a live region.
- Dialog: native modal behavior, `Esc`, backdrop close, initial focus on close, focus return to the trigger, and background scrolling locked.
- Inputs have persistent labels, min and max constraints, and an inline hint or error when a custom value is invalid.
- Touch targets are at least 44px in their smallest dimension.
- Reduced motion is respected in CSS and JavaScript. No essential information is conveyed by motion alone.
- Color is never the only indicator of state. Active controls use weight, underline, or `aria-pressed`; the off-register readout includes the numeric value.
- Contrast checks are run against the tokens above, especially vermilion text and footer copy.

## 10. Performance

- The site is one static page. No framework runtime, no image requests, and no third-party script requests.
- Fonts are bundled and subset to Latin. GSAP and ScrollTrigger are bundled. Only the required plugins are imported.
- Poster SVG geometry uses patterns and grouped elements instead of thousands of individual DOM nodes where possible. Stipple shading is generated in compact point fields and clipped.
- Canvas drawing is limited to the Night Signal card and its occasional dialog instance.
- Canvas device pixel ratio is capped at 2. Resize redraws are scheduled through `ResizeObserver`, not a resize event on every frame.
- `requestAnimationFrame` is used only by active Canvas installations. Offscreen, hidden, filtered, or closed-Canvas instances cancel their frames and observers.
- No rAF loop drives scroll readouts. The hero uses GSAP's timeline, paused offscreen. ScrollTrigger drives the anatomy readout.
- Scroll choreography uses compositor-friendly properties. Layout is not read inside scroll update callbacks.
- Format changes debounce custom input and remount only visible art. A3/A2/B1 switches do not regenerate artwork unless the aspect ratio actually changes.
- Target: no horizontal overflow down to 320px, no long tasks from a single poster mount, and a clean main-thread scroll on a mid-range mobile device. Measure during implementation rather than assuming.
- Respect `prefers-reduced-motion` to eliminate continuous work, not just visual motion.

## 11. Responsive behavior

Test and design at 320px, 390px, 768px, and 1440px widths, with mobile heights around 844px.

| Region | Mobile | Tablet | Desktop |
| --- | --- | --- | --- |
| Header | `Posters` and `Inquire` links only | Full anchor set if it fits | Full anchor set |
| Hero | Stacked wordmark, copy, press | Wordmark and copy above wide press | Wordmark and copy above lower-half press |
| Anatomy | 240vh travel, pinned stage above captions and readout, reduced plate offsets | Pinned, two columns if space allows | 300vh travel, two-column stage and copy |
| Showcase | One-column cards, wrapped filter and format rows, full-width custom inputs | Two columns | Three columns |
| Dialog | Bottom sheet, single column, internal scroll | Centered, one or two columns | Centered two columns |
| Stock matrix | Rows become stacked cards with labels | Compact table | Full table |
| Footer | Single column, CTA above meta | Two columns | Closing statement left, contact and nav right |

Global guardrails:

- Use `min-width: 0` on grid and flex children that contain long mono strings.
- Poster and readout text wraps or shrinks rather than forcing width.
- Decorative crop marks and parallax wrappers stay inside the layout bounds or use `clip` on their section. The preference is to design without clipping, with clipping only as a last safety net.
- Do not disable the anatomy pin on mobile. Use the shorter travel and reduced offsets instead.
- `overflow-x: clip` may be used defensively on the page shell, but tests must still check that meaningful elements do not exceed the viewport.

## 12. Verification

### 12.1 Local commands

```sh
npm install
npm run dev        # Vite dev server for development
npm run typecheck  # strict TypeScript
npm run build      # production build in dist/
npm run preview    # serve the production build locally
npm run test:e2e   # build, then run the Playwright suite
```

The README will be updated with these commands and a short project description.

### 12.2 Playwright coverage

`tests/smoke.spec.ts`

1. Page loads at 1440 × 900 and 390 × 844 with zero console errors, zero page errors, and zero failed requests.
2. Required landmarks and headings exist, including the hero wordmark and all three numbered sections.
3. Six poster cards render with nonempty art. No broken image elements exist.
4. `document.documentElement.scrollWidth <= window.innerWidth` at 320 × 720, 390 × 844, 768 × 1024, and 1440 × 900. When the assertion fails, the test reports offending elements.
5. No request leaves the origin for fonts, scripts, styles, or images.
6. The stock matrix has four rows and the sample CTA is a `mailto:` link.

`tests/interactions.spec.ts`

1. Filtering: each filter yields the expected visible card count and `aria-pressed` state.
2. Format: A3, A2, and B1 update the dimension readout and sheet scale. Custom reveals inputs and a `600 × 900` value updates the sheet ratio and dimensions.
3. Custom validation: below-minimum and above-maximum values clamp; an empty value retains the last valid size.
4. Dialog: clicking a card opens it with the correct title and specs, opens with the current format, closes with `Esc`, closes on backdrop click, and returns focus to the trigger.
5. Inquiry links: poster dialog and stock CTAs have encoded subjects and bodies with the expected title, format, and stock details.
6. Anatomy: at desktop the pin is active; at mobile the section uses the shorter travel. Scrolling to the final beat shows `420 PSI` and `0.00 mm`. The four plate layers exist and are registered at the end.
7. Reduced motion: no pin spacer is created; the three static stages and final readout values are visible. The dialog still opens and filters still work.
8. Canvas lifecycle: the soundwave canvas is present in the showcase and stops when its card is filtered out. The test should not rely on a specific frame count.

### 12.3 CI

Update `.github/workflows/ci.yml`:

- Keep `push` on `main` and `pull_request` triggers.
- Keep `permissions: contents: read`.
- Install dependencies with `npm ci`.
- Run `npm run typecheck`.
- Run `npm run build`.
- Install Playwright Chromium with `npx playwright install --with-deps chromium`.
- Run `npm run test:e2e`.
- Keep the pinned Playwright version in `package.json` and `package-lock.json`.
- Add no deployment job.

### 12.4 Manual checks

- Keyboard-only pass through header, hero CTA, anatomy captions, filters, format buttons, custom inputs, all six cards, dialog controls, stock CTA, and footer links.
- Screen-reader sanity check for the dialog name, button labels, and filtered result count.
- Reduced-motion pass in a real browser, not only emulation.
- Visual review at 320px, 390px, 768px, and 1440px, including the anatomy mid-scroll and separated plates.
- Check hover states, focus states, and touch targets.
- Confirm no console warnings remain after the error assertions pass.
- Confirm the site still renders its static content with JavaScript disabled, and show a short `<noscript>` note for the interactive showcase.

## 13. Delivery sequence

1. **Foundation:** replace the CLI scaffold with Vite and TypeScript, install fonts and GSAP, set up tokens, base styles, the grain overlay, header, footer, and CI/Playwright wiring. Typecheck and build must pass.
2. **Hero:** build the press SVG, timeline, parallax, visibility pausing, and reduced-motion static state.
3. **Anatomy:** build the plate generator, static fallback, pinned scrub timeline, readout, mobile variant, and reduced-motion layout.
4. **Showcase:** build the six generators, poster data, filter and format state, custom inputs, sheet fitting, and card mounting.
5. **Inspection and inquiry:** build the dialog, poster inquiry links, stock matrix, and all CTAs.
6. **Close-out:** complete the Playwright suite, run manual QA, update README, and verify CI.

Each step ends with `npm run typecheck`, a production build, and the relevant browser checks. The final implementation should be reviewed as one coherent change set after this plan is approved.

## 14. Acceptance criteria

- [ ] The page is a static Vite and vanilla TypeScript build with no runtime CDN requests, external images, or broken links.
- [ ] Hero: full-viewport opening, correct wordmark and copy, animated SVG press with rotating rollers, traveling sheet, and ink-to-vermilion-to-cobalt rhythm. Parallax is present for fine pointers and absent under reduced motion. Animation pauses offscreen.
- [ ] Anatomy: pinned scroll sequence about 300vh on desktop and 240vh on mobile. Blank stock feeds, four CMYK plates separate with `translate3d()`, and plates snap back into registration. The live readout shows pressure, register, and stock. Static reduced-motion version is complete.
- [ ] Showcase: six distinct procedural artworks, no placeholders. All five category filters plus All work. A3, A2, B1, and Custom adjust dimensions and framing. Custom inputs validate and update the aspect ratio. Clicking any card opens the dialog with the required specs and an inquiry action.
- [ ] Stocks and footer: four stock rows with live hover highlighting, visible data at all times, procedural swatches, and a direct inquiry CTA.
- [ ] Visual system matches the paper, ink, vermilion, cobalt palette; Instrument Serif, Inter, and JetBrains Mono; crop marks, registration marks, hairline rules, and `0.035` SVG grain overlay.
- [ ] No horizontal scrollbars at 320px through 1440px. No console errors or page errors. Dialogs, filters, and format controls work on mobile and desktop.
- [ ] Reduced motion is honored in CSS and JavaScript. Keyboard focus, dialog focus return, and control labels are correct.
- [ ] Playwright suite passes locally and in CI. README documents setup, development, build, preview, and testing.
- [ ] No deployment, backend, analytics, or unsupported claims were added.

## 15. Risks and follow-ups

- **Mobile pinning** is the highest-risk interaction because browser chrome changes viewport height. Mitigate with `100svh`, `ignoreMobileResize`, shorter travel, and explicit mobile tests. If real devices still misbehave, shorten the mobile pin further before considering removing it.
- **Custom-ratio artwork** can expose layouts that only work at ISO proportions. Generators must be tested at a landscape and a tall custom size, not only the default `500 × 700`.
- **Reflow on custom input** can be costly if all six posters regenerate on every keystroke. Debounce, update only visible cards, and keep SVG point fields modest.
- **A3, A2, and B1 look identical in ratio.** The size distinction relies on sheet scale, dimension labels, and the readout. Review this visually during implementation and increase the scale difference if it reads too subtly.
- **Placeholder identity.** `studio@press.example` and the sample copy must be replaced before any public launch. There is no backend, so inquiries depend on the visitor's mail client.
- **Cross-browser coverage.** CI runs Chromium. Before launch, do a manual smoke pass in Safari and Firefox if those browsers are part of the target audience.
- **No hosting decision yet.** The static build is deployable, but adding GitHub Pages or another host needs its own base-path and workflow change.
