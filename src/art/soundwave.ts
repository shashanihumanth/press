import type { ArtHandle, Artboard } from './types';
import {
  BODY_FONT,
  COBALT,
  DISPLAY_FONT,
  INK,
  MONO_FONT,
  PAPER,
  VERMILION,
} from './svg';

/**
 * Night Signal — a jazz bill drawn in light.
 *
 * The static ink ground, frame, typography and paper ring field are painted
 * once into an offscreen canvas. Each animation frame only blits that cached
 * sheet and redraws the signal: a circular waveform and three Lissajous
 * figures whose phases drift slowly and deterministically with elapsed time.
 *
 * Everything is composed in the artboard's logical units (millimetres for ISO
 * sheets), so the bill recomposes for portrait, tall and landscape formats.
 */

const TAU = Math.PI * 2;
const REFERENCE_SHORT_SIDE = 297;
const MAX_DPR = 2;
const MIN_DEVICE_STROKE = 1;
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const RING_COUNT = 14;
const WAVEFORM_BARS = 72;
const TITLE_CAP_RATIO = 0.72;
const TITLE_LINE_ADVANCE = 0.82;
const TITLE_DESCENT_RATIO = 0.18;
const TITLE_BLOCK_RATIO = TITLE_CAP_RATIO + TITLE_LINE_ADVANCE + TITLE_DESCENT_RATIO;

const COPY = {
  headerLeft: 'PRESS EDITIONS · NIGHT SERIES',
  headerRight: 'BILL NO. 04',
  title: ['NIGHT', 'SIGNAL'] as const,
  stageLeft: 'LISSAJOUS FIGURE 3:2',
  stageRight: 'ACOUSTIC RINGS / 14',
  stamp: 'LIVE',
  heading: 'LIVE QUARTET',
  date: 'FRI 12.09',
  body: 'Four-part jazz, drawn in light.',
  metaLeft: 'DOORS 20:00 · ROOM 04',
  metaRight: 'TWO SETS',
} as const;

const FONT_SAMPLE = 'NIGHT SIGNAL LIVE QUARTET FRI 12.09';

type FontStyle = 'normal' | 'italic';

interface ViewTransform {
  /** Device pixels per logical artboard unit. */
  scale: number;
  offsetX: number;
  offsetY: number;
}

interface StampLayout {
  cx: number;
  cy: number;
  width: number;
  height: number;
  size: number;
  tracking: number;
  rotation: number;
  text: string;
}

interface HeaderLayout {
  size: number;
  tracking: number;
  baseline: number;
  ruleY: number;
  left: string;
  right: string;
}

interface TitleLayout {
  x: number;
  width: number;
  size: number;
  baselines: readonly number[];
  bottom: number;
  stamp: StampLayout | null;
}

interface StageHeaderLayout {
  ruleX: number;
  ruleRight: number;
  ruleY: number;
  baseline: number;
  size: number;
  tracking: number;
  left: string;
  right: string;
}

interface StageLayout {
  x: number;
  y: number;
  width: number;
  height: number;
  cx: number;
  cy: number;
  radius: number;
  waveformBase: number;
  waveformAmplitude: number;
  ax: number;
  ay: number;
}

interface InfoBlock {
  height: number;
  headingSize: number;
  headingBaseline: number;
  dateSize: number;
  dateBaseline: number;
  bodySize: number;
  bodyLines: readonly string[];
  bodyBaselines: readonly number[];
  metaSize: number;
  metaTracking: number;
  metaBaseline: number;
}

interface InfoLayout extends InfoBlock {
  x: number;
  top: number;
  width: number;
}

interface SheetLayout {
  width: number;
  height: number;
  short: number;
  /** Device pixels per logical unit, used to keep hairlines visible. */
  deviceScale: number;
  margin: number;
  frameInner: number;
  content: { x: number; y: number; width: number; height: number };
  header: HeaderLayout;
  title: TitleLayout;
  stageHeader: StageHeaderLayout;
  stage: StageLayout;
  info: InfoLayout;
}

interface CurveSpec {
  a: number;
  b: number;
  ax: number;
  ay: number;
  phase: number;
  phaseY: number;
  color: string;
  width: number;
  alpha: number;
  haloAlpha: number;
}

