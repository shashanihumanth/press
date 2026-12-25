import { createRng, range } from './rng';
import {
  COBALT,
  DISPLAY_FONT,
  INK,
  KRAFT,
  MONO_FONT,
  PAPER,
  VERMILION,
  cropMark,
  nextUid,
  registrationTarget,
  round,
  svgDocument,
} from './svg';
import type { Artboard } from './types';

/**
 * Contour Study 03 — a topographic survey.
 *
 * A seeded scalar field (gaussian hills over slow sinusoids) is sampled on a
 * modest grid and contoured with marching squares. Every threshold is emitted
 * as one path, so the poster stays light while the terrain runs edge to edge.
 */

interface Point {
  x: number;
  y: number;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Segment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

interface Level {
  value: number;
  major: boolean;
  segments: Segment[];
}

interface Field {
  value: (x: number, y: number) => number;
  peak: Point;
}

interface LabelOptions {
  family?: string;
  fill?: string;
  anchor?: 'start' | 'middle' | 'end';
  tracking?: number;
  weight?: number;
  opacity?: number;
  italic?: boolean;
  textLength?: number;
  lengthAdjust?: 'spacing' | 'spacingAndGlyphs';
  /** Extra raw attributes, e.g. paint-order or dy. */
  attr?: string;
}

/** Minor contour interval in normalized field units. */
const MINOR_STEP = 0.06;
/** Every fourth minor line is an index contour. */
const INDEX_EVERY = 4;
/** Logical elevation at normalized zero and metres per unit of field. */
const BASE_ELEVATION = 1000;
const ELEVATION_SPAN = 500;
/** Width of "CONTOUR STUDY 03" in Instrument Serif, in ems. */
const TITLE_EMS = 7.12;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function text(x: number, y: number, size: number, content: string, options: LabelOptions = {}): string {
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
    options.textLength !== undefined
      ? `textLength="${round(options.textLength)}" lengthAdjust="${options.lengthAdjust ?? 'spacing'}"`
      : '',
    options.attr ?? '',
  ]
    .filter(Boolean)
    .join(' ');
  return `<text ${attributes}>${content}</text>`;
}

/** JetBrains Mono advance width is 0.6 em; useful for reserving label space. */
function monoWidth(content: string, size: number, tracking: number): number {
  return content.length * 0.6 * size + Math.max(0, content.length - 1) * tracking;
}

function cornerMarks(w: number, h: number, inset: number, size: number, color: string): string {
  return [
    `<g transform="translate(0 0)">${cropMark(inset, inset, size, color)}</g>`,
    `<g transform="translate(${round(w)} 0) scale(-1 1)">${cropMark(inset, inset, size, color)}</g>`,
    `<g transform="translate(0 ${round(h)}) scale(1 -1)">${cropMark(inset, inset, size, color)}</g>`,
    `<g transform="translate(${round(w)} ${round(h)}) scale(-1 -1)">${cropMark(inset, inset, size, color)}</g>`,
  ].join('');
}

function expand(rect: Rect, amount: number): Rect {
  return { x: rect.x - amount, y: rect.y - amount, w: rect.w + amount * 2, h: rect.h + amount * 2 };
}

function pointInRect(point: Point, rect: Rect): boolean {
  return point.x >= rect.x && point.x <= rect.x + rect.w && point.y >= rect.y && point.y <= rect.y + rect.h;
}

