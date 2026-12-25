import { createRng, range } from './rng';
import {
  COBALT,
  DISPLAY_FONT,
  INK,
  MONO_FONT,
  PAPER,
  PAPER_DEEP,
  VERMILION,
  cropMark,
  nextUid,
  registrationTarget,
  round,
  svgDocument,
} from './svg';
import type { Artboard } from './types';

/**
 * Herbarium No. 7 — a woodcut botanical plate.
 *
 * A single flowering sage sprig is cut from seeded stems and crenate leaf
 * silhouettes. Solid ink leaves carry carved paper veins; the outline leaves
 * take their halftone shading from dot patterns clipped to the leaf form.
 */

type LeafTone = 'ink' | 'outline' | 'vermilion' | 'cobalt';
type TextAnchor = 'start' | 'middle' | 'end';

interface Point {
  x: number;
  y: number;
}

interface Cubic {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  x3: number;
  y3: number;
}

interface LeafForm {
  d: string;
  veins: { d: string; width: number }[];
}

interface Env {
  defs: string[];
  unit: number;
  inkFine: string;
  inkDense: string;
  paperDots: string;
}

interface Sheet {
  w: number;
  h: number;
  unit: number;
  frame: number;
  innerW: number;
  innerH: number;
}

interface TextOptions {
  family?: string;
  fill?: string;
  anchor?: TextAnchor;
  tracking?: number;
  weight?: number;
  opacity?: number;
  italic?: boolean;
  preserve?: boolean;
  textLength?: number;
  lengthAdjust?: 'spacing' | 'spacingAndGlyphs';
}

/** Width of "HERBARIUM No. 7" in Instrument Serif, in ems. */
const TITLE_EMS = 6.19;
/** Width of "HERBARIUM" in Instrument Serif, in ems. */
const CAP_EMS = 4.376;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function smooth01(value: number, from: number, to: number): number {
  if (value <= from) return 0;
  if (value >= to) return 1;
  const t = (value - from) / (to - from);
  return t * t * (3 - 2 * t);
}

function text(x: number, y: number, size: number, content: string, options: TextOptions = {}): string {
  const attributes = [
    `x="${round(x)}"`,
    `y="${round(y)}"`,
    `font-family="${options.family ?? MONO_FONT}"`,
    `font-size="${round(size)}"`,
    `fill="${options.fill ?? INK}"`,
    `text-anchor="${options.anchor ?? 'start'}"`,
    options.tracking !== undefined ? `letter-spacing="${round(options.tracking)}"` : '',
    options.weight !== undefined ? `font-weight="${options.weight}"` : '',
    options.opacity !== undefined ? `opacity="${round(options.opacity)}"` : '',
    options.italic ? 'font-style="italic"' : '',
    options.preserve ? 'xml:space="preserve"' : '',
    options.textLength !== undefined
      ? `textLength="${round(options.textLength)}" lengthAdjust="${options.lengthAdjust ?? 'spacing'}"`
      : '',
  ]
    .filter(Boolean)
    .join(' ');
  return `<text ${attributes}>${content}</text>`;
}

function dotPattern(id: string, size: number, radius: number, color: string, opacity: number): string {
  const dots = [
    [size * 0.25, size * 0.25],
    [size * 0.75, size * 0.75],
  ]
    .map(
      ([cx, cy]) =>
        `<circle cx="${round(cx)}" cy="${round(cy)}" r="${round(radius)}" fill="${color}" fill-opacity="${round(opacity)}"/>`,
    )
    .join('');
  return `<pattern id="${id}" width="${round(size)}" height="${round(size)}" patternUnits="userSpaceOnUse" patternTransform="rotate(27)">${dots}</pattern>`;
}

function cubicPoint(curve: Cubic, t: number): Point {
  const mt = 1 - t;
  const a = mt * mt * mt;
  const b = 3 * mt * mt * t;
  const c = 3 * mt * t * t;
  const d = t * t * t;
  return {
    x: a * curve.x0 + b * curve.x1 + c * curve.x2 + d * curve.x3,
    y: a * curve.y0 + b * curve.y1 + c * curve.y2 + d * curve.y3,
  };
}

function cubicTangent(curve: Cubic, t: number): Point {
  const mt = 1 - t;
  return {
    x: 3 * mt * mt * (curve.x1 - curve.x0) + 6 * mt * t * (curve.x2 - curve.x1) + 3 * t * t * (curve.x3 - curve.x2),
    y: 3 * mt * mt * (curve.y1 - curve.y0) + 6 * mt * t * (curve.y2 - curve.y1) + 3 * t * t * (curve.y3 - curve.y2),
  };
}

/** Angle in degrees measured clockwise from "up". */
function upAngle(tangent: Point): number {
  return (Math.atan2(tangent.x, -tangent.y) * 180) / Math.PI;
}

function direction(angle: number): Point {
  const rad = (angle * Math.PI) / 180;
  return { x: Math.sin(rad), y: -Math.cos(rad) };
}