function rgba(hex: string, alpha: number): string {
  const value = hex.replace('#', '');
  const red = Number.parseInt(value.slice(0, 2), 16);
  const green = Number.parseInt(value.slice(2, 4), 16);
  const blue = Number.parseInt(value.slice(4, 6), 16);
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

function lw(layout: SheetLayout, logicalWidth: number): number {
  return Math.max(logicalWidth, MIN_DEVICE_STROKE / layout.deviceScale);
}

function setFont(
  ctx: CanvasRenderingContext2D,
  family: string,
  weight: number,
  style: FontStyle,
  size: number,
): void {
  ctx.font = `${style} ${weight} ${size}px ${family}`;
}

/** Width of character-spaced text, measured with the context's current font. */
function measureTracked(ctx: CanvasRenderingContext2D, text: string, spacing: number): number {
  let width = 0;
  let count = 0;
  for (const character of text) {
    width += ctx.measureText(character).width + spacing;
    count += 1;
  }
  return count > 0 ? width - spacing : 0;
}

/**
 * Draws text one glyph at a time so tracking stays consistent across browsers.
 * The current font and fill style are used; returns the drawn width.
 */
function drawTracked(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  spacing: number,
  align: 'left' | 'right' | 'center',
): number {
  const width = measureTracked(ctx, text, spacing);
  let cursor = x;
  if (align === 'right') cursor -= width;
  else if (align === 'center') cursor -= width / 2;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  for (const character of text) {
    ctx.fillText(character, cursor, y);
    cursor += ctx.measureText(character).width + spacing;
  }
  return width;
}

function textWidthAt(
  ctx: CanvasRenderingContext2D,
  text: string,
  family: string,
  weight: number,
  style: FontStyle,
  size: number,
  trackingEm: number,
): number {
  setFont(ctx, family, weight, style, size);
  return trackingEm > 0 ? measureTracked(ctx, text, size * trackingEm) : ctx.measureText(text).width;
}

/**
 * Largest font size (capped) at which `text` fits `targetWidth`. Glyph advances
 * are hinting-dependent, so the estimate is verified and corrected at the
 * final size instead of trusting a linear scale from a 100px sample.
 */
function fitSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  family: string,
  weight: number,
  style: FontStyle,
  trackingEm: number,
  targetWidth: number,
  maxSize: number,
): number {
  if (!(targetWidth > 0)) return Math.max(1, maxSize);
  let size = Math.max(1, maxSize);
  const widthAt100 = textWidthAt(ctx, text, family, weight, style, 100, trackingEm);
  if (widthAt100 > 0) size = Math.max(1, Math.min(maxSize, (targetWidth / widthAt100) * 100));
  for (let pass = 0; pass < 4; pass += 1) {
    const width = textWidthAt(ctx, text, family, weight, style, size, trackingEm);
    if (width <= targetWidth) break;
    size = Math.max(1, size * (targetWidth / width) * 0.997);
  }
  return size;
}

/**
 * Fits two same-face labels plus a gap into `targetWidth`, returning the size
 * that keeps both labels on one line with the gap preserved.
 */
function fitPairSize(
  ctx: CanvasRenderingContext2D,
  left: string,
  right: string,
  family: string,
  weight: number,
  style: FontStyle,
  trackingEm: number,
  gap: number,
  targetWidth: number,
  maxSize: number,
): number {
  if (!(targetWidth > 0)) return Math.max(1, maxSize);
  let size = Math.max(1, maxSize);
  for (let pass = 0; pass < 6; pass += 1) {
    const leftWidth = textWidthAt(ctx, left, family, weight, style, size, trackingEm);
    const rightWidth = textWidthAt(ctx, right, family, weight, style, size, trackingEm);
    const total = leftWidth + rightWidth + gap;
    if (total <= targetWidth) break;
    size = Math.max(
      1,
      size * (Math.max(targetWidth - gap, 1) / Math.max(leftWidth + rightWidth, 0.001)) * 0.997,
    );
  }
  return size;
}

/** Greedy word wrap with the context's current font. */
function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current === '' ? word : `${current} ${word}`;
    if (current !== '' && ctx.measureText(candidate).width > maxWidth) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current !== '') lines.push(current);
  return lines.length > 0 ? lines : [''];
}

function computeInfoBlock(
  ctx: CanvasRenderingContext2D,
  width: number,
  short: number,
): InfoBlock {
  const headingNominal = short * 0.088;
  const dateNominal = short * 0.067;
  const rowGap = short * 0.035;
  const rowAvailable = Math.max(width - rowGap, 1);
  let rowScale = 1;
  for (let pass = 0; pass < 5; pass += 1) {
    const headingWidth = textWidthAt(
      ctx,
      COPY.heading,
      DISPLAY_FONT,
      400,
      'normal',
      headingNominal * rowScale,
      0,
    );
    const dateWidth = textWidthAt(
      ctx,
      COPY.date,
      DISPLAY_FONT,
      400,
      'italic',
      dateNominal * rowScale,
      0,
    );
    if (headingWidth + dateWidth <= rowAvailable) break;
    rowScale *= (rowAvailable / Math.max(headingWidth + dateWidth, 0.001)) * 0.997;
  }
  const headingSize = Math.max(1, headingNominal * rowScale);
  const dateSize = Math.max(1, dateNominal * rowScale);

  const bodySize = Math.max(1, short * 0.036);
  setFont(ctx, BODY_FONT, 400, 'normal', bodySize);
  const bodyLines = wrapText(ctx, COPY.body, Math.max(width, 1));

  const metaNominal = Math.max(1, short * 0.0295);
  const metaTrackingEm = 0.12;
  const metaGap = short * 0.04;
  const metaSize = fitPairSize(
    ctx,
    COPY.metaLeft,
    COPY.metaRight,
    MONO_FONT,
    500,
    'normal',
    metaTrackingEm,
    metaGap,
    width,
    metaNominal,
  );
  const metaTracking = metaSize * metaTrackingEm;

  const headingBaseline = short * 0.028 + headingSize * TITLE_CAP_RATIO;
  const bodyBaseline = headingBaseline + short * 0.042;
  const bodyLineStep = bodySize * 1.35;
  const bodyBaselines = bodyLines.map((_, index) => bodyBaseline + index * bodyLineStep);
  const lastBodyBaseline = bodyBaselines[bodyBaselines.length - 1] ?? bodyBaseline;
  const metaBaseline = lastBodyBaseline + short * 0.04;
  const height = metaBaseline + short * 0.016;

  return {
    height,
    headingSize,
    headingBaseline,
    dateSize,
    dateBaseline: headingBaseline,
    bodySize,
    bodyLines,
    bodyBaselines,
    metaSize,
    metaTracking,
    metaBaseline,
  };
}