function distanceToSegment(point: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy || 1;
  const t = clamp(((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSquared, 0, 1);
  return Math.hypot(point.x - (a.x + dx * t), point.y - (a.y + dy * t));
}

/**
 * Builds the deterministic elevation field. Hills follow the long axis of the
 * board so the terrain mass balances at ISO, tall, and landscape proportions.
 */
function createField(w: number, h: number): Field {
  const rng = createRng('contour-study-03/field');
  const aspect = w / h;
  const short = Math.min(w, h);
  const long = Math.max(w, h);
  const hills: { x: number; y: number; sigma: number; amp: number }[] = [];

  // fx, fy, amplitude, sigma (as a fraction of the short edge).
  const specs: [number, number, number, number][] =
    aspect >= 1
      ? [
          [0.42, 0.5, 1, 0.27],
          [0.66, 0.36, 0.78, 0.2],
          [0.2, 0.42, 0.68, 0.19],
          [0.84, 0.68, 0.6, 0.16],
          [0.58, 0.82, 0.52, 0.14],
          [0.32, 0.8, 0.5, 0.15],
        ]
      : aspect < 0.62
        ? [
            [0.42, 0.34, 1, 0.21],
            [0.7, 0.52, 0.74, 0.16],
            [0.28, 0.55, 0.62, 0.17],
            [0.68, 0.72, 0.66, 0.15],
            [0.3, 0.84, 0.56, 0.14],
            [0.66, 0.19, 0.46, 0.12],
          ]
        : [
            [0.42, 0.42, 1, 0.21],
            [0.72, 0.62, 0.72, 0.16],
            [0.27, 0.66, 0.6, 0.17],
            [0.2, 0.28, 0.46, 0.14],
            [0.7, 0.2, 0.5, 0.13],
          ];
  for (const [fx, fy, amp, sigma] of specs) {
    hills.push({
      x: w * (fx + range(rng, -0.022, 0.022)),
      y: h * (fy + range(rng, -0.022, 0.022)),
      sigma: short * sigma * range(rng, 0.92, 1.08),
      amp: amp * range(rng, 0.96, 1.04),
    });
  }

  const kx = ((Math.PI * 2) / long) * range(rng, 2.2, 2.8);
  const ky = ((Math.PI * 2) / short) * range(rng, 1.4, 1.9);
  const phaseA = range(rng, 0, Math.PI * 2);
  const phaseB = range(rng, 0, Math.PI * 2);

  const raw = (x: number, y: number): number => {
    let value = 0;
    for (const hill of hills) {
      const dx = x - hill.x;
      const dy = y - hill.y;
      value += hill.amp * Math.exp(-(dx * dx + dy * dy) / (2 * hill.sigma * hill.sigma));
    }
    // Slow swells keep low ground contoured all the way to the sheet edges.
    value += 0.085 * Math.sin(kx * x + ky * y * 0.6 + phaseA);
    value += 0.055 * Math.cos(kx * x * 0.62 - ky * y * 1.25 + phaseB);
    return value;
  };

  const sampleCols = 120;
  const sampleRows = Math.max(24, Math.round((sampleCols * h) / w));
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  let peak: Point = { x: w / 2, y: h / 2 };
  for (let j = 0; j <= sampleRows; j += 1) {
    for (let i = 0; i <= sampleCols; i += 1) {
      const x = (i / sampleCols) * w;
      const y = (j / sampleRows) * h;
      const value = raw(x, y);
      if (value < min) min = value;
      if (value > max) {
        max = value;
        peak = { x, y };
      }
    }
  }
  const span = max - min || 1;

  return { value: (x, y) => (raw(x, y) - min) / span, peak };
}

function marchingSquares(level: number, values: number[][], cols: number, rows: number, w: number, h: number): Segment[] {
  const segments: Segment[] = [];
  const cellW = w / cols;
  const cellH = h / rows;
  const interpolate = (a: number, b: number): number => (level - a) / (b - a);

  for (let j = 0; j < rows; j += 1) {
    const topRow = values[j];
    const bottomRow = values[j + 1];
    if (!topRow || !bottomRow) continue;
    for (let i = 0; i < cols; i += 1) {
      const a = topRow[i];
      const b = topRow[i + 1];
      const c = bottomRow[i + 1];
      const d = bottomRow[i];
      if (a === undefined || b === undefined || c === undefined || d === undefined) continue;
      const topLeft = a >= level;
      const topRight = b >= level;
      const bottomRight = c >= level;
      const bottomLeft = d >= level;
      const index = (topLeft ? 8 : 0) | (topRight ? 4 : 0) | (bottomRight ? 2 : 0) | (bottomLeft ? 1 : 0);
      if (index === 0 || index === 15) continue;

      const x0 = i * cellW;
      const x1 = x0 + cellW;
      const y0 = j * cellH;
      const y1 = y0 + cellH;
      const top: Point = { x: x0 + cellW * interpolate(a, b), y: y0 };
      const right: Point = { x: x1, y: y0 + cellH * interpolate(b, c) };
      const bottom: Point = { x: x0 + cellW * interpolate(d, c), y: y1 };
      const left: Point = { x: x0, y: y0 + cellH * interpolate(a, d) };
      const push = (from: Point, to: Point): void => {
        segments.push({ x1: from.x, y1: from.y, x2: to.x, y2: to.y });
      };

      switch (index) {
        case 1:
        case 14:
          push(left, bottom);
          break;
        case 2:
        case 13:
          push(bottom, right);
          break;
        case 3:
        case 12:
          push(left, right);
          break;
        case 4:
        case 11:
          push(top, right);
          break;
        case 6:
        case 9:
          push(top, bottom);
          break;
        case 7:
        case 8:
          push(top, left);
          break;
        case 5:
          // Saddle: the cell centre decides which diagonal connects.
          if ((a + b + c + d) / 4 >= level) {
            push(top, left);
            push(bottom, right);
          } else {
            push(top, right);
            push(bottom, left);
          }
          break;
        case 10:
          if ((a + b + c + d) / 4 >= level) {
            push(top, right);
            push(bottom, left);
          } else {
            push(top, left);
            push(bottom, right);
          }
          break;
        default:
          break;
      }
    }
  }
  return segments;
}

function segmentPath(segments: Segment[]): string {
  let d = '';
  for (const segment of segments) {
    d += `M${segment.x1.toFixed(1)} ${segment.y1.toFixed(1)}L${segment.x2.toFixed(1)} ${segment.y2.toFixed(1)}`;
  }
  return d;
}

function elevationOf(level: Level): number {
  return BASE_ELEVATION + Math.round((level.value / MINOR_STEP) * 30);
}

function renderNorthArrow(cx: number, cy: number, radius: number, declination: number, unit: number, label: string): string {
  const p = (value: number): string => String(round(value * radius));
  const tick = (angle: number): string => {
    const rad = (angle * Math.PI) / 180;
    const sin = Math.sin(rad);
    const cos = Math.cos(rad);
    return `M${round(cx + sin * radius * 0.86)} ${round(cy - cos * radius * 0.86)}L${round(cx + sin * radius * 1.02)} ${round(cy - cos * radius * 1.02)}`;
  };
  return (
    `<g data-part="north-arrow">` +
    `<circle cx="${round(cx)}" cy="${round(cy)}" r="${round(radius * 1.16)}" fill="${KRAFT}"/>` +
    `<circle cx="${round(cx)}" cy="${round(cy)}" r="${round(radius)}" fill="none" stroke="${COBALT}" stroke-width="${round(0.45 * unit)}"/>` +
    `<circle cx="${round(cx)}" cy="${round(cy)}" r="${round(radius * 0.8)}" fill="none" stroke="${COBALT}" stroke-width="${round(0.22 * unit)}" stroke-dasharray="${round(0.5 * unit)} ${round(1.6 * unit)}" opacity="0.7"/>` +
    `<path d="${tick(0)}${tick(90)}${tick(180)}${tick(270)}" fill="none" stroke="${COBALT}" stroke-width="${round(0.35 * unit)}"/>` +
    `<g transform="translate(${round(cx)} ${round(cy)}) rotate(${round(declination)})">` +
    `<path d="M0 ${p(-0.9)} L${p(0.17)} ${p(-0.08)} L0 ${p(-0.22)} L${p(-0.17)} ${p(-0.08)} Z" fill="${COBALT}"/>` +
    `<path d="M0 ${p(0.9)} L${p(0.17)} ${p(0.08)} L0 ${p(0.22)} L${p(-0.17)} ${p(0.08)} Z" fill="none" stroke="${COBALT}" stroke-width="${round(0.38 * unit)}"/>` +
    `<circle r="${round(radius * 0.065)}" fill="${COBALT}"/>` +
    '</g>' +
    text(cx, cy - radius - 2.4 * unit, 4.9 * unit, 'N', {
      fill: COBALT,
      anchor: 'middle',
      weight: 700,
      tracking: 0.4 * unit,
      attr: `paint-order="stroke" stroke="${KRAFT}" stroke-width="${round(3 * unit)}" stroke-linejoin="round"`,
    }) +
    text(cx, cy + radius + 5 * unit, 2.9 * unit, label, {
      fill: COBALT,
      anchor: 'middle',
      weight: 500,
      tracking: 0.35 * unit,
      opacity: 0.85,
      attr: `paint-order="stroke" stroke="${KRAFT}" stroke-width="${round(2.6 * unit)}" stroke-linejoin="round"`,
    }) +
    '</g>'
  );
}

export function renderContourStudy(board: Artboard): string {
  const w = Math.max(1, board.width);
  const h = Math.max(1, board.height);
  const minDim = Math.min(w, h);
  const longDim = Math.max(w, h);
  const unit = minDim / 300;
  const margin = minDim * 0.055;
  const landscape = w / h > 1.35;
  const innerW = w - margin * 2;

  // --- Field and contours -------------------------------------------------
  const field = createField(w, h);
  const aspect = w / h;
  const cols = clamp(Math.round(Math.sqrt(1000 * aspect)), 16, 64);
  const rows = clamp(Math.round(1000 / cols), 12, 50);
  const values: number[][] = [];
  for (let j = 0; j <= rows; j += 1) {
    const row: number[] = [];
    for (let i = 0; i <= cols; i += 1) {
      row.push(field.value((i / cols) * w, (j / rows) * h));
    }
    values.push(row);
  }
  const levels: Level[] = [];
  for (let index = 1; index <= 15; index += 1) {
    const value = index * MINOR_STEP;
    levels.push({
      value,
      major: index % INDEX_EVERY === 0,
      segments: marchingSquares(value, values, cols, rows, w, h),
    });
  }
  const cellW = w / cols;
  const cellH = h / rows;

  // --- Fixed furniture geometry -------------------------------------------
  const northR = minDim * 0.062;
  const northCx = w - margin - northR * 1.2;
  const northCy = margin + northR * 1.55;
  const declination = range(createRng('contour-study-03/north'), -7, 7);
  const northLabel = `${Math.abs(declination).toFixed(1)}° ${declination >= 0 ? 'E' : 'W'}`;

  const platePad = 7 * unit;
  const titleSize = Math.min(
    landscape ? minDim * 0.12 : minDim * 0.095,
    (innerW - (northR * 2.6 + minDim * 0.03) - platePad * 2) / TITLE_EMS,
  );
  const plateW = titleSize * TITLE_EMS + platePad * 2;
  const plateX = margin;
  const plateY = margin;
  const kickerSize = 4.5 * unit;
  const kickerY = plateY + platePad + 4.8 * unit;
  const titleBaseline = kickerY + 6.8 * unit + titleSize * 0.72;
  const plateRuleY = titleBaseline + titleSize * 0.38;
  const metaSize = 4.2 * unit;
  const metaY1 = plateRuleY + 5.4 * unit;
  const metaY2 = metaY1 + 4.7 * unit;
  const plateH = metaY2 + platePad + 0.5 * unit - plateY;

  const barLength = minDim * 0.21;
  const barX = w - margin - barLength;
  const barH = 3 * unit;
  const barY = h - margin - 17 * unit;
  const barLabels: { label: string; x: number; anchor: 'start' | 'middle' | 'end' }[] = [
    { label: '0', x: barX, anchor: 'middle' },
    { label: '50', x: barX + barLength * 0.25, anchor: 'middle' },
    { label: '100', x: barX + barLength * 0.5, anchor: 'middle' },
    { label: '200 m', x: barX + barLength, anchor: 'end' },
  ];

  const regR = minDim * 0.028;
  const regCx = margin + regR * 1.15;
  const regCy = h - margin - regR * 1.15;

  const legendRows: { kind: 'index' | 'minor' | 'section'; label: string }[] = [
    { kind: 'index', label: 'INDEX CONTOUR · 120 M' },
    { kind: 'minor', label: 'INTERMEDIATE · 30 M' },
    { kind: 'section', label: 'SECTION LINE A–A′' },
  ];
  const legendFs = 4.1 * unit;
  const legendTracking = 0.5 * unit;
  const legendSwatch = 17 * unit;
  const legendGap = 5 * unit;
  const legendX = margin;
  const legendTop = h - margin - 48 * unit;
  const legendStep = 8.2 * unit;
  const legendTextWidth = Math.max(...legendRows.map((row) => monoWidth(row.label, legendFs, legendTracking)));

  const sectionA: Point = landscape ? { x: w * 0.43, y: h * 0.72 } : { x: w * 0.11, y: h * 0.7 };
  const sectionB: Point = landscape ? { x: w * 0.81, y: h * 0.2 } : { x: w * 0.85, y: h * 0.215 };

  // Knockout plates keep the furniture crisp without framing every element.
  const legendPlate: Rect = {
    x: legendX - 4 * unit,
    y: legendTop - 6 * unit,
    w: legendSwatch + legendGap + legendTextWidth + 8 * unit,
    h: (legendRows.length - 1) * legendStep + 11 * unit,
  };
  const scalePlate: Rect = {
    x: barX - 5 * unit,
    y: barY - 9.5 * unit,
    w: barLength + 10 * unit,
    h: h - margin + 2 * unit - (barY - 9.5 * unit),
  };
  const profileGapLeft = legendPlate.x + legendPlate.w + 8 * unit;
  const profileGapRight = scalePlate.x - 8 * unit;
  const profileW = Math.max(40 * unit, Math.min(profileGapRight - profileGapLeft, 0.34 * w));
  const profileX = profileGapLeft + (profileGapRight - profileGapLeft - profileW) / 2;
  const profilePlate: Rect = { x: profileX, y: legendPlate.y, w: profileW, h: legendPlate.h };

  // Footprints that should stay clear of contour labels and spot heights.
  const obstructions: Rect[] = [
    expand({ x: plateX, y: plateY, w: plateW, h: plateH }, 2 * unit),
    expand({ x: northCx - northR * 1.3, y: northCy - northR - 8 * unit, w: northR * 2.6, h: northR * 2 + 15 * unit }, 2 * unit),
    expand(legendPlate, 2 * unit),
    expand(profilePlate, 2 * unit),
    expand(scalePlate, 2 * unit),
    expand({ x: regCx - regR * 1.6, y: regCy - regR * 1.6, w: regR * 3.2, h: regR * 3.2 }, 2 * unit),
  ];

  // --- Spot heights -------------------------------------------------------
  const peakCandidates: { x: number; y: number; value: number }[] = [];
  for (let j = 1; j < rows; j += 1) {
    for (let i = 1; i < cols; i += 1) {
      const value = values[j]?.[i];
      if (value === undefined) continue;
      let isPeak = true;
      for (let dj = -1; dj <= 1 && isPeak; dj += 1) {
        for (let di = -1; di <= 1; di += 1) {
          if (di === 0 && dj === 0) continue;
          const neighbor = values[j + dj]?.[i + di];
          if (neighbor !== undefined && neighbor > value) {
            isPeak = false;
            break;
          }
        }
      }
      if (isPeak && value > 0.5) {
        peakCandidates.push({ x: (i / cols) * w, y: (j / rows) * h, value });
      }
    }
  }
  peakCandidates.sort((first, second) => second.value - first.value);
  const peaks: { x: number; y: number; value: number }[] = [];
  for (const candidate of peakCandidates) {
    if (peaks.length >= 3) break;
    if (obstructions.some((rect) => pointInRect(candidate, expand(rect, 12 * unit)))) continue;
    if (peaks.some((peak) => Math.hypot(peak.x - candidate.x, peak.y - candidate.y) < minDim * 0.18)) continue;
    peaks.push(candidate);
  }

  let spotsMarkup = '';
  const spotSize = 4.2 * unit;
  const spotTracking = 0.4 * unit;
  for (const peak of peaks) {
    const label = String(Math.round(BASE_ELEVATION + peak.value * ELEVATION_SPAN));
    const labelWidth = monoWidth(label, spotSize, spotTracking);
    const flip = peak.x + 4.4 * unit + labelWidth > w - margin - 2 * unit;
    const labelX = flip ? peak.x - 4.4 * unit : peak.x + 4.4 * unit;
    const labelY = peak.y - 1.6 * unit;
    const marker = 3.1 * unit;
    spotsMarkup +=
      `<g data-part="spot-height">` +
      `<path d="M${round(peak.x)} ${round(peak.y - marker)} L${round(peak.x + marker * 0.86)} ${round(peak.y + marker * 0.55)} L${round(peak.x - marker * 0.86)} ${round(peak.y + marker * 0.55)} Z" fill="${VERMILION}"/>` +
      text(labelX, labelY, spotSize, label, {
        anchor: flip ? 'end' : 'start',
        weight: 600,
        tracking: spotTracking,
        fill: INK,
        attr: 'paint-order="stroke" stroke="' + KRAFT + '" stroke-width="' + round(2.8 * unit) + '" stroke-linejoin="round"',
      }) +
      '</g>';
    obstructions.push(
      expand(
        {
          x: flip ? labelX - labelWidth : peak.x - marker,
          y: peak.y - marker - 2.4 * unit,
          w: Math.abs(labelX - peak.x) + labelWidth + marker,
          h: marker * 2 + 7 * unit,
        },
        2 * unit,
      ),
    );
  }

  // --- Index contour labels ----------------------------------------------
  const anchorSets: [number, number][][] = [
    [
      [0.26, 0.36],
      [0.72, 0.66],
      [0.52, 0.16],
    ],
    [
      [0.66, 0.28],
      [0.24, 0.68],
      [0.8, 0.5],
    ],
    [
      [0.46, 0.44],
      [0.62, 0.8],
      [0.34, 0.24],
    ],
  ];
  const majorLevels = levels.filter((level) => level.major);
  const labelsPerMajor = h / w > 1.5 ? 3 : 2;
  const chosenLabels: Point[] = [];
  let labelsMarkup = '';
  const labelSize = 5 * unit;
  const labelTracking = 0.3 * unit;

  majorLevels.forEach((level, majorIndex) => {
    const anchors = anchorSets[majorIndex % anchorSets.length] ?? anchorSets[0] ?? [];
    const wanted = Math.min(labelsPerMajor, anchors.length);
    for (let anchorIndex = 0; anchorIndex < wanted; anchorIndex += 1) {
      const anchor = anchors[anchorIndex];
      if (!anchor) continue;
      const ax = anchor[0] * w;
      const ay = anchor[1] * h;
      let best: { midpoint: Point; angle: number; distance: number } | null = null;
      for (const segment of level.segments) {
        const length = Math.hypot(segment.x2 - segment.x1, segment.y2 - segment.y1);
        if (length < Math.min(cellW, cellH) * 0.45) continue;
        const midpoint = { x: (segment.x1 + segment.x2) / 2, y: (segment.y1 + segment.y2) / 2 };
        if (midpoint.x < w * 0.07 || midpoint.x > w * 0.93 || midpoint.y < h * 0.08 || midpoint.y > h * 0.92) continue;
        if (obstructions.some((rect) => pointInRect(midpoint, expand(rect, 5 * unit)))) continue;
        if (distanceToSegment(midpoint, sectionA, sectionB) < 8 * unit) continue;
        if (chosenLabels.some((label) => Math.hypot(label.x - midpoint.x, label.y - midpoint.y) < minDim * 0.13)) {
          continue;
        }
        const distance = Math.hypot(midpoint.x - ax, midpoint.y - ay);
        if (best === null || distance < best.distance) {
          let angle = (Math.atan2(segment.y2 - segment.y1, segment.x2 - segment.x1) * 180) / Math.PI;
          if (angle > 90) angle -= 180;
          if (angle < -90) angle += 180;
          best = { midpoint, angle, distance };
        }
      }
      if (!best) continue;
      chosenLabels.push(best.midpoint);
      labelsMarkup +=
        `<g data-part="index-label" transform="translate(${round(best.midpoint.x)} ${round(best.midpoint.y)}) rotate(${round(best.angle)})">` +
        text(0, 0, labelSize, String(elevationOf(level)), {
          anchor: 'middle',
          weight: 600,
          tracking: labelTracking,
          fill: INK,
          attr: `dy="0.35em" paint-order="stroke" stroke="${KRAFT}" stroke-width="${round(3.2 * unit)}" stroke-linejoin="round"`,
        }) +
        '</g>';
    }
  });

  // --- Compose ------------------------------------------------------------
  const glowId = nextUid('contour-glow');
  const defs = `<radialGradient id="${glowId}" gradientUnits="userSpaceOnUse" cx="${round(field.peak.x)}" cy="${round(field.peak.y)}" r="${round(Math.min(longDim * 0.62, minDim * 1.1))}">
    <stop offset="0" stop-color="${PAPER}" stop-opacity="0.34"/>
    <stop offset="0.52" stop-color="${PAPER}" stop-opacity="0.11"/>
    <stop offset="1" stop-color="${PAPER}" stop-opacity="0"/>
  </radialGradient>`;

  let body = `<rect x="0" y="0" width="${round(w)}" height="${round(h)}" fill="url(#${glowId})"/>`;

  let minorPath = '';
  let majorPath = '';
  for (const level of levels) {
    const path = segmentPath(level.segments);
    if (level.major) majorPath += path;
    else minorPath += path;
  }
  body += `<path data-part="contours-minor" d="${minorPath}" fill="none" stroke="${INK}" stroke-width="${round(0.5 * unit)}" stroke-linecap="round" stroke-linejoin="round" opacity="0.78"/>`;
  body += `<path data-part="contours-major" d="${majorPath}" fill="none" stroke="${INK}" stroke-width="${round(1.12 * unit)}" stroke-linecap="round" stroke-linejoin="round"/>`;

  // Section line.
  body += `<path data-part="section-line" d="M${round(sectionA.x)} ${round(sectionA.y)} L${round(sectionB.x)} ${round(sectionB.y)}" fill="none" stroke="${VERMILION}" stroke-width="${round(0.85 * unit)}" stroke-dasharray="${round(6 * unit)} ${round(3 * unit)} ${round(1.4 * unit)} ${round(3 * unit)}" stroke-linecap="round" opacity="0.9"/>`;
  const endR = 4.3 * unit;
  body +=
    `<g data-part="section-end">` +
    `<circle cx="${round(sectionA.x)}" cy="${round(sectionA.y)}" r="${round(endR)}" fill="${KRAFT}" stroke="${VERMILION}" stroke-width="${round(0.8 * unit)}"/>` +
    text(sectionA.x, sectionA.y, 4.2 * unit, 'A', {
      anchor: 'middle',
      weight: 700,
      fill: VERMILION,
      attr: 'dy="0.36em"',
    }) +
    '</g>';
  body +=
    `<g data-part="section-end">` +
    `<circle cx="${round(sectionB.x)}" cy="${round(sectionB.y)}" r="${round(endR)}" fill="${KRAFT}" stroke="${VERMILION}" stroke-width="${round(0.8 * unit)}"/>` +
    text(sectionB.x, sectionB.y, 4.2 * unit, 'A′', {
      anchor: 'middle',
      weight: 700,
      fill: VERMILION,
      attr: 'dy="0.36em"',
    }) +
    '</g>';

  body += spotsMarkup;
  body += labelsMarkup;

  // Title block.
  body += `<rect x="${round(plateX)}" y="${round(plateY)}" width="${round(plateW)}" height="${round(plateH)}" fill="${KRAFT}" stroke="${INK}" stroke-width="${round(0.6 * unit)}"/>`;
  body += `<rect x="${round(plateX + 2.6 * unit)}" y="${round(plateY + 2.6 * unit)}" width="${round(plateW - 5.2 * unit)}" height="${round(plateH - 5.2 * unit)}" fill="none" stroke="${INK}" stroke-width="${round(0.2 * unit)}" opacity="0.4"/>`;
  body += `<rect x="${round(plateX + platePad)}" y="${round(kickerY - 3.5 * unit)}" width="${round(3.2 * unit)}" height="${round(3.2 * unit)}" fill="${VERMILION}"/>`;
  body += text(plateX + platePad + 5.6 * unit, kickerY, kickerSize, 'TOPOGRAPHIC SURVEY', {
    tracking: 1.15 * unit,
    weight: 500,
    opacity: 0.85,
  });
  body += text(plateX + plateW - platePad, kickerY, kickerSize, 'SHEET 03', {
    tracking: 1.15 * unit,
    weight: 600,
    fill: COBALT,
    anchor: 'end',
  });
  body += text(plateX + platePad, titleBaseline, titleSize, 'CONTOUR STUDY 03', {
    family: DISPLAY_FONT,
    textLength: plateW - platePad * 2,
    lengthAdjust: 'spacingAndGlyphs',
  });
  body += `<path d="M${round(plateX + platePad)} ${round(plateRuleY)} H${round(plateX + plateW - platePad)}" fill="none" stroke="${INK}" stroke-width="${round(0.38 * unit)}" opacity="0.8"/>`;
  body += `<path d="M${round(plateX + platePad)} ${round(plateRuleY)} H${round(plateX + platePad + 16 * unit)}" fill="none" stroke="${VERMILION}" stroke-width="${round(1.0 * unit)}"/>`;
  body += text(plateX + platePad, metaY1, metaSize, 'CONTOUR INTERVAL 30 M · INDEX 120 M', {
    tracking: 0.55 * unit,
    weight: 500,
    opacity: 0.88,
  });
  body += text(plateX + platePad, metaY2, metaSize, 'TRANSVERSE MERCATOR · DATUM 1000 M', {
    tracking: 0.55 * unit,
    weight: 500,
    opacity: 0.88,
  });

  // North arrow.
  body += renderNorthArrow(northCx, northCy, northR, declination, unit, `DECL. ${northLabel}`);

  // Section profile: one sparkline along the vermilion A–A′ cut.
  const profileBottom = profilePlate.y + profilePlate.h - 4 * unit;
  const profileLeft = profilePlate.x + 4 * unit;
  const profileRight = profilePlate.x + profilePlate.w - 4 * unit;
  const profileTop = profilePlate.y + 8.6 * unit;
  const profileCount = 72;
  const profileValues: number[] = [];
  for (let index = 0; index <= profileCount; index += 1) {
    const t = index / profileCount;
    profileValues.push(field.value(sectionA.x + (sectionB.x - sectionA.x) * t, sectionA.y + (sectionB.y - sectionA.y) * t));
  }
  const profileMin = Math.min(...profileValues);
  const profileMax = Math.max(...profileValues);
  const profileSpan = profileMax - profileMin || 1;
  let profileLine = '';
  let profileFill = '';
  profileValues.forEach((value, index) => {
    const x = profileLeft + ((profileRight - profileLeft) * index) / profileCount;
    const y = profileBottom - ((value - profileMin) / profileSpan) * (profileBottom - profileTop);
    profileLine += `${index === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
    profileFill += `L${x.toFixed(1)} ${y.toFixed(1)}`;
  });
  profileFill = `M${round(profileLeft)} ${round(profileBottom)}${profileFill}L${round(profileRight)} ${round(profileBottom)}Z`;
  const profileFs = Math.max(0.95 * unit, Math.min(3.4 * unit, (profilePlate.w - 8 * unit - 6.3 * unit) / 11.4));
  body += `<rect x="${round(profilePlate.x)}" y="${round(profilePlate.y)}" width="${round(profilePlate.w)}" height="${round(profilePlate.h)}" fill="${KRAFT}" stroke="${INK}" stroke-width="${round(0.32 * unit)}" stroke-opacity="0.45"/>`;
  body += text(profileLeft, profilePlate.y + 5.2 * unit, profileFs, 'SECTION PROFILE A–A′', {
    tracking: 0.35 * unit,
    weight: 500,
    opacity: 0.85,
  });
  body += `<path d="${profileFill}" fill="${INK}" opacity="0.14"/>`;
  body += `<path d="${profileLine}" fill="none" stroke="${VERMILION}" stroke-width="${round(0.85 * unit)}" stroke-linejoin="round" stroke-linecap="round"/>`;
  body += `<path d="M${round(profileLeft)} ${round(profileBottom)} H${round(profileRight)}" fill="none" stroke="${INK}" stroke-width="${round(0.3 * unit)}" opacity="0.6"/>`;
  body += text(profileLeft, profilePlate.y + profilePlate.h - 1.4 * unit, 2.2 * unit, 'A', { weight: 600, opacity: 0.6 });
  body += text(profileRight, profilePlate.y + profilePlate.h - 1.4 * unit, 2.2 * unit, 'A′', { anchor: 'end', weight: 600, opacity: 0.6 });

  // Legend.
  body += `<rect x="${round(legendPlate.x)}" y="${round(legendPlate.y)}" width="${round(legendPlate.w)}" height="${round(legendPlate.h)}" fill="${KRAFT}" stroke="${INK}" stroke-width="${round(0.32 * unit)}" stroke-opacity="0.45"/>`;
  legendRows.forEach((row, index) => {
    const y = legendTop + index * legendStep;
    const swatchX = legendX;
    const swatchEnd = legendX + legendSwatch;
    if (row.kind === 'index') {
      body += `<path d="M${round(swatchX)} ${round(y)} H${round(swatchEnd)}" fill="none" stroke="${INK}" stroke-width="${round(1.12 * unit)}" stroke-linecap="round"/>`;
    } else if (row.kind === 'minor') {
      body += `<path d="M${round(swatchX)} ${round(y)} H${round(swatchEnd)}" fill="none" stroke="${INK}" stroke-width="${round(0.5 * unit)}" stroke-linecap="round" opacity="0.82"/>`;
    } else {
      body += `<path d="M${round(swatchX)} ${round(y)} H${round(swatchEnd)}" fill="none" stroke="${VERMILION}" stroke-width="${round(0.85 * unit)}" stroke-dasharray="${round(6 * unit)} ${round(3 * unit)} ${round(1.4 * unit)} ${round(3 * unit)}" stroke-linecap="round"/>`;
    }
    body += text(swatchEnd + legendGap, y, legendFs, row.label, {
      tracking: legendTracking,
      weight: 500,
      attr: 'dy="0.35em"',
    });
  });

  // Scale bar.
  body += `<rect x="${round(scalePlate.x)}" y="${round(scalePlate.y)}" width="${round(scalePlate.w)}" height="${round(scalePlate.h)}" fill="${KRAFT}" stroke="${INK}" stroke-width="${round(0.32 * unit)}" stroke-opacity="0.45"/>`;
  body += text(barX, barY - 4.6 * unit, 3.8 * unit, 'SCALE 1 : 5 000', {
    tracking: 0.6 * unit,
    weight: 500,
    opacity: 0.82,
  });
  for (let index = 0; index < 4; index += 1) {
    const segmentW = barLength / 4;
    body += `<rect x="${round(barX + segmentW * index)}" y="${round(barY)}" width="${round(segmentW)}" height="${round(barH)}" fill="${index % 2 === 0 ? INK : PAPER}" stroke="${INK}" stroke-width="${round(0.35 * unit)}"/>`;
  }
  for (const tick of barLabels) {
    body += text(tick.x, barY + barH + 5.2 * unit, 3.6 * unit, tick.label, {
      anchor: tick.anchor,
      weight: 500,
      opacity: 0.88,
    });
  }

  // Registration target and crop marks.
  body += registrationTarget(regCx, regCy, regR, COBALT, 'contour');
  body += cornerMarks(w, h, margin * 0.48, margin * 0.46, INK);

  return svgDocument(board, body, { defs, background: KRAFT });
}