function lineCurve(from: Point, to: Point, bend: number): Cubic {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy) || 1;
  const nx = -dy / length;
  const ny = dx / length;
  return {
    x0: from.x,
    y0: from.y,
    x1: from.x + dx * 0.34 + nx * bend,
    y1: from.y + dy * 0.34 + ny * bend,
    x2: from.x + dx * 0.66 + nx * bend,
    y2: from.y + dy * 0.66 + ny * bend,
    x3: to.x,
    y3: to.y,
  };
}

/** A tapered woodcut stroke: the centre line of a cubic expanded to a filled outline. */
function taperedPath(curve: Cubic, startWidth: number, endWidth: number, samples = 20): string {
  const left: Point[] = [];
  const right: Point[] = [];
  for (let index = 0; index <= samples; index += 1) {
    const t = index / samples;
    const point = cubicPoint(curve, t);
    const tangent = cubicTangent(curve, t);
    const length = Math.hypot(tangent.x, tangent.y) || 1;
    const nx = -tangent.y / length;
    const ny = tangent.x / length;
    const half = (startWidth + (endWidth - startWidth) * t) / 2;
    left.push({ x: point.x + nx * half, y: point.y + ny * half });
    right.push({ x: point.x - nx * half, y: point.y - ny * half });
  }
  const first = left[0] ?? { x: curve.x0, y: curve.y0 };
  let d = `M${round(first.x)} ${round(first.y)}`;
  for (let index = 1; index < left.length; index += 1) {
    const point = left[index];
    if (point) d += `L${round(point.x)} ${round(point.y)}`;
  }
  for (let index = right.length - 1; index >= 0; index -= 1) {
    const point = right[index];
    if (point) d += `L${round(point.x)} ${round(point.y)}`;
  }
  return `${d}Z`;
}

/** One crenate leaf outline with carved veins, built in local space (base at 0,0; tip at 0,-L). */
function buildLeaf(rng: () => number, length: number, width: number, teeth: number): LeafForm {
  const steps = 34;
  const phaseLeft = rng();
  const phaseRight = rng();
  const depthLeft = range(rng, 0.72, 0.84);
  const depthRight = range(rng, 0.72, 0.84);
  const lean = range(rng, -0.03, 0.03);
  const skew = range(rng, 0.84, 1.06);
  const widthLeft = width * range(rng, 0.95, 1.02);
  const widthRight = width * range(rng, 0.95, 1.02);
  const wobbleLeft = range(rng, 0, Math.PI * 2);
  const wobbleRight = range(rng, 0, Math.PI * 2);
  const centerAt = (t: number): number => lean * length * t * t;
  const left: Point[] = [];
  const right: Point[] = [];

  for (let index = 1; index < steps; index += 1) {
    const t = index / steps;
    const profile = Math.pow(Math.sin(Math.PI * Math.pow(t, skew)), 0.82);
    const blend = smooth01(t, 0.05, 0.18) * (1 - smooth01(t, 0.84, 0.97));
    const leftFraction = (t * teeth + phaseLeft) % 1;
    const rightFraction = (t * teeth + phaseRight) % 1;
    const leftStep = leftFraction > 0.62 ? depthLeft : 1;
    const rightStep = rightFraction > 0.62 ? depthRight : 1;
    // A slow wobble keeps long edges hand-cut while the margin steps stay crisp.
    const wobbleL = 1 + 0.022 * Math.sin(t * 15.5 + wobbleLeft) + 0.011 * Math.sin(t * 29 + wobbleLeft * 2);
    const wobbleR = 1 + 0.022 * Math.sin(t * 15.5 + wobbleRight) + 0.011 * Math.sin(t * 29 + wobbleRight * 2);
    const cx = centerAt(t);
    const y = -t * length;
    const halfLeft = widthLeft * profile * (1 - (1 - leftStep) * blend) * wobbleL;
    const halfRight = widthRight * profile * (1 - (1 - rightStep) * blend) * wobbleR;
    left.push({ x: cx - halfLeft, y });
    right.push({ x: cx + halfRight, y });
  }

  const tip: Point = { x: centerAt(1), y: -length };
  let d = 'M0 0';
  for (const point of right) d += `L${round(point.x)} ${round(point.y)}`;
  d += `L${round(tip.x)} ${round(tip.y)}`;
  for (let index = left.length - 1; index >= 0; index -= 1) {
    const point = left[index];
    if (point) d += `L${round(point.x)} ${round(point.y)}`;
  }
  d += 'Z';

  // Veins are grouped into a handful of compound paths so each leaf adds only
  // a few nodes, while the width still tapers along the blade.
  const lateralThick: string[] = [];
  const lateralThin: string[] = [];
  const twigs: string[] = [];
  const pairs = 5;
  for (let pair = 0; pair < pairs; pair += 1) {
    const t = 0.15 + (pair / (pairs - 1)) * 0.62;
    const profile = Math.pow(Math.sin(Math.PI * Math.pow(t, skew)), 0.82);
    const half = width * profile;
    const cx = centerAt(t);
    const y = -t * length;
    for (const side of [-1, 1]) {
      const p0 = { x: cx, y };
      const p1 = { x: cx + side * half * 0.36, y: y - length * 0.022 };
      const p2 = { x: cx + side * half * 0.74, y: y - length * 0.1 };
      const lateral = `M${round(p0.x)} ${round(p0.y)} Q${round(p1.x)} ${round(p1.y)} ${round(p2.x)} ${round(p2.y)}`;
      if (pair < 2) lateralThick.push(lateral);
      else lateralThin.push(lateral);
      // A short secondary vein splits toward the tip.
      const mx = 0.25 * p0.x + 0.5 * p1.x + 0.25 * p2.x;
      const my = 0.25 * p0.y + 0.5 * p1.y + 0.25 * p2.y;
      twigs.push(
        `M${round(mx)} ${round(my)} Q${round(mx + side * half * 0.04)} ${round(my - length * 0.03)} ${round(mx + side * half * 0.16)} ${round(my - length * 0.055)}`,
      );
    }
  }

  const veins: { d: string; width: number }[] = [
    {
      d: `M0 ${round(-length * 0.03)} L${round(centerAt(0.45))} ${round(-length * 0.45)}`,
      width: Math.max(0.32, width * 0.05),
    },
    {
      d: `M${round(centerAt(0.45))} ${round(-length * 0.45)} L${round(centerAt(0.9))} ${round(-length * 0.9)}`,
      width: Math.max(0.22, width * 0.026),
    },
    { d: lateralThick.join(''), width: Math.max(0.2, width * 0.022) },
    { d: lateralThin.join(''), width: Math.max(0.18, width * 0.018) },
    { d: twigs.join(''), width: Math.max(0.16, width * 0.014) },
  ];

  return { d, veins };
}