function computeStamp(
  ctx: CanvasRenderingContext2D,
  titleX: number,
  titleWidth: number,
  titleTop: number,
  titleSize: number,
  firstBaseline: number,
  nightWidth: number,
  short: number,
): StampLayout | null {
  const size = Math.max(1, short * 0.03);
  const trackingEm = 0.16;
  setFont(ctx, MONO_FONT, 600, 'normal', size);
  const textWidth = measureTracked(ctx, COPY.stamp, size * trackingEm);
  const padX = size * 0.55;
  const width = textWidth + padX * 2;
  const height = size * 1.9;
  const rotation = -0.09;
  const cos = Math.cos(rotation);
  const sin = Math.abs(Math.sin(rotation));
  const boundsWidth = width * cos + height * sin;
  const boundsHeight = height * cos + width * sin;
  const gap = short * 0.012;
  const nightRight = titleX + nightWidth;
  const leftover = titleX + titleWidth - nightRight;
  if (leftover < boundsWidth + gap) return null;

  const cx = nightRight + leftover / 2;
  const cy = firstBaseline - titleSize * 0.4;
  if (cx - boundsWidth / 2 < nightRight + gap / 2) return null;
  if (cx + boundsWidth / 2 > titleX + titleWidth) return null;
  if (cy - boundsHeight / 2 < titleTop + short * 0.004) return null;
  if (cy + boundsHeight / 2 > firstBaseline + titleSize * 0.1) return null;

  return {
    cx,
    cy,
    width,
    height,
    size,
    tracking: size * trackingEm,
    rotation,
    text: COPY.stamp,
  };
}

function makeStage(x: number, y: number, width: number, height: number): StageLayout {
  const size = Math.min(width, height);
  const radius = size * 0.46;
  return {
    x,
    y,
    width,
    height,
    cx: x + width / 2,
    cy: y + height / 2,
    radius,
    waveformBase: radius * 0.82,
    waveformAmplitude: radius * 0.14,
    ax: Math.min(width * 0.4, radius * 1.35),
    ay: radius * 0.88,
  };
}

function computeLayout(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  deviceScale: number,
): SheetLayout {
  const short = Math.min(width, height);
  const margin = short * 0.0425;
  const frameInner = margin + short * 0.0135;
  const padding = frameInner + short * 0.0245;
  const content = {
    x: padding,
    y: padding,
    width: Math.max(1, width - padding * 2),
    height: Math.max(1, height - padding * 2),
  };

  // ——— Running header ———
  const headerNominal = short * 0.0305;
  const headerTrackingEm = 0.14;
  const headerGap = short * 0.04;
  const headerSize = fitPairSize(
    ctx,
    COPY.headerLeft,
    COPY.headerRight,
    MONO_FONT,
    500,
    'normal',
    headerTrackingEm,
    headerGap,
    content.width,
    headerNominal,
  );
  const headerTracking = headerSize * headerTrackingEm;
  const headerBaseline = content.y + headerSize * 0.8;
  const headerRuleY = headerBaseline + headerSize * 0.85;
  const header: HeaderLayout = {
    size: headerSize,
    tracking: headerTracking,
    baseline: headerBaseline,
    ruleY: headerRuleY,
    left: COPY.headerLeft,
    right: COPY.headerRight,
  };

  const stageLabelNominal = Math.max(1, short * 0.02);
  const stageLabelTrackingEm = 0.12;
  const stageLabelGap = short * 0.04;
  const stageHeaderBlock = short * 0.021 + stageLabelNominal * 2.15;
  const minStage = short * 0.32;
  // Tall sheets have spare height, so they can spend a little more of it on
  // the bill's headline while keeping the signal field intact.
  const titleMax = short * (height > width * 1.5 ? 0.3 : 0.25);
  const infoGap = short * 0.025;

  const split = width >= height;

  let infoBlock: InfoBlock;
  let infoX: number;
  let infoTop: number;
  let infoWidth: number;
  let titleX: number;
  let titleWidth: number;
  let titleTop: number;
  let titleSize: number;
  let titleBaselines: number[];
  let titleBottom: number;
  let stageRuleY: number;
  let stageLabelBaseline: number;
  let stageTop: number;
  let stageBottom: number;
  let stageX: number;
  let stageWidth: number;

  if (!split) {
    // ——— Portrait: stacked title above a full-width signal field ———
    infoBlock = computeInfoBlock(ctx, content.width, short);
    infoX = content.x;
    infoWidth = content.width;
    infoTop = content.y + content.height - infoBlock.height;
    stageBottom = infoTop - infoGap;
    titleX = content.x;
    titleWidth = content.width;
    titleTop = headerRuleY + short * 0.03;
    const titleFit = Math.min(
      fitSize(ctx, COPY.title[0], DISPLAY_FONT, 400, 'normal', 0, content.width, titleMax),
      fitSize(ctx, COPY.title[1], DISPLAY_FONT, 400, 'normal', 0, content.width, titleMax),
    );
    const heightCap =
      (stageBottom - titleTop - stageHeaderBlock - minStage) / TITLE_BLOCK_RATIO;
    titleSize = Math.max(1, Math.min(titleFit, heightCap));
    titleBaselines = [
      titleTop + titleSize * TITLE_CAP_RATIO,
      titleTop + titleSize * (TITLE_CAP_RATIO + TITLE_LINE_ADVANCE),
    ];
    titleBottom = titleBaselines[1] + titleSize * TITLE_DESCENT_RATIO;
    stageRuleY = titleBottom + short * 0.021;
    stageLabelBaseline = stageRuleY + stageLabelNominal * 1.15;
    stageTop = stageLabelBaseline + stageLabelNominal;
    stageX = content.x;
    stageWidth = content.width;
  } else {
    // ——— Landscape: title and bill at left, signal field at right ———
    const columnGap = short * 0.035;
    const leftWidth = Math.min(content.width * 0.46, content.height * 1.05);
    stageX = content.x + leftWidth + columnGap;
    stageWidth = Math.max(1, content.width - leftWidth - columnGap);
    infoWidth = leftWidth;
    infoX = content.x;
    infoBlock = computeInfoBlock(ctx, leftWidth, short);
    infoTop = content.y + content.height - infoBlock.height;
    titleX = content.x;
    titleWidth = leftWidth;
    titleTop = headerRuleY + short * 0.03;
    const titleFit = Math.min(
      fitSize(ctx, COPY.title[0], DISPLAY_FONT, 400, 'normal', 0, leftWidth, titleMax),
      fitSize(ctx, COPY.title[1], DISPLAY_FONT, 400, 'normal', 0, leftWidth, titleMax),
    );
    const heightCap = (infoTop - short * 0.045 - titleTop) / TITLE_BLOCK_RATIO;
    titleSize = Math.max(1, Math.min(titleFit, heightCap));
    titleBaselines = [
      titleTop + titleSize * TITLE_CAP_RATIO,
      titleTop + titleSize * (TITLE_CAP_RATIO + TITLE_LINE_ADVANCE),
    ];
    titleBottom = titleBaselines[1] + titleSize * TITLE_DESCENT_RATIO;
    stageRuleY = titleTop;
    stageLabelBaseline = stageRuleY + stageLabelNominal * 1.15;
    stageTop = stageLabelBaseline + stageLabelNominal;
    stageBottom = content.y + content.height;
  }

  const stage = makeStage(
    stageX,
    stageTop,
    stageWidth,
    Math.max(1, stageBottom - stageTop),
  );

  // ——— Fit the two stage annotations inside the stage width ———
  const stageLabelSize = fitPairSize(
    ctx,
    COPY.stageLeft,
    COPY.stageRight,
    MONO_FONT,
    500,
    'normal',
    stageLabelTrackingEm,
    stageLabelGap,
    stageWidth,
    stageLabelNominal,
  );
  const stageHeader: StageHeaderLayout = {
    ruleX: stageX,
    ruleRight: stageX + stageWidth,
    ruleY: stageRuleY,
    baseline: stageLabelBaseline,
    size: stageLabelSize,
    tracking: stageLabelSize * stageLabelTrackingEm,
    left: COPY.stageLeft,
    right: COPY.stageRight,
  };

  setFont(ctx, DISPLAY_FONT, 400, 'normal', titleSize);
  const nightWidth = ctx.measureText(COPY.title[0]).width;
  const stamp = computeStamp(
    ctx,
    titleX,
    titleWidth,
    titleTop,
    titleSize,
    titleBaselines[0],
    nightWidth,
    short,
  );

  const title: TitleLayout = {
    x: titleX,
    width: titleWidth,
    size: titleSize,
    baselines: titleBaselines,
    bottom: titleBottom,
    stamp,
  };

  return {
    width,
    height,
    short,
    deviceScale,
    margin,
    frameInner,
    content,
    header,
    title,
    stageHeader,
    stage,
    info: {
      ...infoBlock,
      x: infoX,
      top: infoTop,
      width: infoWidth,
    },
  };
}

