import type { Artboard } from './types';
import {
  BODY_FONT,
  COBALT,
  INK,
  MONO_FONT,
  PAPER,
  VERMILION,
  nextUid,
  registrationTarget,
  round,
  svgDocument,
} from './svg';

const r = round;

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
 * Counterform — a Bauhaus exhibition bill.
 *
 * A full-bleed geometric plate (vermilion circle, cobalt half-round, ink
 * quarter-round and a paper counter-cut) is computed from the plate's own
 * dimensions, then stacked against a heavy "COUNTER / FORM" wordmark. The
 * plate and the type block swap between a vertical and a side-by-side
 * arrangement so the composition recomposes rather than crops.
 */
export function renderCounterform(board: Artboard): string {
  const w = Math.max(1, board.width);
  const h = Math.max(1, board.height);
  const wide = w > h * 1.4;
  const unit = Math.min(w, h);
  const pad = unit * 0.075;
  const small = unit * 0.017;

  const headerBase = pad + small * 0.9;
  const headerRule = pad + small * 2.1;
  const footerBase = h - pad;
  const footerRule = h - pad - small * 2.3;
  const ruleW = Math.max(0.35, unit * 0.0014);

  let plateX: number;
  let plateY: number;
  let plateW: number;
  let plateH: number;
  let innerLeft: number;
  let innerW: number;
  let titleY1: number;
  let titleY2: number;
  let fontSize: number;

  if (wide) {
    plateX = 0;
    plateY = 0;
    plateW = w * 0.56;
    plateH = h;
    innerLeft = plateW + pad;
    innerW = Math.max(1, w - plateW - pad * 2);
    const avail = footerRule - headerRule;
    const widthFit = innerW / 5;
    const heightFit = Math.max(1, (avail - small * 3) / (0.8 + 0.72));
    fontSize = Math.min(widthFit, heightFit);
    const lineH = fontSize * 0.8;
    const capH = fontSize * 0.72;
    const titleTop = headerRule + Math.max(small * 1.5, (avail - (lineH + capH)) / 2);
    titleY1 = titleTop + capH;
    titleY2 = titleY1 + lineH;
  } else {
    innerLeft = pad;
    innerW = w - pad * 2;
    fontSize = innerW / 5;
    const lineH = fontSize * 0.8;
    const capH = fontSize * 0.72;
    plateX = 0;
    plateY = headerRule + small * 0.9;
    plateW = w;
    titleY2 = footerRule - small * 3.4;
    titleY1 = titleY2 - lineH;
    plateH = Math.max(small * 6, titleY1 - capH - small * 2.8 - plateY);
  }

  const capH = fontSize * 0.72;
  const innerRight = innerLeft + innerW;
  const formW = innerW * 0.62;
  const formX = innerRight - formW;

  /* ---------------------------------------------------------------- plate */

  const clipId = nextUid('cf');
  const minDim = Math.min(plateW, plateH);
  const hair = Math.max(0.32, minDim * 0.0028);
  const gap = minDim * 0.035;
  const rV = Math.min(plateH * 0.4, plateW * 0.3);
  const rC = Math.min(plateH * 0.46, plateW * 0.36);
  const rI = Math.min(plateH * 0.52, plateW * 0.4);
  const vx = plateX + plateW * 0.24;
  const vy = plateY + plateH * 0.5;
  const cobaltX = plateX + plateW * 0.6;
  const cobaltY = plateY + plateH + rC * 0.04;
  const holeR = rC * 0.36;
  const holeX = plateX + plateW * 0.67;
  const holeY = plateY + plateH - holeR;
  const plateRight = plateX + plateW;

  const grid: string[] = [];
  for (let i = 1; i < 6; i += 1) {
    const x = plateX + (plateW * i) / 6;
    grid.push(`<line x1="${r(x)}" y1="${r(plateY)}" x2="${r(x)}" y2="${r(plateY + plateH)}"/>`);
  }
  for (let i = 1; i < 4; i += 1) {
    const y = plateY + (plateH * i) / 4;
    grid.push(`<line x1="${r(plateX)}" y1="${r(y)}" x2="${r(plateX + plateW)}" y2="${r(y)}"/>`);
  }

  const targetR = Math.max(small * 0.85, minDim * 0.022);
  const targetX = plateX + plateW * 0.075;
  const targetY = plateY + plateH * 0.115;

  const plate = `<g clip-path="url(#${clipId})">
    <g fill="none" stroke="${INK}" stroke-opacity="0.16" stroke-width="${r(hair)}">${grid.join('')}</g>
    <circle cx="${r(vx)}" cy="${r(vy)}" r="${r(rV)}" fill="${VERMILION}"/>
    <path d="M ${r(plateRight)} ${r(plateY)} H ${r(plateRight - rI)} A ${r(rI)} ${r(rI)} 0 0 1 ${r(plateRight)} ${r(plateY + rI)} Z" fill="${INK}"/>
    <path d="M ${r(cobaltX - rC)} ${r(cobaltY)} A ${r(rC)} ${r(rC)} 0 0 1 ${r(cobaltX + rC)} ${r(cobaltY)} Z" fill="${COBALT}" stroke="${PAPER}" stroke-width="${r(gap * 1.6)}" paint-order="stroke fill"/>
    <circle cx="${r(holeX)}" cy="${r(holeY)}" r="${r(holeR)}" fill="${PAPER}"/>
  </g>
  ${registrationTarget(targetX, targetY, targetR, INK, 'cf')}`;

  /* ----------------------------------------------------------- type & meta */

  const metaSpace = Math.max(1, formX - innerLeft);
  // The square (2.4em), the gap (0.9em) and the 13-character date (~8.6em)
  // have to share the space left of FORM, so the whole block scales to fit.
  const metaFs = Math.min(small, metaSpace / 12.5);
  const metaCenter = titleY2 - capH * 0.44;
  const squareSide = metaFs * 2.4;
  const squareY = metaCenter - squareSide / 2;
  const metaX = innerLeft + squareSide + metaFs * 0.9;
  const metaLead = metaFs * 1.65;
  const metaY1 = metaCenter - metaLead * 0.5 + metaFs * 0.36;
  const metaY2 = metaY1 + metaLead;

  const leftBudget = innerW * 0.58;
  const rightBudget = innerW * 0.4;
  const headerLeftAttrs = fitAttrs('BAUHAUS AUSSTELLUNG', small * 1.05, 0.16, leftBudget, 0.68);
  const headerRightAttrs = fitAttrs('PLAKAT NR. 04', small, 0.12, rightBudget, 0.6);
  const footerLeftAttrs = fitAttrs('FORM · FARBE · FLÄCHE', small, 0.14, leftBudget, 0.6);
  const footerRightAttrs = fitAttrs('TÄGLICH 10 — 18', small, 0.1, rightBudget, 0.6);

  const header = `<text x="${r(innerLeft)}" y="${r(headerBase)}" font-family="${BODY_FONT}" font-weight="700" font-size="${r(small * 1.05)}" letter-spacing="0.16em" fill="${INK}"${headerLeftAttrs}>BAUHAUS AUSSTELLUNG</text>
  <text x="${r(innerRight)}" y="${r(headerBase)}" text-anchor="end" font-family="${MONO_FONT}" font-size="${r(small)}" letter-spacing="0.12em" fill="${INK}"${headerRightAttrs}>PLAKAT NR. 04</text>`;

  const wordmark = `<text x="${r(innerLeft)}" y="${r(titleY1)}" font-family="${BODY_FONT}" font-weight="900" font-size="${r(fontSize)}" letter-spacing="-0.015em" fill="${INK}" textLength="${r(innerW)}" lengthAdjust="spacingAndGlyphs">COUNTER</text>
  <text x="${r(formX)}" y="${r(titleY2)}" font-family="${BODY_FONT}" font-weight="900" font-size="${r(fontSize)}" letter-spacing="-0.015em" fill="${INK}" textLength="${r(formW)}" lengthAdjust="spacingAndGlyphs">FORM</text>`;

  const meta = `<rect x="${r(innerLeft)}" y="${r(squareY)}" width="${r(squareSide)}" height="${r(squareSide)}" fill="${VERMILION}"/>
  <text x="${r(metaX)}" y="${r(metaY1)}" font-family="${MONO_FONT}" font-size="${r(metaFs)}" letter-spacing="0.1em" fill="${INK}">HALLE 03</text>
  <text x="${r(metaX)}" y="${r(metaY2)}" font-family="${MONO_FONT}" font-size="${r(metaFs)}" letter-spacing="0.06em" fill="${INK}">14.03 — 28.06</text>`;

  const footer = `<text x="${r(innerLeft)}" y="${r(footerBase)}" font-family="${MONO_FONT}" font-size="${r(small)}" letter-spacing="0.14em" fill="${INK}"${footerLeftAttrs}>FORM · FARBE · FLÄCHE</text>
  <text x="${r(innerRight)}" y="${r(footerBase)}" text-anchor="end" font-family="${MONO_FONT}" font-size="${r(small)}" letter-spacing="0.1em" fill="${INK}"${footerRightAttrs}>TÄGLICH 10 — 18</text>`;

  const rules = `<line x1="${r(innerLeft)}" y1="${r(headerRule)}" x2="${r(innerRight)}" y2="${r(headerRule)}" stroke="${INK}" stroke-width="${r(ruleW)}"/>
  <line x1="${r(innerLeft)}" y1="${r(footerRule)}" x2="${r(innerRight)}" y2="${r(footerRule)}" stroke="${INK}" stroke-width="${r(ruleW)}"/>`;

  const body = `${plate}${header}${rules}${wordmark}${meta}${footer}`;
  const defs = `<clipPath id="${clipId}"><rect x="${r(plateX)}" y="${r(plateY)}" width="${r(plateW)}" height="${r(plateH)}"/></clipPath>`;

  return svgDocument(board, body, { defs });
}