function renderLeaf(
  env: Env,
  options: { base: Point; angle: number; length: number; width: number; tone: LeafTone; seed: string; teeth: number; highlight: boolean },
): string {
  const rng = createRng(options.seed);
  const form = buildLeaf(rng, options.length, options.width, options.teeth);
  const clipId = nextUid('herbarium-clip');
  const outline = options.tone === 'outline';
  const solidFill = options.tone === 'vermilion' ? VERMILION : options.tone === 'cobalt' ? COBALT : INK;
  const fill = outline ? PAPER_DEEP : solidFill;
  const veinColor = outline ? INK : PAPER;
  const length = options.length;
  const shadeWidth = options.width * 1.45;
  const strokeWidth = Math.max(0.72 * env.unit, options.width * 0.038);
  const transform = `translate(${round(options.base.x)} ${round(options.base.y)}) rotate(${round(options.angle)})`;

  let markup = `<g data-part="leaf" transform="${transform}">`;
  markup += `<path d="${form.d}" fill="${fill}"${
    outline ? ` stroke="${INK}" stroke-width="${round(strokeWidth)}" stroke-linejoin="round"` : ''
  }/>`;

  if (outline || options.highlight) {
    env.defs.push(`<clipPath id="${clipId}"><path d="${form.d}"/></clipPath>`);
    let shading = '';
    if (outline) {
      shading += `<rect x="0" y="${round(-length)}" width="${round(shadeWidth)}" height="${round(length)}" fill="url(#${env.inkFine})"/>`;
      shading += `<path d="M0 ${round(-length * 0.44)} L${round(shadeWidth)} ${round(-length * 0.6)} L${round(shadeWidth)} 0 L0 0 Z" fill="url(#${env.inkDense})"/>`;
      shading += `<rect x="${round(-shadeWidth)}" y="${round(-length * 0.34)}" width="${round(shadeWidth)}" height="${round(length * 0.34)}" fill="url(#${env.inkFine})" opacity="0.7"/>`;
    } else {
      shading += `<path d="M0 ${round(-length * 0.56)} L${round(shadeWidth)} ${round(-length * 0.42)} L${round(shadeWidth)} 0 L0 0 Z" fill="url(#${env.paperDots})" opacity="0.8"/>`;
    }
    markup += `<g clip-path="url(#${clipId})">${shading}</g>`;
  }

  for (const vein of form.veins) {
    markup += `<path d="${vein.d}" fill="none" stroke="${veinColor}" stroke-width="${round(vein.width)}" stroke-linecap="round"${
      outline ? '' : ' opacity="0.94"'
    }/>`;
  }
  markup += '</g>';
  return markup;
}