// ————————————————————————————————————————————————————————————————
// Static sheet (cached on the offscreen canvas)
// ————————————————————————————————————————————————————————————————

function paintRegistrationMark(
  ctx: CanvasRenderingContext2D,
  layout: SheetLayout,
  cx: number,
  cy: number,
  radius: number,
  alpha: number,
): void {
  ctx.save();
  ctx.strokeStyle = rgba(PAPER, alpha);
  ctx.lineWidth = lw(layout, layout.short * 0.0014);
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, TAU);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.36, 0, TAU);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - radius * 1.7, cy);
  ctx.lineTo(cx + radius * 1.7, cy);
  ctx.moveTo(cx, cy - radius * 1.7);
  ctx.lineTo(cx, cy + radius * 1.7);
  ctx.stroke();
  ctx.fillStyle = rgba(VERMILION, 0.95);
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.24, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function paintFrame(ctx: CanvasRenderingContext2D, layout: SheetLayout): void {
  const { width, height, short, margin, frameInner } = layout;
  ctx.save();
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';

  ctx.strokeStyle = rgba(PAPER, 0.5);
  ctx.lineWidth = lw(layout, short * 0.0022);
  ctx.strokeRect(margin, margin, width - margin * 2, height - margin * 2);

  ctx.strokeStyle = rgba(PAPER, 0.26);
  ctx.lineWidth = lw(layout, short * 0.0011);
  ctx.strokeRect(
    frameInner,
    frameInner,
    width - frameInner * 2,
    height - frameInner * 2,
  );

  // Corner crop marks, set just outside the frame.
  const gap = short * 0.0105;
  const length = short * 0.02;
  ctx.strokeStyle = rgba(PAPER, 0.42);
  ctx.lineWidth = lw(layout, short * 0.0014);
  ctx.beginPath();
  for (const [cx, cy, sx, sy] of [
    [margin, margin, 1, 1],
    [width - margin, margin, -1, 1],
    [margin, height - margin, 1, -1],
    [width - margin, height - margin, -1, -1],
  ] as const) {
    ctx.moveTo(cx - sx * (gap + length), cy);
    ctx.lineTo(cx - sx * gap, cy);
    ctx.moveTo(cx, cy - sy * (gap + length));
    ctx.lineTo(cx, cy - sy * gap);
  }
  ctx.stroke();

  // Registration targets at the middle of each edge.
  const radius = short * 0.008;
  paintRegistrationMark(ctx, layout, width / 2, margin, radius, 0.55);
  paintRegistrationMark(ctx, layout, width / 2, height - margin, radius, 0.55);
  paintRegistrationMark(ctx, layout, margin, height / 2, radius, 0.55);
  paintRegistrationMark(ctx, layout, width - margin, height / 2, radius, 0.55);
  ctx.restore();
}

