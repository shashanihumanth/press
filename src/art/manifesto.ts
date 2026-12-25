import type { Artboard } from './types';
import {
  BODY_FONT,
  COBALT,
  DISPLAY_FONT,
  INK,
  MONO_FONT,
  VERMILION,
  cropMark,
  nextUid,
  registrationTarget,
  round,
  svgDocument,
} from './svg';

const r = round;
const DEG = Math.PI / 180;

/**
 * Approximate advance widths of the display lines in em, set heavy. They are
 * only used to choose a type size per line; textLength pins the final width so
 * fallback fonts can never overflow the sheet.
 */
const FORM_EM = 2.72;
const ISA_EM = 1.89;
const DECISION_EM = 4.85;

/** Skew of each baseline, in degrees. Alternating slopes give the stack its lurch. */
const SKEW_FORM = -2.2;
const SKEW_ISA = 1.7;
const SKEW_DECISION = -1.4;

/**
 * Height of the three-line stack per unit of measure width: cap height of FORM
 * plus the skew lift at the right edge plus two negative-leading baselines.
 */
const STACK_PER_WIDTH =
  0.72 / FORM_EM + Math.tan(Math.abs(SKEW_FORM) * DEG) + (2 * 0.78) / FORM_EM;

const MULTIPLY = 'mix-blend-mode:multiply';

/** Squeeze a line only when its estimated advance would overrun its column. */
function fitAttrs(
  text: string,
  fontSize: number,
  trackingEm: number,
  maxWidth: number,
  advanceEm: number,
): string {
  const natural = text.length * (advanceEm + trackingEm) * fontSize;
  return natural > maxWidth
    ? ` textLength="${r(maxWidth)}" lengthAdjust="spacingAndGlyphs"`
    : '';
}

/**
 * Form Is a Decision — a letterpress manifesto broadside.
 *
 * Three oversized lines (FORM / IS A / DECISION) are set tight to a common
 * measure with skewed baselines. Vermilion and cobalt discs overprint the type
 * and each other at multiply, while ink rules, a three-ink overprint key,
 * registration targets and crop marks keep the printer's craft in view. On
 * boards that are too wide to stack at full measure, the wordmark holds the
 * left column and the colour plate bleeds across the right.
 */