function renderFlower(x: number, y: number, angle: number, size: number, color: string, unit: number): string {
  const p = (value: number): string => String(round(value * size));
  const petalStroke = round(Math.max(0.26 * unit, size * 0.035));
  const veinStroke = round(Math.max(0.2 * unit, size * 0.024));
  return (
    `<g data-part="flower" transform="translate(${round(x)} ${round(y)}) rotate(${round(angle)})">` +
    // Calyx cup.
    `<path d="M${p(-0.13)} 0 L${p(0.13)} 0 L${p(0.08)} ${p(0.26)} L0 ${p(0.34)} L${p(-0.08)} ${p(0.26)} Z" fill="${INK}"/>` +
    // Lower lip.
    `<path d="M${p(-0.3)} ${p(0.02)} C${p(-0.38)} ${p(-0.2)} ${p(-0.24)} ${p(-0.54)} 0 ${p(-0.6)} C${p(0.24)} ${p(-0.54)} ${p(0.38)} ${p(-0.2)} ${p(0.3)} ${p(0.02)} Z" fill="${color}" stroke="${PAPER}" stroke-width="${petalStroke}" stroke-linejoin="round"/>` +
    // Hood.
    `<path d="M${p(-0.2)} ${p(0.02)} C${p(-0.34)} ${p(-0.28)} ${p(-0.22)} ${p(-0.7)} ${p(0.05)} ${p(-0.9)} C${p(0.3)} ${p(-0.66)} ${p(0.28)} ${p(-0.26)} ${p(0.16)} ${p(0.02)} Z" fill="${color}" stroke="${PAPER}" stroke-width="${petalStroke}" stroke-linejoin="round"/>` +
    // Carved centre line.
    `<path d="M${p(0.02)} ${p(-0.14)} L${p(0.06)} ${p(-0.58)}" fill="none" stroke="${PAPER}" stroke-width="${veinStroke}" stroke-linecap="round" opacity="0.85"/>` +
    '</g>'
  );
}

function renderSpike(curve: Cubic, size: number, rng: () => number, env: Env): string {
  let markup = '';
  const whorls: [number, number, number][] = [
    [0.875, 64, 0.9],
    [0.94, 55, 0.98],
  ];
  for (const [t, spread, scale] of whorls) {
    const point = cubicPoint(curve, t);
    const angle = upAngle(cubicTangent(curve, t));
    const flowerSize = size * scale * range(rng, 0.94, 1.06);
    markup += renderFlower(
      point.x,
      point.y,
      angle + spread + range(rng, -4, 4),
      flowerSize,
      VERMILION,
      env.unit,
    );
    markup += renderFlower(
      point.x,
      point.y,
      angle - spread + range(rng, -4, 4),
      flowerSize * range(rng, 0.88, 1.02),
      VERMILION,
      env.unit,
    );
  }
  const tip = cubicPoint(curve, 1);
  const tipAngle = upAngle(cubicTangent(curve, 1));
  markup += renderFlower(tip.x, tip.y, tipAngle, size * 1.08, VERMILION, env.unit);
  markup += renderFlower(tip.x, tip.y, tipAngle - 46, size * 0.84, VERMILION, env.unit);
  markup += renderFlower(tip.x, tip.y, tipAngle + 46, size * 0.84, VERMILION, env.unit);
  return markup;
}

function cornerMarks(w: number, h: number, inset: number, size: number, color: string): string {
  return [
    `<g transform="translate(0 0)">${cropMark(inset, inset, size, color)}</g>`,
    `<g transform="translate(${round(w)} 0) scale(-1 1)">${cropMark(inset, inset, size, color)}</g>`,
    `<g transform="translate(0 ${round(h)}) scale(1 -1)">${cropMark(inset, inset, size, color)}</g>`,
    `<g transform="translate(${round(w)} ${round(h)}) scale(-1 -1)">${cropMark(inset, inset, size, color)}</g>`,
  ].join('');
}

function sheetRules(sheet: Sheet): string {
  const { frame, innerW, innerH, unit } = sheet;
  const inset = frame + 3.4 * unit;
  return (
    `<rect x="${round(frame)}" y="${round(frame)}" width="${round(innerW)}" height="${round(innerH)}" fill="none" stroke="${INK}" stroke-width="${round(0.5 * unit)}"/>` +
    `<rect x="${round(inset)}" y="${round(inset)}" width="${round(innerW - 6.8 * unit)}" height="${round(innerH - 6.8 * unit)}" fill="none" stroke="${INK}" stroke-width="${round(0.22 * unit)}" opacity="0.55"/>`
  );
}

function renderSeal(env: Env, cx: number, cy: number, radius: number): string {
  return (
    `<g data-part="seal">` +
    `<circle cx="${round(cx)}" cy="${round(cy)}" r="${round(radius)}" fill="${VERMILION}"/>` +
    `<circle cx="${round(cx)}" cy="${round(cy)}" r="${round(radius * 0.8)}" fill="none" stroke="${PAPER}" stroke-width="${round(0.38 * env.unit)}" opacity="0.85"/>` +
    text(cx, cy + radius * 0.37, radius * 1.15, '7', { family: DISPLAY_FONT, fill: PAPER, anchor: 'middle' }) +
    '</g>'
  );
}

function renderIndex(x: number, top: number, lineHeight: number, size: number, tracking: number): string {
  const rows: [string, string][] = [
    ['01', 'STEM'],
    ['02', 'LAMINA'],
    ['03', 'VENATION'],
    ['04', 'STIPPLE'],
  ];
  let markup = '';
  rows.forEach(([number, name], index) => {
    const y = top + index * lineHeight;
    markup += text(x, y, size, `<tspan fill="${VERMILION}" font-weight="600">${number}</tspan>  ${name}`, {
      anchor: 'end',
      tracking,
      preserve: true,
    });
  });
  return markup;
}