function paintHeader(ctx: CanvasRenderingContext2D, layout: SheetLayout): void {
  const { content, header, short } = layout;
  ctx.save();
  setFont(ctx, MONO_FONT, 500, 'normal', header.size);
  ctx.fillStyle = rgba(PAPER, 0.92);
  drawTracked(ctx, header.left, content.x, header.baseline, header.tracking, 'left');
  drawTracked(
    ctx,
    header.right,
    content.x + content.width,
    header.baseline,
    header.tracking,
    'right',
  );

  ctx.lineCap = 'butt';
  ctx.strokeStyle = rgba(PAPER, 0.3);
  ctx.lineWidth = lw(layout, short * 0.0012);
  ctx.beginPath();
  ctx.moveTo(content.x, header.ruleY);
  ctx.lineTo(content.x + content.width, header.ruleY);
  ctx.stroke();

  ctx.strokeStyle = rgba(VERMILION, 0.95);
  ctx.lineWidth = lw(layout, short * 0.0032);
  ctx.beginPath();
  ctx.moveTo(content.x, header.ruleY);
  ctx.lineTo(content.x + short * 0.055, header.ruleY);
  ctx.stroke();
  ctx.restore();
}

function paintStamp(
  ctx: CanvasRenderingContext2D,
  layout: SheetLayout,
  stamp: StampLayout,
): void {
  ctx.save();
  ctx.translate(stamp.cx, stamp.cy);
  ctx.rotate(stamp.rotation);
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';
  ctx.strokeStyle = rgba(VERMILION, 0.95);
  ctx.lineWidth = lw(layout, layout.short * 0.0028);
  ctx.strokeRect(-stamp.width / 2, -stamp.height / 2, stamp.width, stamp.height);
  setFont(ctx, MONO_FONT, 600, 'normal', stamp.size);
  ctx.fillStyle = rgba(VERMILION, 0.95);
  drawTracked(ctx, stamp.text, 0, stamp.size * 0.36, stamp.tracking, 'center');
  ctx.restore();
}

function paintTitle(ctx: CanvasRenderingContext2D, layout: SheetLayout): void {
  const { title } = layout;
  ctx.save();
  setFont(ctx, DISPLAY_FONT, 400, 'normal', title.size);
  ctx.fillStyle = PAPER;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(COPY.title[0], title.x, title.baselines[0] ?? 0);
  ctx.fillText(COPY.title[1], title.x, title.baselines[1] ?? 0);
  if (title.stamp) paintStamp(ctx, layout, title.stamp);
  ctx.restore();
}

function paintStageHeader(ctx: CanvasRenderingContext2D, layout: SheetLayout): void {
  const { stageHeader, short } = layout;
  ctx.save();
  ctx.lineCap = 'butt';
  ctx.strokeStyle = rgba(PAPER, 0.28);
  ctx.lineWidth = lw(layout, short * 0.0011);
  ctx.beginPath();
  ctx.moveTo(stageHeader.ruleX, stageHeader.ruleY);
  ctx.lineTo(stageHeader.ruleRight, stageHeader.ruleY);
  ctx.stroke();

  setFont(ctx, MONO_FONT, 500, 'normal', stageHeader.size);
  ctx.fillStyle = rgba(PAPER, 0.64);
  drawTracked(
    ctx,
    stageHeader.left,
    stageHeader.ruleX,
    stageHeader.baseline,
    stageHeader.tracking,
    'left',
  );
  drawTracked(
    ctx,
    stageHeader.right,
    stageHeader.ruleRight,
    stageHeader.baseline,
    stageHeader.tracking,
    'right',
  );
  ctx.restore();
}