export function renderManifesto(board: Artboard): string {
  const w = Math.max(1, board.width);
  const h = Math.max(1, board.height);
  const unit = Math.min(w, h);
  const pad = unit * 0.07;
  const small = unit * 0.017;

  const headerBase = pad + small * 0.9;
  const headerRule = pad + small * 2.1;
  const footerBase = h - pad;
  const footerRule = h - pad - small * 2.3;
  const ruleW = Math.max(0.35, unit * 0.0014);
  const innerLeft = pad;
  const innerW = Math.max(1, w - pad * 2);
  const inset = pad * 0.45;
  const cropSize = small * 2.2;

  /* ----------------------------------------------------------- type scale */

  // Air above the first line and below the last, in the stacked arrangement.
  const gapTop = small * 4.6;
  const minPad = small * 3;
  const fitWidth = (footerRule - headerRule - gapTop - minPad) / STACK_PER_WIDTH;
  const stacked = fitWidth >= innerW;
  // In the side-by-side arrangement the wordmark keeps at most two thirds of
  // the measure so a colour field always has room to breathe beside it.
  const typeW = stacked ? innerW : Math.max(1, Math.min(fitWidth, innerW * 0.66));

  const f1 = typeW / FORM_EM;
  const f3 = typeW / DECISION_EM;
  const cap1 = f1 * 0.72;
  const cap3 = f3 * 0.72;
  const lead = f1 * 0.78;
  const shift1 = Math.tan(SKEW_FORM * DEG) * typeW;
  const stackHeight = cap1 + Math.abs(shift1) + 2 * lead;
  const stackTop = stacked
    ? headerRule + gapTop
    : headerRule + Math.max(gapTop, (footerRule - headerRule - stackHeight) / 2);
  const y1 = stackTop + cap1 + Math.abs(shift1);
  const y2 = y1 + lead;
  const y3 = y2 + lead;

  const typeRight = innerLeft + typeW;
  const isaW = ISA_EM * f1;
  const isaX = typeRight - isaW;

  // A cobalt counter sits in the gap left of "IS A".
  const gap = (typeW * (FORM_EM - ISA_EM)) / FORM_EM;
  const gapR = gap * 0.42;
  const gapCx = innerLeft + gap * 0.5;
  const gapCy = y2 + Math.tan(SKEW_ISA * DEG) * (gapCx - innerLeft) - cap1 * 0.45;

  /* ------------------------------------------------------------- geometry */

  let geometry: string;
  let extras: string;
  let defs = '';
  let footerRuleEnd = typeRight;

  if (stacked) {
    // Vermilion sun behind the lower right of DECISION, cobalt overprint disc
    // bleeding off the bottom edge.
    const sunX = innerLeft + typeW * 0.76;
    const sunBaseline = y3 + Math.tan(SKEW_DECISION * DEG) * (sunX - innerLeft);
    const sunTop = sunBaseline - cap3 * 0.35;
    const sunR = Math.max(
      small,
      Math.min(typeW * 0.46, (footerRule - sunTop) / 2 + small * 2),
    );
    const sunY = sunTop + sunR;
    const discR = sunR * 0.56;
    const discX = innerLeft + typeW * 0.92;
    const discY = h - discR * 0.35;

    // The footer rule yields to the artwork instead of running through it.
    const clearances: number[] = [];
    if (Math.abs(footerRule - sunY) < sunR) {
      clearances.push(
        sunX - Math.sqrt(sunR * sunR - (footerRule - sunY) * (footerRule - sunY)),
      );
    }
    if (Math.abs(footerRule - discY) < discR) {
      clearances.push(
        discX - Math.sqrt(discR * discR - (footerRule - discY) * (footerRule - discY)),
      );
    }
    if (clearances.length > 0) {
      footerRuleEnd = Math.max(
        innerLeft + small * 6,
        Math.min(typeRight, Math.min(...clearances) - small * 1.6),
      );
    }

    geometry = `<circle style="${MULTIPLY}" cx="${r(sunX)}" cy="${r(sunY)}" r="${r(sunR)}" fill="${VERMILION}"/>
  <circle style="${MULTIPLY}" cx="${r(discX)}" cy="${r(discY)}" r="${r(discR)}" fill="${COBALT}"/>`;

    /* three-ink overprint key, target and italic caption in the lower left */
    const barSide = small * 3;
    const barStep = barSide * 0.66;
    const barTotalW = barSide + barStep * 2;
    const targetR = small;
    const targetCx = innerLeft + targetR * 1.5;
    const targetCy = footerRule - targetR * 1.6;
    const barX = targetCx + targetR * 1.5 + small * 1.4;
    const barY = targetCy - barSide / 2;
    const labelX = barX + barTotalW + small * 1.2;
    const labelY = targetCy + small * 0.36;
    const italicY = barY - small * 1.5;

    extras = `<text x="${r(innerLeft)}" y="${r(italicY)}" font-family="${DISPLAY_FONT}" font-style="italic" font-size="${r(small * 2.6)}" fill="${INK}">a broadside</text>
  ${registrationTarget(targetCx, targetCy, targetR, INK, 'mf')}
  <rect style="${MULTIPLY}" x="${r(barX)}" y="${r(barY)}" width="${r(barSide)}" height="${r(barSide)}" fill="${INK}"/>
  <rect style="${MULTIPLY}" x="${r(barX + barStep)}" y="${r(barY)}" width="${r(barSide)}" height="${r(barSide)}" fill="${VERMILION}"/>
  <rect style="${MULTIPLY}" x="${r(barX + barStep * 2)}" y="${r(barY)}" width="${r(barSide)}" height="${r(barSide)}" fill="${COBALT}"/>
  <text x="${r(labelX)}" y="${r(labelY)}" font-family="${MONO_FONT}" font-size="${r(small)}" letter-spacing="0.12em" fill="${INK}">3 INKS · OVERPRINT</text>`;
  } else {
    // Side-by-side recomposition: the wordmark holds the left column and the
    // colour plate bleeds across the right.
    const geoLeft = typeRight + pad * 0.9;
    const fieldW = Math.max(1, w - geoLeft);
    const clipId = nextUid('mf');
    // The disc is pinned to the sun so the two always overlap, however wide
    // the sheet becomes; its radius follows the plate so it stays inside.
    const sunR = Math.min(fieldW * 0.44, h * 0.6);
    const sunX = geoLeft + fieldW * 0.44;
    const sunY = h * 0.5;
    const discR = sunR * 0.62;
    const discX = sunX + sunR * 1.18;
    const discY = sunY + sunR * 0.62;

    geometry = `<g clip-path="url(#${clipId})">
    <circle style="${MULTIPLY}" cx="${r(sunX)}" cy="${r(sunY)}" r="${r(sunR)}" fill="${VERMILION}"/>
    <circle style="${MULTIPLY}" cx="${r(discX)}" cy="${r(discY)}" r="${r(discR)}" fill="${COBALT}"/>
  </g>`;
    defs = `<clipPath id="${clipId}"><rect x="${r(geoLeft)}" y="0" width="${r(fieldW)}" height="${r(h)}"/></clipPath>`;

    /* overprint key in the paper corner of the colour plate, sized to fit */
    const barSide = small * 3;
    const barStep = barSide * 0.66;
    const barTotalW = barSide + barStep * 2;
    const targetR = small;
    const targetCx = geoLeft + targetR * 1.4;
    // Sit above the bottom crop marks so the key never collides with them.
    const targetCy = h - inset - cropSize - small * 2.4;
    const barX = targetCx + targetR * 1.5 + small * 1.4;
    const barY = targetCy - barSide / 2;
    const labelX = barX + barTotalW + small * 1.2;
    const labelY = targetCy + small * 0.36;
    const keyWidth = barTotalW + targetR * 1.5 + small * 1.4 + small * 1.2;
    const labels = ['3 INKS · OVERPRINT', '3 INKS'];
    let keyLabel = '';
    for (const candidate of labels) {
      const needed = keyWidth + candidate.length * 0.72 * small;
      if (needed <= fieldW - small * 0.6) {
        keyLabel = candidate;
        break;
      }
    }

    extras = `${registrationTarget(targetCx, targetCy, targetR, INK, 'mf')}
  <rect style="${MULTIPLY}" x="${r(barX)}" y="${r(barY)}" width="${r(barSide)}" height="${r(barSide)}" fill="${INK}"/>
  <rect style="${MULTIPLY}" x="${r(barX + barStep)}" y="${r(barY)}" width="${r(barSide)}" height="${r(barSide)}" fill="${VERMILION}"/>
  <rect style="${MULTIPLY}" x="${r(barX + barStep * 2)}" y="${r(barY)}" width="${r(barSide)}" height="${r(barSide)}" fill="${COBALT}"/>${
      keyLabel
        ? `\n  <text x="${r(labelX)}" y="${r(labelY)}" font-family="${MONO_FONT}" font-size="${r(small)}" letter-spacing="0.12em" fill="${INK}">${keyLabel}</text>`
        : ''
    }`;
  }

  /* ---------------------------------------------------------------- wordmark */

  const wordmark = `<text style="${MULTIPLY}" transform="translate(${r(innerLeft)} ${r(y1)}) skewY(${SKEW_FORM})" font-family="${BODY_FONT}" font-weight="900" font-size="${r(f1)}" letter-spacing="-0.015em" fill="${INK}" textLength="${r(typeW)}" lengthAdjust="spacingAndGlyphs">FORM</text>
  <text style="${MULTIPLY}" transform="translate(${r(isaX)} ${r(y2)}) skewY(${SKEW_ISA})" font-family="${BODY_FONT}" font-weight="900" font-size="${r(f1)}" letter-spacing="-0.015em" fill="${VERMILION}" textLength="${r(isaW)}" lengthAdjust="spacingAndGlyphs">IS A</text>
  <text style="${MULTIPLY}" transform="translate(${r(innerLeft)} ${r(y3)}) skewY(${SKEW_DECISION})" font-family="${BODY_FONT}" font-weight="900" font-size="${r(f3)}" letter-spacing="-0.015em" fill="${COBALT}" textLength="${r(typeW)}" lengthAdjust="spacingAndGlyphs">DECISION</text>`;

  const counter = `<circle style="${MULTIPLY}" cx="${r(gapCx)}" cy="${r(gapCy)}" r="${r(gapR)}" fill="${COBALT}"/>`;

  /* ------------------------------------------------------------ furniture */

  const leftBudget = typeW * 0.58;
  const rightBudget = typeW * 0.4;

  const headerLeftAttrs = fitAttrs('MANIFESTO', small * 1.05, 0.16, leftBudget, 0.68);
  const headerRightFull = 'THREE INKS · ONE SHEET';
  const headerRightText =
    headerRightFull.length * (0.6 + 0.12) * small <= rightBudget
      ? headerRightFull
      : 'ONE SHEET';
  const headerRightAttrs = fitAttrs(headerRightText, small, 0.12, rightBudget, 0.6);

  const footerLeftAttrs = fitAttrs(
    'PRINTED MATTER · NO. 01',
    small,
    0.14,
    leftBudget,
    0.6,
  );
  const footerRightFull = 'INK × VERMILION × COBALT';
  const footerRightText =
    footerRightFull.length * (0.6 + 0.1) * small <= rightBudget
      ? footerRightFull
      : 'OVERPRINT';
  const footerRightAttrs = fitAttrs(footerRightText, small, 0.1, rightBudget, 0.6);

  const header = `<text x="${r(innerLeft)}" y="${r(headerBase)}" font-family="${BODY_FONT}" font-weight="700" font-size="${r(small * 1.05)}" letter-spacing="0.16em" fill="${INK}"${headerLeftAttrs}>MANIFESTO</text>
  <text x="${r(typeRight)}" y="${r(headerBase)}" text-anchor="end" font-family="${MONO_FONT}" font-size="${r(small)}" letter-spacing="0.12em" fill="${INK}"${headerRightAttrs}>${headerRightText}</text>`;

  const footer = `<text x="${r(innerLeft)}" y="${r(footerBase)}" font-family="${MONO_FONT}" font-size="${r(small)}" letter-spacing="0.14em" fill="${INK}"${footerLeftAttrs}>PRINTED MATTER · NO. 01</text>${
    stacked
      ? ''
      : `\n  <text x="${r(typeRight)}" y="${r(footerBase)}" text-anchor="end" font-family="${MONO_FONT}" font-size="${r(small)}" letter-spacing="0.1em" fill="${INK}"${footerRightAttrs}>${footerRightText}</text>`
  }`;

  const rules = `<line x1="${r(innerLeft)}" y1="${r(headerRule)}" x2="${r(typeRight)}" y2="${r(headerRule)}" stroke="${INK}" stroke-width="${r(ruleW)}"/>
  <line x1="${r(innerLeft)}" y1="${r(footerRule)}" x2="${r(footerRuleEnd)}" y2="${r(footerRule)}" stroke="${INK}" stroke-width="${r(ruleW)}"/>`;

  /* crop marks, mirrored into each corner of the sheet */
  const marks = `<g fill="none" stroke="${INK}">${cropMark(inset, inset, cropSize, INK)}</g>
  <g transform="translate(${r(w)} 0) scale(-1 1)">${cropMark(inset, inset, cropSize, INK)}</g>
  <g transform="translate(0 ${r(h)}) scale(1 -1)">${cropMark(inset, inset, cropSize, INK)}</g>
  <g transform="translate(${r(w)} ${r(h)}) scale(-1 -1)">${cropMark(inset, inset, cropSize, INK)}</g>`;

  const body = `${geometry}${counter}${wordmark}${rules}${header}${footer}${extras}${marks}`;

  return svgDocument(board, body, { defs });
}