/** A leaf attached to a stem node by a short tapered petiole. */
function placeLeaf(
  env: Env,
  rng: () => number,
  options: {
    node: Point;
    angle: number;
    length: number;
    tone: LeafTone;
    seed: string;
    highlight: boolean;
    petioleBend?: number;
  },
): { petiole: string; leaf: string } {
  const length = options.length;
  const width = length * range(rng, 0.255, 0.29);
  const petiole = length * range(rng, 0.1, 0.135);
  const dir = direction(options.angle);
  const leafBase = { x: options.node.x + dir.x * petiole, y: options.node.y + dir.y * petiole };
  const petioleMarkup = `<path d="${taperedPath(
    lineCurve(options.node, leafBase, (options.petioleBend ?? 0) * length),
    1.9 * env.unit,
    1.15 * env.unit,
    10,
  )}" fill="${INK}"/>`;
  const leafMarkup = renderLeaf(env, {
    base: leafBase,
    angle: options.angle,
    length,
    width,
    tone: options.tone,
    seed: options.seed,
    teeth: clamp(Math.round(length / (9.5 * env.unit)), 5, 11),
    highlight: options.highlight,
  });
  return { petiole: petioleMarkup, leaf: leafMarkup };
}

function renderPortrait(sheet: Sheet, env: Env, marks: string, rules: string): string {
  const { w, frame, innerW, innerH, unit } = sheet;
  const cx = w / 2;
  const left = frame + 8 * unit;
  const right = w - frame - 8 * unit;
  let body = marks + rules;

  // Header.
  const kickerY = frame + innerH * 0.028;
  const kickerTrack = 1.15 * unit;
  const kickerLeft = 'PRESS EDITIONS · SPECIMEN PLATE';
  const kickerRight = 'PLATE VII';
  const kickerChars = kickerLeft.length + kickerRight.length;
  const kickerFit = (right - left - 6 * unit - kickerTrack * (kickerChars - 2)) / (0.6 * kickerChars);
  const kickerSize = Math.min(4.2 * unit, kickerFit);
  body += text(left, kickerY, kickerSize, kickerLeft, {
    tracking: kickerTrack,
    weight: 500,
    opacity: 0.82,
  });
  body += text(right, kickerY, kickerSize, kickerRight, {
    tracking: kickerTrack,
    weight: 500,
    opacity: 0.82,
    anchor: 'end',
  });

  // Title: sized from the column width, then capped so it never rides the kicker.
  const titleWidth = innerW * 0.86;
  const titleY = frame + innerH * 0.112;
  const titleFit = (titleY - kickerY - 2 * unit) / 0.72;
  const titleSize = Math.min(titleWidth / TITLE_EMS, titleFit);
  const titleSpan = titleSize * TITLE_EMS;
  body += text(
    cx,
    titleY,
    titleSize,
    `HERBARIUM <tspan font-style="italic" fill="${VERMILION}">No. 7</tspan>`,
    {
      family: DISPLAY_FONT,
      anchor: 'middle',
      textLength: titleSpan,
      lengthAdjust: 'spacingAndGlyphs',
    },
  );

  // Subtitle and rule.
  const subtitle = 'A WOODCUT STUDY IN FOUR PASSES';
  const subtitleSize = 4 * unit;
  const subtitleTrack = 1.5 * unit;
  const subtitleWidth = subtitle.length * 0.6 * subtitleSize + (subtitle.length - 1) * subtitleTrack;
  const subtitleY = titleY + innerH * 0.044;
  body += text(cx, subtitleY, subtitleSize, subtitle, {
    tracking: subtitleTrack,
    weight: 500,
    anchor: 'middle',
    opacity: 0.86,
    textLength: subtitleWidth,
    lengthAdjust: 'spacing',
  });
  const ruleY = titleY + innerH * 0.062;
  body += `<path d="M${round(left)} ${round(ruleY)} H${round(right)}" fill="none" stroke="${INK}" stroke-width="${round(0.35 * unit)}" opacity="0.55"/>`;

  // Art area.
  const labelRuleY = frame + innerH * 0.835;
  const artX = frame + innerW * 0.045;
  const artW = innerW * 0.91;
  const artY = ruleY + innerH * 0.028;
  const artBottom = labelRuleY - innerH * 0.03;
  const artH = artBottom - artY;
  const baseY = artBottom - artH * 0.022;
  const topY = artY + artH * 0.05;
  const stemH = baseY - topY;
  const leafMax = Math.min(artW * 0.39, stemH * 0.42);
  const stemBaseWidth = 3.8 * unit;
  const stemTopWidth = 1.15 * unit;
  const plantRng = createRng('herbarium-7/plant');

  const baseX = artX + artW * range(plantRng, 0.44, 0.48);
  const topX = baseX + artW * range(plantRng, 0.045, 0.07);
  const mainStem: Cubic = {
    x0: baseX,
    y0: baseY,
    x1: baseX - artW * range(plantRng, 0.02, 0.04),
    y1: baseY - stemH * 0.35,
    x2: topX + artW * range(plantRng, 0.01, 0.03),
    y2: baseY - stemH * 0.68,
    x3: topX,
    y3: topY,
  };
  const stemWidthAt = (t: number): number => stemBaseWidth + (stemTopWidth - stemBaseWidth) * t;

  // Side branch, right of the main stem.
  const branchNodeT = 0.335;
  const branchBase = cubicPoint(mainStem, branchNodeT);
  const branchAngle = upAngle(cubicTangent(mainStem, branchNodeT)) + range(plantRng, 24, 34);
  const branchLength = stemH * range(plantRng, 0.3, 0.34);
  const branchDir = direction(branchAngle);
  const branchTip = {
    x: branchBase.x + branchDir.x * branchLength,
    y: branchBase.y + branchDir.y * branchLength,
  };
  const branch: Cubic = {
    x0: branchBase.x,
    y0: branchBase.y,
    x1: branchBase.x + branchDir.x * branchLength * 0.38 + branchDir.y * branchLength * 0.04,
    y1: branchBase.y + branchDir.y * branchLength * 0.38 - branchDir.x * branchLength * 0.04,
    x2: branchTip.x - branchDir.x * branchLength * 0.24 - branchDir.y * branchLength * 0.06,
    y2: branchTip.y - branchDir.y * branchLength * 0.24 + branchDir.x * branchLength * 0.06,
    x3: branchTip.x,
    y3: branchTip.y,
  };

  // Draw order: branch, main stem, main leaves, flowers.
  body += `<path d="${taperedPath(branch, 2.2 * unit, 0.95 * unit, 18)}" fill="${INK}"/>`;

  const branchNodes: { t: number; side: -1 | 1; spread: number; size: number; tone: LeafTone }[] = [
    { t: 0.3, side: 1, spread: 64, size: 0.62, tone: 'ink' },
    { t: 0.54, side: -1, spread: 54, size: 0.54, tone: 'outline' },
    { t: 0.76, side: 1, spread: 44, size: 0.44, tone: 'ink' },
  ];
  branchNodes.forEach((node, index) => {
    const point = cubicPoint(branch, node.t);
    const angle = upAngle(cubicTangent(branch, node.t)) + node.side * (node.spread + range(plantRng, -4, 4));
    const placed = placeLeaf(env, plantRng, {
      node: point,
      angle,
      length: leafMax * node.size * range(plantRng, 0.94, 1.05),
      tone: node.tone,
      seed: `herbarium-7/branch-leaf-${index}`,
      highlight: node.tone === 'ink' && index === 0,
      petioleBend: range(plantRng, -0.02, 0.02),
    });
    body += placed.petiole + placed.leaf;
  });
  body += renderSpike(branch, leafMax * 0.105, plantRng, env);

  body += `<path d="${taperedPath(mainStem, stemBaseWidth, stemTopWidth, 24)}" fill="${INK}"/>`;

  const mainNodes: { t: number; spread: number; size: number; tones: [LeafTone, LeafTone] }[] = [
    { t: 0.235, spread: 99, size: 1, tones: ['outline', 'ink'] },
    { t: 0.425, spread: 88, size: 0.93, tones: ['ink', 'outline'] },
    { t: 0.6, spread: 74, size: 0.8, tones: ['ink', 'vermilion'] },
    { t: 0.745, spread: 58, size: 0.65, tones: ['cobalt', 'ink'] },
    { t: 0.855, spread: 44, size: 0.46, tones: ['outline', 'ink'] },
  ];
  mainNodes.forEach((node, index) => {
    const point = cubicPoint(mainStem, node.t);
    body += `<circle cx="${round(point.x)}" cy="${round(point.y)}" r="${round(stemWidthAt(node.t) * 0.68)}" fill="${INK}"/>`;
    const stemAngle = upAngle(cubicTangent(mainStem, node.t));
    ([-1, 1] as const).forEach((side) => {
      const angle = stemAngle + side * (node.spread + range(plantRng, -4, 4));
      const tone = node.tones[side === -1 ? 0 : 1];
      const length = leafMax * node.size * range(plantRng, 0.95, 1.05);
      const placed = placeLeaf(env, plantRng, {
        node: point,
        angle,
        length,
        tone,
        seed: `herbarium-7/main-leaf-${index}-${side}`,
        highlight: tone === 'ink' && index < 3,
        petioleBend: range(plantRng, -0.02, 0.02),
      });
      body += placed.petiole + placed.leaf;
    });
  });
  body += renderSpike(mainStem, leafMax * 0.118, plantRng, env);

  // Label block.
  body += `<path d="M${round(left)} ${round(labelRuleY)} H${round(right)}" fill="none" stroke="${INK}" stroke-width="${round(0.45 * unit)}"/>`;

  const sealR = innerW * 0.043;
  const sealCx = left + sealR;
  const sealCy = labelRuleY + innerH * 0.065;
  body += renderSeal(env, sealCx, sealCy, sealR);

  const labelX = sealCx + sealR + innerW * 0.03;
  const labelSize = innerW * 0.055;
  const labelY = labelRuleY + innerH * 0.058;
  body += text(labelX, labelY, labelSize, 'Salvia officinalis L.', {
    family: DISPLAY_FONT,
    italic: true,
    textLength: labelSize * 6.878,
    lengthAdjust: 'spacingAndGlyphs',
  });
  body += text(labelX, labelY + labelSize * 1.02, 4.1 * unit, 'FAM. LAMIACEAE · GARDEN SAGE', {
    tracking: 0.55 * unit,
    weight: 500,
    opacity: 0.86,
  });

  const indexSize = 3.9 * unit;
  body += renderIndex(right, labelRuleY + innerH * 0.035, innerH * 0.026, indexSize, 0.45 * unit);

  body += registrationTarget(labelX + innerW * 0.58, labelRuleY + innerH * 0.072, innerW * 0.021, COBALT, 'herbarium');

  // Footer.
  const footerY = frame + innerH - 6.5 * unit;
  body += text(left, footerY, 3.55 * unit, 'HERBARIUM NO. 7 · FOUR-PASS WOODCUT', {
    tracking: 0.45 * unit,
    weight: 500,
    opacity: 0.62,
  });
  body += text(right, footerY, 3.55 * unit, 'INK ON UNCOATED NATURAL · 250 GSM', {
    tracking: 0.45 * unit,
    weight: 500,
    opacity: 0.62,
    anchor: 'end',
  });

  return body;
}