function paintStageBase(ctx: CanvasRenderingContext2D, layout: SheetLayout): void {
  const { stage, short } = layout;
  const { cx, cy, radius, waveformBase } = stage;
  ctx.save();
  ctx.beginPath();
  ctx.rect(stage.x, stage.y, stage.width, stage.height);
  ctx.clip();

  // Fine crosshair through the signal field.
  ctx.strokeStyle = rgba(PAPER, 0.1);
  ctx.lineWidth = lw(layout, short * 0.001);
  ctx.beginPath();
  ctx.moveTo(stage.x, cy);
  ctx.lineTo(stage.x + stage.width, cy);
  ctx.moveTo(cx, stage.y);
  ctx.lineTo(cx, stage.y + stage.height);
  ctx.stroke();

  // Concentric acoustic rings; every fifth ring is an index ring.
  for (let index = 0; index < RING_COUNT; index += 1) {
    const fraction = (index + 1) / RING_COUNT;
    const ringRadius = radius * (0.1 + 0.7 * Math.pow(fraction, 0.9));
    const isIndex = (index + 1) % 5 === 0;
    ctx.strokeStyle = rgba(PAPER, isIndex ? 0.46 : 0.14 + 0.16 * fraction);
    ctx.lineWidth = lw(layout, short * (isIndex ? 0.0016 : 0.0009));
    ctx.beginPath();
    ctx.arc(cx, cy, ringRadius, 0, TAU);
    ctx.stroke();
  }

  // The baseline the animated waveform bars sit on.
  ctx.strokeStyle = rgba(PAPER, 0.2);
  ctx.lineWidth = lw(layout, short * 0.001);
  ctx.beginPath();
  ctx.arc(cx, cy, waveformBase, 0, TAU);
  ctx.stroke();

  // Outer dial ring with short ticks pointing inwards.
  ctx.strokeStyle = rgba(PAPER, 0.55);
  ctx.lineWidth = lw(layout, short * 0.0018);
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, TAU);
  ctx.stroke();

  ctx.strokeStyle = rgba(PAPER, 0.34);
  ctx.lineWidth = lw(layout, short * 0.001);
  ctx.beginPath();
  const tickCount = 36;
  for (let index = 0; index < tickCount; index += 1) {
    const angle = (index / tickCount) * TAU;
    const isMajor = index % 9 === 0;
    const inner = radius * (isMajor ? 0.9 : 0.94);
    ctx.moveTo(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius);
    ctx.lineTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
  }
  ctx.stroke();

  // Centre register, in paper with a vermilion pin.
  ctx.strokeStyle = rgba(PAPER, 0.62);
  ctx.lineWidth = lw(layout, short * 0.0014);
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.055, 0, TAU);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.022, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = rgba(VERMILION, 0.95);
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.012, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function paintInfo(ctx: CanvasRenderingContext2D, layout: SheetLayout): void {
  const { info, short } = layout;
  const top = info.top;
  ctx.save();

  // Rule with a vermilion overprint bar.
  ctx.lineCap = 'butt';
  ctx.strokeStyle = rgba(PAPER, 0.34);
  ctx.lineWidth = lw(layout, short * 0.0012);
  ctx.beginPath();
  ctx.moveTo(info.x, top);
  ctx.lineTo(info.x + info.width, top);
  ctx.stroke();
  ctx.strokeStyle = rgba(VERMILION, 0.95);
  ctx.lineWidth = lw(layout, short * 0.003);
  ctx.beginPath();
  ctx.moveTo(info.x, top);
  ctx.lineTo(info.x + short * 0.045, top);
  ctx.stroke();

  // Live bill: serif heading and italic date share a baseline.
  setFont(ctx, DISPLAY_FONT, 400, 'normal', info.headingSize);
  ctx.fillStyle = PAPER;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(COPY.heading, info.x, top + info.headingBaseline);
  setFont(ctx, DISPLAY_FONT, 400, 'italic', info.dateSize);
  ctx.fillStyle = rgba(PAPER, 0.94);
  ctx.textAlign = 'right';
  ctx.fillText(COPY.date, info.x + info.width, top + info.dateBaseline);

  // One supporting sentence in the body face.
  setFont(ctx, BODY_FONT, 400, 'normal', info.bodySize);
  ctx.fillStyle = rgba(PAPER, 0.84);
  ctx.textAlign = 'left';
  info.bodyLines.forEach((line, index) => {
    ctx.fillText(line, info.x, top + (info.bodyBaselines[index] ?? 0));
  });

  // Footer credits in mono.
  setFont(ctx, MONO_FONT, 500, 'normal', info.metaSize);
  ctx.fillStyle = rgba(PAPER, 0.8);
  drawTracked(
    ctx,
    COPY.metaLeft,
    info.x,
    top + info.metaBaseline,
    info.metaTracking,
    'left',
  );
  drawTracked(
    ctx,
    COPY.metaRight,
    info.x + info.width,
    top + info.metaBaseline,
    info.metaTracking,
    'right',
  );
  ctx.restore();
}

function paintSheet(ctx: CanvasRenderingContext2D, layout: SheetLayout): void {
  ctx.save();
  paintFrame(ctx, layout);
  paintHeader(ctx, layout);
  paintTitle(ctx, layout);
  paintStageHeader(ctx, layout);
  paintStageBase(ctx, layout);
  paintInfo(ctx, layout);
  ctx.restore();
}

// ————————————————————————————————————————————————————————————————
// Animated signal (drawn over the cached sheet every frame)
// ————————————————————————————————————————————————————————————————

