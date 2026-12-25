import {
  INK,
  MONO_FONT,
  PAPER,
  PAPER_DEEP,
  VERMILION,
  COBALT,
  nextUid,
} from './svg';

/**
 * A stylized side elevation of a cylinder press: feeder stack, four registration
 * rollers, impression cylinder and platen, delivery tray, and three ink bands.
 * The default static markup is the finished frame; hero.ts applies initial
 * states only after the reduced-motion check passes.
 */
export function renderPressMachine(): string {
  const uid = nextUid('press');
  const sheetX = 480;
  const sheetY = 292;
  const sheetW = 240;
  const sheetH = 38;
  const stripeInset = 14;
  const stripeW = sheetW - stripeInset * 2;
  const bandX = 940;
  const bandW = 210;
  const bandH = 28;
  const bandTops = [124, 176, 228];
  const rollers = [410, 500, 590, 680];
  const rollerY = 152;
  const rollerR = 32;
  const inkBands = [
    { key: 'ink', label: 'INK', color: INK },
    { key: 'vermilion', label: 'VERMILION', color: VERMILION },
    { key: 'cobalt', label: 'COBALT', color: COBALT },
  ] as const;
  const stripes = [
    { key: 'ink', color: INK, y: 6 },
    { key: 'vermilion', color: VERMILION, y: 16 },
    { key: 'cobalt', color: COBALT, y: 26 },
  ] as const;

  const inkRail = inkBands
    .map((band, index) => {
      const y = bandTops[index]!;
      const clipId = `${uid}-clip-${band.key}`;
      return `<g>
        <text x="${bandX}" y="${y - 9}" font-family="${MONO_FONT}" font-size="10" letter-spacing="1.4" fill="${INK}">${band.label}</text>
        <rect x="${bandX}" y="${y}" width="${bandW}" height="${bandH}" fill="${PAPER_DEEP}" stroke="${INK}" stroke-width="1.2"/>
        <clipPath id="${clipId}"><rect class="press-clip" data-press-clip="${band.key}" x="${bandX}" y="${y}" width="${bandW}" height="${bandH}" fill="${INK}"/></clipPath>
        <g clip-path="url(#${clipId})">
          <rect x="${bandX}" y="${y}" width="${bandW}" height="${bandH}" fill="${band.color}"/>
          <text x="${bandX + bandW - 12}" y="${y + 18}" text-anchor="end" font-family="${MONO_FONT}" font-size="9" letter-spacing="1.2" fill="${PAPER}">${String(index + 1).padStart(2, '0')}</text>
        </g>
      </g>`;
    })
    .join('');

  const registrationRollers = rollers
    .map((cx, index) => {
      const label = ['C', 'M', 'Y', 'K'][index]!;
      return `<g>
        <g class="press-roller" data-press-roller>
          <circle cx="${cx}" cy="${rollerY}" r="${rollerR}" fill="${PAPER_DEEP}" stroke="${INK}" stroke-width="2.4"/>
          <circle cx="${cx}" cy="${rollerY}" r="${rollerR - 9}" fill="none" stroke="${INK}" stroke-width="1" stroke-dasharray="3 5"/>
          <path d="M ${cx - 24} ${rollerY} H ${cx + 24} M ${cx} ${rollerY - 24} V ${rollerY + 24} M ${cx - 17} ${rollerY - 17} L ${cx + 17} ${rollerY + 17}" stroke="${INK}" stroke-width="1.4"/>
          <circle cx="${cx}" cy="${rollerY}" r="5" fill="${INK}"/>
        </g>
        <g class="press-target" data-press-target>
          <circle cx="${cx}" cy="${rollerY}" r="11" fill="none" stroke="${COBALT}" stroke-width="1.6"/>
          <circle cx="${cx}" cy="${rollerY}" r="3.2" fill="none" stroke="${COBALT}" stroke-width="1.2"/>
          <path d="M ${cx - 16} ${rollerY} H ${cx - 7} M ${cx + 7} ${rollerY} H ${cx + 16} M ${cx} ${rollerY - 16} V ${rollerY - 7} M ${cx} ${rollerY + 7} V ${rollerY + 16}" stroke="${COBALT}" stroke-width="1.2"/>
        </g>
        <text x="${cx}" y="${rollerY + 55}" text-anchor="middle" font-family="${MONO_FONT}" font-size="9" letter-spacing="1.2" fill="${INK}">${label}</text>
      </g>`;
    })
    .join('');

  const sheetStripes = stripes
    .map((stripe) => {
      const clipId = `${uid}-stripe-${stripe.key}`;
      return `<clipPath id="${clipId}"><rect class="press-clip" data-press-stripe-clip="${stripe.key}" x="${stripeInset}" y="${stripe.y}" width="${stripeW}" height="7" fill="${INK}"/></clipPath>
        <g clip-path="url(#${clipId})"><rect x="${stripeInset}" y="${stripe.y}" width="${stripeW}" height="7" fill="${stripe.color}"/></g>`;
    })
    .join('');

  const feederSheets = Array.from({ length: 7 }, (_, index) => {
    const y = 306 + index * 9;
    const x = 82 + (index % 2) * 3;
    return `<rect x="${x}" y="${y}" width="176" height="11" fill="${PAPER}" stroke="${INK}" stroke-width="1.2"/>`;
  }).join('');

  const deliverySheets = Array.from({ length: 4 }, (_, index) => {
    const y = 306 + index * 7;
    return `<rect x="${932 + index * 4}" y="${y}" width="150" height="10" fill="${PAPER}" stroke="${INK}" stroke-width="1.2" transform="rotate(-4 1000 340)"/>`;
  }).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 420" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" role="presentation" focusable="false" aria-hidden="true">
    <rect x="0" y="0" width="1200" height="420" fill="none"/>
    <text x="40" y="34" font-family="${MONO_FONT}" font-size="10" letter-spacing="1.6" fill="${INK}">CYLINDER PRESS NO. 04</text>
    <text x="1160" y="34" text-anchor="end" font-family="${MONO_FONT}" font-size="10" letter-spacing="1.6" fill="${INK}">SHEET 01 / 04-PLATE REGISTER</text>

    <line x1="40" y1="380" x2="1160" y2="380" stroke="${INK}" stroke-width="1.4"/>
    <line x1="40" y1="386" x2="1160" y2="386" stroke="${INK}" stroke-width="0.6" opacity="0.4"/>

    <g>
      <rect x="80" y="286" width="186" height="16" fill="${INK}"/>
      ${feederSheets}
      <rect x="70" y="370" width="210" height="10" fill="${INK}"/>
      <text x="88" y="404" font-family="${MONO_FONT}" font-size="10" letter-spacing="1.4" fill="${INK}">FEEDER STACK</text>
      <path d="M 60 296 L 264 296" stroke="${INK}" stroke-width="3"/>
    </g>

    <g>
      <rect x="292" y="92" width="608" height="16" fill="${INK}"/>
      <rect x="316" y="108" width="30" height="262" fill="${INK}"/>
      <rect x="846" y="108" width="30" height="262" fill="${INK}"/>
      <rect x="316" y="108" width="560" height="10" fill="${INK}"/>
      <rect x="346" y="118" width="500" height="14" fill="${PAPER_DEEP}" stroke="${INK}" stroke-width="1.2"/>
      <line x1="360" y1="125" x2="832" y2="125" stroke="${INK}" stroke-width="0.8" stroke-dasharray="4 6"/>
      ${registrationRollers}
      <g class="press-roller" data-press-roller>
        <circle cx="600" cy="238" r="62" fill="${PAPER_DEEP}" stroke="${INK}" stroke-width="3"/>
        <circle cx="600" cy="238" r="46" fill="none" stroke="${INK}" stroke-width="1" stroke-dasharray="4 5"/>
        <path d="M 600 176 V 300 M 538 238 H 662 M 556 194 L 644 282 M 644 194 L 556 282" stroke="${INK}" stroke-width="1.6"/>
        <circle cx="600" cy="238" r="14" fill="${PAPER}" stroke="${INK}" stroke-width="2.4"/>
        <circle cx="600" cy="238" r="4" fill="${INK}"/>
      </g>
      <g>
        <circle cx="822" cy="196" r="22" fill="${PAPER}" stroke="${INK}" stroke-width="2.4"/>
        <circle cx="822" cy="196" r="16" fill="none" stroke="${INK}" stroke-width="1" stroke-dasharray="2 4"/>
        <g class="press-gauge" data-press-gauge>
          <line x1="822" y1="196" x2="822" y2="180" stroke="${VERMILION}" stroke-width="2.4" stroke-linecap="round"/>
          <circle cx="822" cy="196" r="3.4" fill="${INK}"/>
        </g>
        <text x="822" y="232" text-anchor="middle" font-family="${MONO_FONT}" font-size="8" letter-spacing="1" fill="${INK}">PSI</text>
      </g>
      <rect x="366" y="330" width="468" height="18" fill="${INK}"/>
      <rect x="390" y="326" width="420" height="6" fill="${PAPER_DEEP}" stroke="${INK}" stroke-width="1"/>
      <text x="600" y="404" text-anchor="middle" font-family="${MONO_FONT}" font-size="10" letter-spacing="1.4" fill="${INK}">PLATEN / IMPRESSION</text>
    </g>

    <g>
      <rect x="884" y="330" width="236" height="40" fill="none" stroke="${INK}" stroke-width="2.4"/>
      <path d="M 900 330 L 1082 286" stroke="${INK}" stroke-width="3"/>
      ${deliverySheets}
      <rect x="884" y="370" width="236" height="10" fill="${INK}"/>
      <text x="900" y="404" font-family="${MONO_FONT}" font-size="10" letter-spacing="1.4" fill="${INK}">DELIVERY TRAY</text>
    </g>

    <g>
      <text x="${bandX}" y="96" font-family="${MONO_FONT}" font-size="9" letter-spacing="1.4" fill="${INK}">INK RAIL</text>
      ${inkRail}
      <rect x="${bandX}" y="258" width="${bandW}" height="1" fill="${INK}"/>
      <text x="${bandX}" y="276" font-family="${MONO_FONT}" font-size="9" letter-spacing="1.2" fill="${INK}">THREE PASSES / ONE SHEET</text>
    </g>

    <g class="press-sheet" data-press-sheet>
      <rect x="${sheetX + 4}" y="${sheetY + 5}" width="${sheetW}" height="${sheetH}" fill="${INK}" opacity="0.14"/>
      <rect x="${sheetX}" y="${sheetY}" width="${sheetW}" height="${sheetH}" fill="${PAPER}" stroke="${INK}" stroke-width="1.6"/>
      <g transform="translate(${sheetX} ${sheetY})">
        ${sheetStripes}
        <rect x="${stripeInset}" y="5" width="34" height="3" fill="${INK}"/>
        <rect x="${sheetW - stripeInset - 34}" y="5" width="34" height="3" fill="${INK}"/>
        <circle cx="${sheetW - 22}" cy="24" r="2.4" fill="none" stroke="${INK}" stroke-width="1"/>
        <path d="M ${sheetW - 30} 24 H ${sheetW - 14} M ${sheetW - 22} 16 V 32" stroke="${INK}" stroke-width="0.8"/>
      </g>
    </g>

    <g fill="none" stroke="${INK}" stroke-width="1.2">
      <path d="M 24 24 H 48 M 24 24 V 48"/>
      <path d="M 1176 24 H 1152 M 1176 24 V 48"/>
      <path d="M 24 396 H 48 M 24 396 V 372"/>
      <path d="M 1176 396 H 1152 M 1176 396 V 372"/>
    </g>
  </svg>`;
}

/** Static SVG size hint exposed for tests and docs. */
export const PRESS_MACHINE_VIEWBOX = { width: 1200, height: 420 } as const;