function renderLandscape(sheet: Sheet, env: Env, marks: string, rules: string): string {
  const { w, frame, innerW, innerH, unit } = sheet;
  const innerBottom = frame + innerH;
  const xL = frame + 8 * unit;
  const right = w - frame - 8 * unit;
  const colW = innerW * 0.335;
  const xR = xL + colW;
  const separatorX = frame + innerW * 0.375;
  const kickerY = frame + innerH * 0.075;
  let body = marks + rules;

  // Header: the two runs share the narrow column, so size them to fit together.
  const kickerTrack = 1.15 * unit;
  const kickerLeft = 'PRESS EDITIONS · SPECIMEN PLATE';
  const kickerRight = 'PLATE VII';
  const kickerChars = kickerLeft.length + kickerRight.length;
  const kickerFit = (colW - 12 * unit - kickerTrack * (kickerChars - 2)) / (0.6 * kickerChars);
  const kickerSize = Math.min(4.8 * unit, kickerFit);
  body += text(xL, kickerY, kickerSize, kickerLeft, {
    tracking: kickerTrack,
    weight: 500,
    opacity: 0.82,
  });
  body += text(xR, kickerY, kickerSize, kickerRight, {
    tracking: kickerTrack,
    weight: 500,
    opacity: 0.82,
    anchor: 'end',
  });

  // Stacked title.
  const titleSize = Math.min((colW * 0.97) / CAP_EMS, innerH * 0.3);
  const titleTop = kickerY + innerH * 0.055;
  const titleY1 = titleTop + titleSize * 0.72;
  const titleY2 = titleY1 + titleSize * 0.8;
  body += text(
    xL,
    titleY1,
    titleSize,
    `HERBARIUM <tspan x="${round(xL)}" dy="${round(titleY2 - titleY1)}" font-style="italic" fill="${VERMILION}">No. 7</tspan>`,
    { family: DISPLAY_FONT },
  );

  const ruleY = titleY2 + innerH * 0.1;
  body += `<path d="M${round(xL)} ${round(ruleY)} H${round(xR)}" fill="none" stroke="${INK}" stroke-width="${round(0.4 * unit)}"/>`;

  // Seal and index at the foot of the column; the label block must clear them.
  const sealR = Math.min(innerH * 0.052, colW * 0.12);
  const sealBottom = innerBottom - innerH * 0.085;
  const sealCx = xL + sealR;
  const sealCy = sealBottom - sealR;
  const sealTop = sealCy - sealR;

  // Specimen label.
  const labelSize = Math.min(colW * 0.055, innerH * 0.06);
  const labelY = ruleY + innerH * 0.088;
  const labelLimit = sealTop - 1.2 * unit;
  body += text(xL, labelY, labelSize, 'Salvia officinalis L.', {
    family: DISPLAY_FONT,
    italic: true,
    textLength: labelSize * 6.878,
    lengthAdjust: 'spacingAndGlyphs',
  });
  const familySize = Math.min(5 * unit, labelSize * 0.62);
  const thirdSize = Math.min(4.5 * unit, labelSize * 0.5);
  const familyY = labelY + labelSize * 1.07;
  const thirdY = familyY + familySize * 1.35;
  if (familyY <= labelLimit) {
    body += text(xL, familyY, familySize, 'FAM. LAMIACEAE · GARDEN SAGE', {
      tracking: 0.65 * unit,
      weight: 500,
      opacity: 0.86,
    });
  }
  if (thirdY <= labelLimit) {
    body += text(xL, thirdY, thirdSize, 'WOODCUT IN FOUR PASSES · UNCOATED NATURAL', {
      tracking: 0.55 * unit,
      weight: 500,
      opacity: 0.64,
    });
  }

  body += renderSeal(env, sealCx, sealCy, sealR);
  const indexLine = innerH * 0.032;
  body += renderIndex(xR, sealBottom - indexLine * 3, indexLine, 4.6 * unit, 0.5 * unit);

  // Column separator.
  body += `<path d="M${round(separatorX)} ${round(frame + innerH * 0.05)} V${round(innerBottom - innerH * 0.05)}" fill="none" stroke="${INK}" stroke-width="${round(0.35 * unit)}" opacity="0.45"/>`;

  // Art area and horizontal sprig: opposite leaf pairs along a gently rising stem.
  const artX = separatorX + innerW * 0.018;
  const artRight = right;
  const artW = artRight - artX;
  const artY = frame + innerH * 0.055;
  const artBottom = innerBottom - innerH * 0.05;
  const artH = artBottom - artY;
  const leafMax = Math.min(artH * 0.39, artW * 0.19);
  const sprigRng = createRng('herbarium-7/sprig');

  const base = { x: artX + artW * 0.025, y: artY + artH * 0.7 };
  const tip = { x: artX + artW * 0.89, y: artY + artH * 0.24 };
  const rise = base.y - tip.y;
  const sprig: Cubic = {
    x0: base.x,
    y0: base.y,
    x1: base.x + artW * 0.3,
    y1: base.y - rise * 0.3,
    x2: tip.x - artW * 0.29,
    y2: tip.y + rise * 0.12,
    x3: tip.x,
    y3: tip.y,
  };
  body += `<path d="${taperedPath(sprig, 3.4 * unit, 1.05 * unit, 26)}" fill="${INK}"/>`;

  const sprigNodes: { t: number; spread: number; upper: [number, LeafTone]; lower: [number, LeafTone] }[] = [
    { t: 0.16, spread: 60, upper: [0.85, 'ink'], lower: [0.8, 'outline'] },
    { t: 0.36, spread: 62, upper: [1, 'ink'], lower: [0.95, 'ink'] },
    { t: 0.56, spread: 58, upper: [0.92, 'cobalt'], lower: [0.85, 'ink'] },
    { t: 0.74, spread: 58, upper: [0.72, 'vermilion'], lower: [0.65, 'outline'] },
  ];
  sprigNodes.forEach((node, index) => {
    const point = cubicPoint(sprig, node.t);
    body += `<circle cx="${round(point.x)}" cy="${round(point.y)}" r="${round((3.4 + (1.05 - 3.4) * node.t) * unit * 0.62)}" fill="${INK}"/>`;
    const stemAngle = upAngle(cubicTangent(sprig, node.t));
    ([-1, 1] as const).forEach((side) => {
      const spec = side === -1 ? node.upper : node.lower;
      const angle = stemAngle + side * (node.spread + range(sprigRng, -4, 4));
      const placed = placeLeaf(env, sprigRng, {
        node: point,
        angle,
        length: leafMax * spec[0] * range(sprigRng, 0.95, 1.05),
        tone: spec[1],
        seed: `herbarium-7/sprig-leaf-${index}-${side}`,
        highlight: spec[1] === 'ink' && index < 3,
        petioleBend: range(sprigRng, -0.02, 0.02),
      });
      body += placed.petiole + placed.leaf;
    });
  });
  body += renderSpike(sprig, leafMax * 0.13, sprigRng, env);

  // Art caption.
  const captionY = innerBottom - 2 * unit;
  body += text(artX, captionY, 4.2 * unit, 'FIG. 1 — FLOWERING SPRIG · SALVIA OFFICINALIS', {
    tracking: 0.75 * unit,
    weight: 500,
    opacity: 0.68,
  });

  // Registration target in the lower-right margin of the art field.
  const regR = innerH * 0.026;
  body += registrationTarget(right - regR * 1.3, innerBottom - innerH * 0.075, regR, COBALT, 'herbarium');

  return body;
}