function strokeLissajous(
  ctx: CanvasRenderingContext2D,
  layout: SheetLayout,
  spec: CurveSpec,
): void {
  const { cx, cy } = layout.stage;
  const steps = 840;
  ctx.beginPath();
  for (let index = 0; index <= steps; index += 1) {
    const t = (index / steps) * TAU;
    const x = cx + spec.ax * Math.sin(spec.a * t + spec.phase);
    const y = cy + spec.ay * Math.sin(spec.b * t + spec.phaseY);
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();

  if (spec.haloAlpha > 0) {
    ctx.strokeStyle = rgba(spec.color, spec.haloAlpha);
    ctx.lineWidth = lw(layout, spec.width * 2.6);
    ctx.stroke();
  }
  ctx.strokeStyle = rgba(spec.color, spec.alpha);
  ctx.lineWidth = lw(layout, spec.width);
  ctx.stroke();
}

function renderSignal(
  ctx: CanvasRenderingContext2D,
  layout: SheetLayout,
  time: number,
): void {
  const { stage, short } = layout;
  const { cx, cy, waveformBase, waveformAmplitude } = stage;

  ctx.save();
  ctx.beginPath();
  ctx.rect(stage.x, stage.y, stage.width, stage.height);
  ctx.clip();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Cobalt carrier ring.
  ctx.strokeStyle = rgba(COBALT, 0.6);
  ctx.lineWidth = lw(layout, short * 0.0012);
  ctx.beginPath();
  ctx.arc(cx, cy, waveformBase, 0, TAU);
  ctx.stroke();

  // Circular acoustic waveform: slow, deterministic amplitude drift.
  ctx.strokeStyle = rgba(VERMILION, 0.86);
  ctx.lineWidth = lw(layout, short * 0.00095);
  ctx.beginPath();
  for (let index = 0; index < WAVEFORM_BARS; index += 1) {
    const angle = (index / WAVEFORM_BARS) * TAU - Math.PI / 2;
    const wave =
      0.55 * Math.sin(3 * angle + time * 0.55) +
      0.3 * Math.sin(7 * angle - time * 0.35 + 1.2) +
      0.15 * Math.sin(11 * angle + time * 0.22 + 2.4);
    const level = Math.min(1, Math.max(0, 0.5 + 0.5 * wave));
    const outer = waveformBase + waveformAmplitude * (0.12 + 0.88 * level);
    ctx.moveTo(cx + Math.cos(angle) * waveformBase, cy + Math.sin(angle) * waveformBase);
    ctx.lineTo(cx + Math.cos(angle) * outer, cy + Math.sin(angle) * outer);
  }
  ctx.stroke();

  // Vermilion 3:2 figure — the headline signal.
  strokeLissajous(ctx, layout, {
    a: 3,
    b: 2,
    ax: stage.ax,
    ay: stage.ay,
    phase: 0.72 + time * 0.22,
    phaseY: 0,
    color: VERMILION,
    width: short * 0.0048,
    alpha: 1,
    haloAlpha: 0.16,
  });

  // Cobalt 5:4 figure — a quieter, denser counterpoint.
  strokeLissajous(ctx, layout, {
    a: 5,
    b: 4,
    ax: stage.ax * 0.86,
    ay: stage.ay * 0.9,
    phase: 1.15 + time * 0.15,
    phaseY: 0.5,
    color: COBALT,
    width: short * 0.0028,
    alpha: 0.95,
    haloAlpha: 0.14,
  });

  // Paper 4:3 hairline — a fine third voice.
  strokeLissajous(ctx, layout, {
    a: 4,
    b: 3,
    ax: stage.ax,
    ay: stage.ay * 0.96,
    phase: 0.35 - time * 0.1,
    phaseY: 0.2,
    color: PAPER,
    width: short * 0.0013,
    alpha: 0.46,
    haloAlpha: 0,
  });

  ctx.restore();
}

// ————————————————————————————————————————————————————————————————
// Canvas lifecycle
// ————————————————————————————————————————————————————————————————

/**
 * Mounts the Night Signal poster into `host` and returns a handle that tears
 * down every observer, listener, frame and the canvas itself.
 */
export function mountNightSignal(host: HTMLElement, artboard: Artboard): ArtHandle {
  const boardWidth =
    Number.isFinite(artboard.width) && artboard.width > 0
      ? artboard.width
      : REFERENCE_SHORT_SIDE;
  const boardHeight =
    Number.isFinite(artboard.height) && artboard.height > 0
      ? artboard.height
      : REFERENCE_SHORT_SIDE * (420 / 297);

  const canvas = document.createElement('canvas');
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.display = 'block';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.dataset.playing = 'false';

  const base = document.createElement('canvas');
  const context = canvas.getContext('2d');
  const baseContext = base.getContext('2d');
  host.replaceChildren(canvas);

  let destroyed = false;
  let rafId: number | null = null;
  let resizeRafId: number | null = null;
  let lastTimestamp: number | null = null;
  let elapsed = 0;
  let baseReady = false;
  let hasHostArea = false;
  let isIntersecting = false;
  let documentVisible = document.visibilityState !== 'hidden';
  let viewTransform: ViewTransform | null = null;
  let layout: SheetLayout | null = null;

  const reducedMotion = window.matchMedia(REDUCED_MOTION_QUERY).matches;

  if (!context || !baseContext) {
    return {
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        host.replaceChildren();
      },
    };
  }

  const visibleContext = context;
  const cachedContext = baseContext;

  function shouldAnimate(): boolean {
    return (
      !destroyed &&
      !reducedMotion &&
      baseReady &&
      hasHostArea &&
      isIntersecting &&
      documentVisible
    );
  }

  function composeFrame(time: number): void {
    if (!layout || !viewTransform) return;
    visibleContext.setTransform(1, 0, 0, 1, 0, 0);
    visibleContext.drawImage(base, 0, 0);
    visibleContext.setTransform(
      viewTransform.scale,
      0,
      0,
      viewTransform.scale,
      viewTransform.offsetX,
      viewTransform.offsetY,
    );
    renderSignal(visibleContext, layout, time);
    visibleContext.setTransform(1, 0, 0, 1, 0, 0);
  }

  function renderCurrent(): void {
    if (!baseReady || destroyed) return;
    composeFrame(reducedMotion ? 0 : elapsed);
  }

  function stopLoop(): void {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    lastTimestamp = null;
    canvas.dataset.playing = 'false';
  }

  function startLoop(): void {
    if (rafId !== null) return;
    if (!shouldAnimate()) {
      canvas.dataset.playing = 'false';
      return;
    }
    lastTimestamp = null;
    canvas.dataset.playing = 'true';
    rafId = requestAnimationFrame(frame);
  }

  function updatePlayback(): void {
    if (shouldAnimate()) startLoop();
    else stopLoop();
  }

  function frame(timestamp: number): void {
    rafId = null;
    if (!shouldAnimate()) {
      canvas.dataset.playing = 'false';
      return;
    }
    if (lastTimestamp === null) lastTimestamp = timestamp;
    const delta = Math.min(Math.max((timestamp - lastTimestamp) / 1000, 0), 0.1);
    elapsed += delta;
    lastTimestamp = timestamp;
    composeFrame(elapsed);
    if (shouldAnimate()) {
      rafId = requestAnimationFrame(frame);
    } else {
      canvas.dataset.playing = 'false';
    }
  }

  function rebuildBase(): void {
    if (destroyed || !viewTransform) return;
    baseReady = false;
    cachedContext.setTransform(1, 0, 0, 1, 0, 0);
    cachedContext.clearRect(0, 0, base.width, base.height);
    cachedContext.fillStyle = INK;
    cachedContext.fillRect(0, 0, base.width, base.height);
    cachedContext.setTransform(
      viewTransform.scale,
      0,
      0,
      viewTransform.scale,
      viewTransform.offsetX,
      viewTransform.offsetY,
    );
    layout = computeLayout(cachedContext, boardWidth, boardHeight, viewTransform.scale);
    paintSheet(cachedContext, layout);
    cachedContext.setTransform(1, 0, 0, 1, 0, 0);
    baseReady = true;
  }

  function syncSize(): void {
    if (destroyed) return;
    const measuredWidth = host.clientWidth;
    const measuredHeight = host.clientHeight;
    const hasArea = measuredWidth > 0 && measuredHeight > 0;

    if (!hasArea && viewTransform) {
      // The host is hidden or has not been laid out: keep the last good
      // backing store and wait for a later ResizeObserver observation.
      hasHostArea = false;
      updatePlayback();
      return;
    }

    const ratio = boardWidth / boardHeight;
    let cssWidth = measuredWidth;
    let cssHeight = measuredHeight;
    if (cssWidth <= 0 && cssHeight <= 0) {
      // Zero-size first observation: fall back to the artboard ratio so the
      // backing store is still meaningful until a real size arrives.
      cssWidth = boardWidth;
      cssHeight = boardHeight;
    } else if (cssWidth <= 0) {
      cssWidth = cssHeight * ratio;
    } else if (cssHeight <= 0) {
      cssHeight = cssWidth / ratio;
    }

    const dpr = Math.min(MAX_DPR, Math.max(1, window.devicePixelRatio || 1));
    const pixelWidth = Math.max(1, Math.round(cssWidth * dpr));
    const pixelHeight = Math.max(1, Math.round(cssHeight * dpr));
    const scale = Math.min(pixelWidth / boardWidth, pixelHeight / boardHeight);
    const nextView: ViewTransform = {
      scale,
      offsetX: (pixelWidth - boardWidth * scale) / 2,
      offsetY: (pixelHeight - boardHeight * scale) / 2,
    };

    if (
      baseReady &&
      viewTransform &&
      viewTransform.scale === nextView.scale &&
      viewTransform.offsetX === nextView.offsetX &&
      viewTransform.offsetY === nextView.offsetY &&
      canvas.width === pixelWidth &&
      canvas.height === pixelHeight &&
      hasHostArea === hasArea
    ) {
      return;
    }

    hasHostArea = hasArea;
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    if (base.width !== pixelWidth) base.width = pixelWidth;
    if (base.height !== pixelHeight) base.height = pixelHeight;
    viewTransform = nextView;
    rebuildBase();
    updatePlayback();
    renderCurrent();
  }

  const resizeObserver = new ResizeObserver(() => {
    if (destroyed || resizeRafId !== null) return;
    resizeRafId = requestAnimationFrame(() => {
      resizeRafId = null;
      syncSize();
    });
  });

  const intersectionObserver = new IntersectionObserver((entries) => {
    if (destroyed) return;
    const entry = entries[entries.length - 1];
    isIntersecting = entry ? entry.isIntersecting : false;
    updatePlayback();
    if (reducedMotion) renderCurrent();
  });

  function onVisibilityChange(): void {
    if (destroyed) return;
    documentVisible = document.visibilityState !== 'hidden';
    updatePlayback();
    if (reducedMotion) renderCurrent();
  }

  // Paint the fallback sheet immediately, then observe layout and visibility.
  syncSize();
  resizeObserver.observe(host);
  intersectionObserver.observe(canvas);
  document.addEventListener('visibilitychange', onVisibilityChange);

  // Rebuild the cached sheet once webfonts resolve; the fallback base above
  // keeps the poster intact while they load.
  const fontSet = document.fonts;
  if (fontSet) {
    const specs = [
      'normal 400 32px "Instrument Serif"',
      'italic 400 32px "Instrument Serif"',
      'normal 400 32px "Inter Variable"',
      'normal 500 32px "JetBrains Mono Variable"',
      'normal 600 32px "JetBrains Mono Variable"',
    ];
    const loads = specs.map((spec) => fontSet.load(spec, FONT_SAMPLE).catch(() => []));
    void Promise.all(loads)
      .then(() => fontSet.ready)
      .then(() => {
        if (destroyed) return;
        rebuildBase();
        updatePlayback();
        renderCurrent();
      })
      .catch(() => undefined);
  }

  return {
    destroy(): void {
      if (destroyed) return;
      destroyed = true;
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (resizeRafId !== null) {
        cancelAnimationFrame(resizeRafId);
        resizeRafId = null;
      }
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      canvas.dataset.playing = 'false';
      baseReady = false;
      viewTransform = null;
      layout = null;
      host.replaceChildren();
      canvas.width = 1;
      canvas.height = 1;
      base.width = 1;
      base.height = 1;
    },
  };
}