export function renderHerbarium(board: Artboard): string {
  const w = Math.max(1, board.width);
  const h = Math.max(1, board.height);
  const minDim = Math.min(w, h);
  const unit = minDim / 300;
  const frame = minDim * 0.055;
  const sheet: Sheet = {
    w,
    h,
    unit,
    frame,
    innerW: w - frame * 2,
    innerH: h - frame * 2,
  };

  const env: Env = {
    defs: [],
    unit,
    inkFine: nextUid('herbarium-stipple-fine'),
    inkDense: nextUid('herbarium-stipple-dense'),
    paperDots: nextUid('herbarium-stipple-light'),
  };
  env.defs.push(
    dotPattern(env.inkFine, 3.6 * unit, 0.6 * unit, INK, 0.92),
    dotPattern(env.inkDense, 2.9 * unit, 0.78 * unit, INK, 0.95),
    dotPattern(env.paperDots, 3.3 * unit, 0.62 * unit, PAPER, 0.9),
  );

  const marks = cornerMarks(w, h, frame * 0.48, frame * 0.46, INK);
  const rules = sheetRules(sheet);
  const landscape = w / h > 1.35;
  const body = landscape ? renderLandscape(sheet, env, marks, rules) : renderPortrait(sheet, env, marks, rules);

  return svgDocument(board, body, { defs: env.defs.join(''), background: PAPER });
}
