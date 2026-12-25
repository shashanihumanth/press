import type { Artboard } from './types';
import {
  BODY_FONT,
  COBALT,
  DISPLAY_FONT,
  INK,
  MONO_FONT,
  PAPER,
  VERMILION,
  cropMark,
  nextUid,
  registrationTarget,
  round,
  svgDocument,
} from './svg';

/**
 * Section 04: Terrain.
 *
 * A cobalt blueprint sheet for a terraced pavilion. The pavilion is drawn from
 * real 3D coordinates using a true 30 degree isometric basis, fitted to whichever
 * board the sheet is mounted on. The composition has three modes: a portrait
 * sheet with a bottom title block, a landscape sheet with a side title strip,
 * and a wide bottom-block variant for squarer custom formats.
 */

interface Pt {
  x: number;
  y: number;
}

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Box3 {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z0: number;
  z1: number;
}

type Tone = 'top' | 'south' | 'east';

interface Face {
  pts: Vec3[];
  tone: Tone;
  weight: number;
  /** Extra hairlines drawn with the face, e.g. reveals and stone joints. */
  lines?: { a: Vec3; b: Vec3 }[];
}

const ISO_COS = Math.cos(Math.PI / 6);
const ISO_SIN = 0.5;

const DISPLAY_RATIO = 0.64;
const BODY_RATIO = 0.6;
const MONO_RATIO = 0.62;

/** Pavilion model, in metres, on a ground plane where x is east and y is south. */
const PAV = {
  plate: { x0: -0.8, x1: 12.8, y0: -0.8, y1: 11.2 },
  plinth: { x0: 0, x1: 12, y0: 0, y1: 10.4, z0: 0, z1: 0.7 },
  terrace1: { x0: 0.9, x1: 11.1, y0: 0.9, y1: 9.2, z0: 0.7, z1: 2.0 },
  terrace2: { x0: 2.0, x1: 9.9, y0: 1.9, y1: 8.0, z0: 2.0, z1: 3.3 },
  terrace3: { x0: 3.2, x1: 8.8, y0: 3.0, y1: 7.0, z0: 3.3, z1: 4.6 },
  roof: { x0: 2.9, x1: 9.1, y0: 2.7, y1: 7.3, z0: 7.0, z1: 7.32 },
  columnHalf: 0.16,
  columnXs: [4.2, 6.1, 8.0],
  columnYs: [3.9, 6.1],
  columnBase: 4.6,
  columnTop: 7.0,
  ridgeY: 5.0,
  ridgeZ: 8.0,
} as const;

interface TextOptions {
  x: number;
  y: number;
  text: string;
  size: number;
  fill?: string;
  font?: string;
  anchor?: 'start' | 'middle' | 'end';
  weight?: number;
  spacing?: number;
  fitWidth?: number;
  opacity?: number;
  rotate?: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function add(a: Pt, b: Pt): Pt {
  return { x: a.x + b.x, y: a.y + b.y };
}

function scale(a: Pt, k: number): Pt {
  return { x: a.x * k, y: a.y * k };
}

interface LineOptions {
  opacity?: number;
  dash?: string;
}

function lineEl(a: Pt, b: Pt, stroke: string, width: number, opts: LineOptions = {}): string {
  const opacity = opts.opacity ?? 1;
  const dash = opts.dash ? ` stroke-dasharray="${opts.dash}"` : '';
  return `<line x1="${round(a.x)}" y1="${round(a.y)}" x2="${round(b.x)}" y2="${round(b.y)}" stroke="${stroke}" stroke-width="${round(width)}"${opacity < 1 ? ` opacity="${round(opacity)}"` : ''}${dash}/>`;
}

function polylineEl(points: Pt[], stroke: string, width: number, opacity = 1): string {
  const d = points
    .map((point, index) => `${index === 0 ? 'M' : 'L'} ${round(point.x)} ${round(point.y)}`)
    .join(' ');
  return `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${round(width)}" stroke-linejoin="round" stroke-linecap="round"${opacity < 1 ? ` opacity="${round(opacity)}"` : ''}/>`;
}

function polyEl(points: Pt[], fill: string, stroke: string, width: number): string {
  const d = `${points
    .map((point, index) => `${index === 0 ? 'M' : 'L'} ${round(point.x)} ${round(point.y)}`)
    .join(' ')} Z`;
  return `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${round(width)}" stroke-linejoin="round"/>`;
}

function textEl(o: TextOptions): string {
  const font = o.font ?? MONO_FONT;
  const ratio = font === DISPLAY_FONT ? DISPLAY_RATIO : font === BODY_FONT ? BODY_RATIO : MONO_RATIO;
  let attrs = `x="${round(o.x)}" y="${round(o.y)}" font-family="${font}" font-size="${round(o.size)}" fill="${o.fill ?? PAPER}"`;
  if (o.anchor && o.anchor !== 'start') attrs += ` text-anchor="${o.anchor}"`;
  if (o.weight) attrs += ` font-weight="${o.weight}"`;
  if (o.spacing) attrs += ` letter-spacing="${round(o.spacing)}"`;
  if (o.opacity !== undefined) attrs += ` opacity="${round(o.opacity)}"`;
  if (o.rotate) attrs += ` transform="rotate(${round(o.rotate)} ${round(o.x)} ${round(o.y)})"`;
  const estimate = o.text.length * (o.size * ratio + (o.spacing ?? 0));
  if (o.fitWidth !== undefined && o.fitWidth > 0 && estimate > o.fitWidth) {
    attrs += ` textLength="${round(o.fitWidth)}" lengthAdjust="spacingAndGlyphs"`;
  }
  return `<text ${attrs}>${o.text}</text>`;
}

function rawProject(p: Vec3): Pt {
  return { x: (p.x - p.y) * ISO_COS, y: (p.x + p.y) * ISO_SIN - p.z };
}

function addBox(faces: Face[], b: Box3, weight = 1): Face {
  const south: Face = {
    tone: 'south',
    weight,
    pts: [
      { x: b.x0, y: b.y1, z: b.z0 },
      { x: b.x1, y: b.y1, z: b.z0 },
      { x: b.x1, y: b.y1, z: b.z1 },
      { x: b.x0, y: b.y1, z: b.z1 },
    ],
  };
  const east: Face = {
    tone: 'east',
    weight,
    pts: [
      { x: b.x1, y: b.y0, z: b.z0 },
      { x: b.x1, y: b.y1, z: b.z0 },
      { x: b.x1, y: b.y1, z: b.z1 },
      { x: b.x1, y: b.y0, z: b.z1 },
    ],
  };
  const top: Face = {
    tone: 'top',
    weight,
    pts: [
      { x: b.x0, y: b.y0, z: b.z1 },
      { x: b.x1, y: b.y0, z: b.z1 },
      { x: b.x1, y: b.y1, z: b.z1 },
      { x: b.x0, y: b.y1, z: b.z1 },
    ],
  };
  faces.push(south, east, top);
  return top;
}

function addSouthStair(
  faces: Face[],
  span: { x0: number; x1: number },
  yFace: number,
  run: number,
  steps: number,
  zBase: number,
  zTop: number,
): void {
  const tread = run / steps;
  const rise = (zTop - zBase) / steps;
  // Far steps first, nearest steps last, so the treads occlude the risers below.
  for (let index = steps - 1; index >= 0; index -= 1) {
    const y0 = yFace + (steps - 1 - index) * tread;
    addBox(faces, {
      x0: span.x0,
      x1: span.x1,
      y0,
      y1: y0 + tread,
      z0: zBase,
      z1: zBase + (index + 1) * rise,
    });
  }
}

function addEastStair(
  faces: Face[],
  xFace: number,
  y0: number,
  y1: number,
  run: number,
  steps: number,
  zBase: number,
  zTop: number,
): void {
  const tread = run / steps;
  const rise = (zTop - zBase) / steps;
  for (let index = steps - 1; index >= 0; index -= 1) {
    const x0 = xFace + (steps - 1 - index) * tread;
    addBox(faces, {
      x0,
      x1: x0 + tread,
      y0,
      y1,
      z0: zBase,
      z1: zBase + (index + 1) * rise,
    });
  }
}

function buildPavilion(): { faces: Face[]; plate: Vec3[] } {
  const faces: Face[] = [];
  const { plinth, terrace1, terrace2, terrace3, roof } = PAV;

  // Ground apron under everything, with its joints marked in the stone.
  const plinthTop = addBox(faces, plinth);
  plinthTop.lines = [];
  for (const x of [2.4, 4.8, 7.2, 9.6]) {
    plinthTop.lines.push({
      a: { x, y: plinth.y1, z: 0.06 },
      b: { x, y: plinth.y1, z: plinth.z1 - 0.06 },
    });
  }
  for (const y of [2.6, 5.2, 7.8]) {
    plinthTop.lines.push({
      a: { x: plinth.x1, y, z: 0.06 },
      b: { x: plinth.x1, y, z: plinth.z1 - 0.06 },
    });
  }

  // Three stacked terraces, each with a string course below its top edge.
  for (const terrace of [terrace1, terrace2, terrace3]) {
    const top = addBox(faces, terrace);
    const z = terrace.z1 - 0.28;
    top.lines = [
      { a: { x: terrace.x0, y: terrace.y1, z }, b: { x: terrace.x1, y: terrace.y1, z } },
      { a: { x: terrace.x1, y: terrace.y0, z }, b: { x: terrace.x1, y: terrace.y1, z } },
    ];
  }

  // Six pavilion columns, painter-sorted from the far corner to the near corner.
  const columns: { x: number; y: number }[] = [];
  for (const y of PAV.columnYs) {
    for (const x of PAV.columnXs) columns.push({ x, y });
  }
  columns.sort((a, b) => a.x + a.y - (b.x + b.y));
  for (const column of columns) {
    addBox(faces, {
      x0: column.x - PAV.columnHalf,
      x1: column.x + PAV.columnHalf,
      y0: column.y - PAV.columnHalf,
      y1: column.y + PAV.columnHalf,
      z0: PAV.columnBase,
      z1: PAV.columnTop,
    });
  }

  // Roof slab, then a low gable folded over it.
  addBox(faces, roof, 1.15);
  faces.push({
    tone: 'east',
    weight: 1.15,
    pts: [
      { x: roof.x1, y: roof.y0, z: roof.z1 },
      { x: roof.x1, y: PAV.ridgeY, z: PAV.ridgeZ },
      { x: roof.x1, y: roof.y1, z: roof.z1 },
    ],
  });
  faces.push({
    tone: 'top',
    weight: 1.15,
    pts: [
      { x: roof.x0, y: roof.y1, z: roof.z1 },
      { x: roof.x1, y: roof.y1, z: roof.z1 },
      { x: roof.x1, y: PAV.ridgeY, z: PAV.ridgeZ },
      { x: roof.x0, y: PAV.ridgeY, z: PAV.ridgeZ },
    ],
  });

  // Three flights: plinth to terrace 1, terrace 1 to terrace 2 (east face),
  // and terrace 2 to terrace 3 (south face).
  addSouthStair(faces, { x0: 4.4, x1: 7.6 }, terrace1.y1, 1.0, 6, plinth.z1, terrace1.z1);
  addEastStair(faces, terrace2.x1, 3.6, 6.0, 1.0, 5, terrace1.z1, terrace2.z1);
  addSouthStair(faces, { x0: 4.8, x1: 7.2 }, terrace3.y1, 1.0, 5, terrace2.z1, terrace3.z1);

  const plate: Vec3[] = [
    { x: PAV.plate.x0, y: PAV.plate.y0, z: 0 },
    { x: PAV.plate.x1, y: PAV.plate.y0, z: 0 },
    { x: PAV.plate.x1, y: PAV.plate.y1, z: 0 },
    { x: PAV.plate.x0, y: PAV.plate.y1, z: 0 },
  ];
  return { faces, plate };
}

export function renderBlueprint(board: Artboard): string {
  const w = Math.max(1, board.width);
  const h = Math.max(1, board.height);
  const minDim = Math.min(w, h);
  const maxDim = Math.max(w, h);
  const visual = Math.max(minDim, maxDim * 0.55);

  const margin = clamp(minDim * 0.045, 6, 20);
  const main = clamp(visual * 0.0024, 0.45, 1.3);
  const hair = clamp(visual * 0.0015, 0.28, 0.85);
  const frameGap = main * 1.5;
  const inset = margin + frameGap + main * 1.1;
  const gap = clamp(minDim * 0.04, 6, 18);

  const landscape = w / h >= 1.45;
  let tbPanel: Rect;
  let zone: Rect;
  if (landscape) {
    const tbW = Math.min(w * 0.27, h * 0.92);
    tbPanel = { x: w - inset - tbW, y: inset, w: tbW, h: h - inset * 2 };
    zone = { x: inset, y: inset, w: tbPanel.x - gap - inset, h: h - inset * 2 };
  } else {
    const tbH = Math.min(w * 0.36, h * 0.3);
    tbPanel = { x: inset, y: h - inset - tbH, w: w - inset * 2, h: tbH };
    zone = { x: inset, y: inset, w: w - inset * 2, h: tbPanel.y - gap - inset };
  }
  const zoneW = Math.max(1, zone.w);
  const zoneH = Math.max(1, zone.h);

  const geometry = buildPavilion();

  // Tall sheets reserve the lower third of the zone for a small plan inset,
  // so the axonometric is fitted into the upper field there.
  const tall = zoneH / zoneW > 1.25;
  const axo = tall
    ? { x: zone.x, y: zone.y, w: zoneW, h: zoneH * 0.6 }
    : { x: zone.x, y: zone.y, w: zoneW, h: zoneH };

  // Fit the projected pavilion, apron included, inside its field.
  const rawPoints = [...geometry.plate, ...geometry.faces.flatMap((face) => face.pts)].map(rawProject);
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const point of rawPoints) {
    minX = Math.min(minX, point.x);
    maxX = Math.max(maxX, point.x);
    minY = Math.min(minY, point.y);
    maxY = Math.max(maxY, point.y);
  }
  const fitScale = Math.min(
    (axo.w * 0.8) / Math.max(0.001, maxX - minX),
    (axo.h * 0.7) / Math.max(0.001, maxY - minY),
  );
  const centerX = axo.x + axo.w / 2;
  const centerY = axo.y + axo.h / 2;
  const originX = centerX - ((minX + maxX) / 2) * fitScale;
  const originY = centerY - ((minY + maxY) / 2) * fitScale;
  const proj = (p: Vec3): Pt => {
    const raw = rawProject(p);
    return { x: originX + raw.x * fitScale, y: originY + raw.y * fitScale };
  };
  const s = fitScale;

  // Annotation sizes follow the sheet, but never outgrow the fitted drawing:
  // on short, wide custom sheets the pavilion sets the cap so labels stay clear.
  const fsCall = clamp(Math.min(visual * 0.032, s * 1.45), 6, 22);
  const fsMeta = clamp(Math.min(visual * 0.026, s * 0.98), 4.8, 16);
  const fsTiny = clamp(Math.min(visual * 0.021, s * 0.78), 4, 12);

  // Shared geometry anchors for annotations.
  const plinthSouthWest = proj({ x: PAV.plinth.x0, y: PAV.plinth.y1, z: 0 });
  const plinthSouthEast = proj({ x: PAV.plinth.x1, y: PAV.plinth.y1, z: 0 });
  const plinthEastBack = proj({ x: PAV.plinth.x1, y: PAV.plinth.y0, z: 0 });
  const ridgeEnd = proj({ x: PAV.roof.x1, y: PAV.ridgeY, z: PAV.ridgeZ });

  // ---------------------------------------------------------------- defs
  const gridId = nextUid('bp-grid');
  const topId = nextUid('bp-top');
  const southId = nextUid('bp-south');
  const eastId = nextUid('bp-east');
  const plateId = nextUid('bp-plate');

  const gridCell = clamp(minDim / 34, 4, 14);
  const gridMajor = gridCell * 5;
  const minorPaths = [1, 2, 3, 4]
    .map(
      (k) =>
        `M ${round(gridCell * k)} 0 V ${round(gridMajor)} M 0 ${round(gridCell * k)} H ${round(gridMajor)}`,
    )
    .join(' ');
  const hatchStep = clamp(minDim * 0.011, 2, 6);

  const defs = [
    `<pattern id="${gridId}" width="${round(gridMajor)}" height="${round(gridMajor)}" patternUnits="userSpaceOnUse">`,
    `<path d="M 0 0 H ${round(gridMajor)} M 0 0 V ${round(gridMajor)}" fill="none" stroke="${PAPER}" stroke-width="${round(hair * 1.1)}" opacity="0.24"/>`,
    `<path d="${minorPaths}" fill="none" stroke="${PAPER}" stroke-width="${round(hair * 0.65)}" opacity="0.12"/>`,
    '</pattern>',
    `<pattern id="${topId}" width="4" height="4" patternUnits="userSpaceOnUse">`,
    `<rect width="4" height="4" fill="${COBALT}"/><rect width="4" height="4" fill="${PAPER}" opacity="0.085"/>`,
    '</pattern>',
    `<pattern id="${southId}" width="4" height="4" patternUnits="userSpaceOnUse">`,
    `<rect width="4" height="4" fill="${COBALT}"/><rect width="4" height="4" fill="${PAPER}" opacity="0.04"/>`,
    '</pattern>',
    `<pattern id="${eastId}" width="${round(hatchStep)}" height="${round(hatchStep)}" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">`,
    `<rect width="${round(hatchStep)}" height="${round(hatchStep)}" fill="${COBALT}"/>`,
    `<line x1="0" y1="0" x2="0" y2="${round(hatchStep)}" stroke="${PAPER}" stroke-width="${round(hair * 0.85)}" opacity="0.2"/>`,
    '</pattern>',
    `<pattern id="${plateId}" width="${round(hatchStep * 1.7)}" height="${round(hatchStep * 1.7)}" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">`,
    `<rect width="${round(hatchStep * 1.7)}" height="${round(hatchStep * 1.7)}" fill="${COBALT}"/>`,
    `<line x1="0" y1="0" x2="0" y2="${round(hatchStep * 1.7)}" stroke="${PAPER}" stroke-width="${round(hair * 0.7)}" opacity="0.12"/>`,
    '</pattern>',
  ].join('');

  const toneFill: Record<Tone, string> = {
    top: `url(#${topId})`,
    south: `url(#${southId})`,
    east: `url(#${eastId})`,
  };

  // ---------------------------------------------------------- title block
  const titleParts: string[] = [];
  titleParts.push(
    `<rect x="${round(tbPanel.x)}" y="${round(tbPanel.y)}" width="${round(tbPanel.w)}" height="${round(tbPanel.h)}" fill="${PAPER}" stroke="${INK}" stroke-width="${round(main)}"/>`,
  );

  const metaRows: [string, string][] = [
    ['DRAWING', 'S04-01'],
    ['SHEET', '01 / 01'],
    ['SCALE', '1:100'],
    ['PROJECTION', 'ISOMETRIC 30°'],
  ];

  function buildSideStrip(): void {
    const p = clamp(Math.min(tbPanel.w, tbPanel.h) * 0.085, 4, 16);
    const ix = tbPanel.x + p;
    const iw = tbPanel.w - 2 * p;
    const bottom = tbPanel.y + tbPanel.h - p;
    const innerH = tbPanel.h - 2 * p;
    const fsSmall = clamp(iw * 0.055, 4.8, 40);
    const sq = fsSmall * 0.8;
    const microBase = tbPanel.y + p + fsSmall * 0.85;

    titleParts.push(
      `<rect x="${round(ix)}" y="${round(microBase - sq)}" width="${round(sq)}" height="${round(sq)}" fill="${VERMILION}"/>`,
    );
    titleParts.push(
      textEl({
        x: ix + sq + fsSmall * 0.5,
        y: microBase,
        text: 'SECTION 04',
        size: fsSmall,
        fill: INK,
        weight: 600,
        spacing: fsSmall * 0.1,
        fitWidth: iw * 0.56,
      }),
    );
    titleParts.push(
      textEl({
        x: ix + iw,
        y: microBase,
        text: 'PRESS',
        size: fsSmall,
        fill: INK,
        anchor: 'end',
        weight: 600,
        spacing: fsSmall * 0.1,
        opacity: 0.7,
        fitWidth: iw * 0.2,
      }),
    );

    const fsTitle = Math.min(iw / (7 * DISPLAY_RATIO), innerH * 0.24);
    const titleTop = microBase + fsSmall * 0.8;
    const titleBase = titleTop + fsTitle * 0.72;
    titleParts.push(
      textEl({
        x: ix,
        y: titleBase,
        text: 'TERRAIN',
        size: fsTitle,
        fill: INK,
        font: DISPLAY_FONT,
        fitWidth: iw,
      }),
    );

    const fsSub = Math.min(fsCall, iw / (19 * 0.67));
    const subBase = titleBase + fsSub * 1.55;
    titleParts.push(
      textEl({
        x: ix,
        y: subBase,
        text: 'PAVILION / TERRACED',
        size: fsSub,
        fill: INK,
        font: BODY_FONT,
        weight: 600,
        spacing: fsSub * 0.07,
        fitWidth: iw,
      }),
    );

    const ruleY = subBase + fsSmall * 1.0;
    titleParts.push(lineEl({ x: ix, y: ruleY }, { x: ix + iw, y: ruleY }, INK, main * 0.8, { opacity: 0.9 }));

    const avail = Math.max(1, bottom - ruleY - fsSmall * 0.5);
    const fsTable = Math.max(
      4.5,
      Math.min(fsCall, avail / (metaRows.length * 2.15), (iw * 0.95) / 12.9),
    );
    const labelFs = fsTable * 0.78;
    const rowH = avail / metaRows.length;
    metaRows.forEach(([label, value], index) => {
      const rowTop = ruleY + index * rowH;
      const baseline = rowTop + rowH * 0.67;
      titleParts.push(
        textEl({
          x: ix,
          y: baseline,
          text: label,
          size: labelFs,
          fill: INK,
          opacity: 0.58,
          weight: 500,
          spacing: labelFs * 0.05,
          fitWidth: iw * 0.4,
        }),
      );
      titleParts.push(
        textEl({
          x: ix + iw,
          y: baseline,
          text: value,
          size: fsTable,
          fill: INK,
          anchor: 'end',
          weight: 500,
          spacing: fsTable * 0.03,
          fitWidth: iw * 0.55,
        }),
      );
      if (index > 0) {
        titleParts.push(
          lineEl(
            { x: ix, y: rowTop },
            { x: ix + iw, y: rowTop },
            INK,
            hair * 1.1,
            { opacity: 0.3 },
          ),
        );
      }
    });
  }

  function buildWideBottom(): void {
    const p = clamp(Math.min(tbPanel.w, tbPanel.h) * 0.085, 4, 16);
    const ix = tbPanel.x + p;
    const splitX = tbPanel.x + tbPanel.w * 0.62;
    const leftW = splitX - p - ix;
    const rx = splitX + p;
    const rw = tbPanel.x + tbPanel.w - p - rx;
    const innerH = tbPanel.h - 2 * p;

    const fsSub = Math.min(fsCall, leftW / (19 * 0.67));
    const fsTitle = Math.min(
      leftW / (7 * DISPLAY_RATIO),
      Math.max(1, innerH - fsMeta * 1.4 - fsSub * 1.3) / 0.74,
    );
    const stackH = fsMeta * 0.9 + fsTitle * 0.72 + fsSub * 1.5;
    const startY = tbPanel.y + p + Math.max(0, (innerH - stackH) / 2);
    const sq = fsMeta * 0.85;
    const microBase = startY + fsMeta * 0.85;

    titleParts.push(
      `<rect x="${round(ix)}" y="${round(microBase - sq)}" width="${round(sq)}" height="${round(sq)}" fill="${VERMILION}"/>`,
    );
    titleParts.push(
      textEl({
        x: ix + sq + fsMeta * 0.5,
        y: microBase,
        text: 'SECTION 04',
        size: fsMeta,
        fill: INK,
        weight: 600,
        spacing: fsMeta * 0.1,
        fitWidth: leftW * 0.36,
      }),
    );
    titleParts.push(
      textEl({
        x: ix + leftW,
        y: microBase,
        text: 'ISOMETRIC SURVEY / 30°',
        size: fsMeta,
        fill: INK,
        anchor: 'end',
        weight: 500,
        spacing: fsMeta * 0.05,
        opacity: 0.68,
        fitWidth: leftW * 0.5,
      }),
    );

    const titleTop = microBase + fsMeta * 0.7;
    const titleBase = titleTop + fsTitle * 0.72;
    titleParts.push(
      textEl({
        x: ix,
        y: titleBase,
        text: 'TERRAIN',
        size: fsTitle,
        fill: INK,
        font: DISPLAY_FONT,
        fitWidth: leftW,
      }),
    );
    const subBase = titleBase + fsSub * 1.5;
    titleParts.push(
      textEl({
        x: ix,
        y: subBase,
        text: 'PAVILION / TERRACED',
        size: fsSub,
        fill: INK,
        font: BODY_FONT,
        weight: 600,
        spacing: fsSub * 0.07,
        fitWidth: leftW,
      }),
    );

    titleParts.push(
      lineEl(
        { x: splitX, y: tbPanel.y + p },
        { x: splitX, y: tbPanel.y + tbPanel.h - p },
        INK,
        hair * 1.1,
        { opacity: 0.5 },
      ),
    );

    const rowH = innerH / metaRows.length;
    const labelFs = Math.min(fsMeta * 0.82, fsTiny * 1.1);
    metaRows.forEach(([label, value], index) => {
      const rowTop = tbPanel.y + p + index * rowH;
      const baseline = rowTop + rowH * 0.62;
      titleParts.push(
        textEl({
          x: rx,
          y: baseline,
          text: label,
          size: labelFs,
          fill: INK,
          opacity: 0.58,
          weight: 500,
          spacing: labelFs * 0.05,
          fitWidth: rw * 0.4,
        }),
      );
      titleParts.push(
        textEl({
          x: rx + rw,
          y: baseline,
          text: value,
          size: fsMeta,
          fill: INK,
          anchor: 'end',
          weight: 500,
          spacing: fsMeta * 0.03,
          fitWidth: rw * 0.55,
        }),
      );
      if (index > 0) {
        titleParts.push(
          lineEl(
            { x: rx, y: rowTop },
            { x: rx + rw, y: rowTop },
            INK,
            hair * 1.1,
            { opacity: 0.3 },
          ),
        );
      }
    });
  }

  if (landscape) {
    buildSideStrip();
  } else if (tbPanel.w / tbPanel.h > 3.4) {
    buildWideBottom();
  } else {
    // Stacked bottom block: microbar, oversized serif title, three-column footer.
    const p = clamp(tbPanel.h * 0.085, 4, 16);
    const ix = tbPanel.x + p;
    const iw = tbPanel.w - 2 * p;
    const microBand = tbPanel.h * 0.18;
    const titleBand = tbPanel.h * 0.5;
    const topRule = tbPanel.y + microBand;
    const botRule = topRule + titleBand;
    const bottom = tbPanel.y + tbPanel.h - p;
    const sq = fsMeta * 0.85;
    const microBase = topRule - fsMeta * 0.5;

    titleParts.push(
      `<rect x="${round(ix)}" y="${round(microBase - sq)}" width="${round(sq)}" height="${round(sq)}" fill="${VERMILION}"/>`,
    );
    titleParts.push(
      textEl({
        x: ix + sq + fsMeta * 0.5,
        y: microBase,
        text: 'SECTION 04',
        size: fsMeta,
        fill: INK,
        weight: 600,
        spacing: fsMeta * 0.12,
        fitWidth: iw * 0.4,
      }),
    );
    titleParts.push(
      textEl({
        x: ix + iw,
        y: microBase,
        text: 'ISOMETRIC SURVEY / 30°',
        size: fsMeta,
        fill: INK,
        anchor: 'end',
        weight: 500,
        spacing: fsMeta * 0.05,
        opacity: 0.68,
        fitWidth: iw * 0.5,
      }),
    );
    titleParts.push(lineEl({ x: ix, y: topRule }, { x: ix + iw, y: topRule }, INK, hair, { opacity: 0.55 }));

    const fsTitle = Math.min(iw / (7 * DISPLAY_RATIO), titleBand * 1.04);
    const titleBase = topRule + (titleBand + fsTitle * 0.72) / 2;
    titleParts.push(
      textEl({
        x: ix,
        y: titleBase,
        text: 'TERRAIN',
        size: fsTitle,
        fill: INK,
        font: DISPLAY_FONT,
        fitWidth: iw,
      }),
    );
    titleParts.push(
      lineEl({ x: ix, y: botRule }, { x: ix + iw, y: botRule }, INK, main * 0.85, { opacity: 1 }),
    );

    const botH = bottom - botRule;
    const c1 = iw * 0.45;
    const c2 = iw * 0.29;
    const c3 = iw - c1 - c2;
    const x2 = ix + c1;
    const x3 = x2 + c2;
    const sepTop = botRule + fsMeta * 0.2;
    const sepBottom = bottom - fsMeta * 0.1;
    for (const x of [x2, x3]) {
      titleParts.push(lineEl({ x, y: sepTop }, { x, y: sepBottom }, INK, hair, { opacity: 0.4 }));
    }

    const fsSub = Math.min(fsCall, (c1 - fsMeta * 0.9) / (19 * 0.67));
    const subBase = botRule + botH * 0.5 + fsSub * 0.33;
    titleParts.push(
      textEl({
        x: ix,
        y: subBase,
        text: 'PAVILION / TERRACED',
        size: fsSub,
        fill: INK,
        font: BODY_FONT,
        weight: 600,
        spacing: fsSub * 0.07,
        fitWidth: c1 - fsMeta * 0.9,
      }),
    );

    const line1 = botRule + botH * 0.38;
    const line2 = botRule + botH * 0.76;
    const metaPad = fsMeta * 0.55;
    titleParts.push(
      textEl({
        x: x2 + metaPad,
        y: line1,
        text: 'DWG. S04-01',
        size: fsMeta,
        fill: INK,
        weight: 500,
        spacing: fsMeta * 0.04,
        fitWidth: c2 - metaPad * 2,
      }),
    );
    titleParts.push(
      textEl({
        x: x2 + metaPad,
        y: line2,
        text: 'SHEET 01 / 01',
        size: fsMeta,
        fill: INK,
        weight: 500,
        spacing: fsMeta * 0.04,
        fitWidth: c2 - metaPad * 2,
      }),
    );
    titleParts.push(
      textEl({
        x: x3 + metaPad * 0.7,
        y: line1,
        text: 'SCALE 1:100',
        size: fsMeta,
        fill: INK,
        weight: 500,
        spacing: fsMeta * 0.04,
        fitWidth: c3 - metaPad * 1.4,
      }),
    );
    titleParts.push(
      textEl({
        x: x3 + metaPad * 0.7,
        y: line2,
        text: 'UNITS MM',
        size: fsMeta,
        fill: INK,
        weight: 500,
        spacing: fsMeta * 0.04,
        fitWidth: c3 - metaPad * 1.4,
      }),
    );
  }

  // ------------------------------------------------------------ sheet frame
  const frameParts: string[] = [];
  frameParts.push(
    `<rect x="${round(margin)}" y="${round(margin)}" width="${round(w - margin * 2)}" height="${round(h - margin * 2)}" fill="none" stroke="${PAPER}" stroke-width="${round(main)}"/>`,
  );
  frameParts.push(
    `<rect x="${round(margin + frameGap)}" y="${round(margin + frameGap)}" width="${round(w - (margin + frameGap) * 2)}" height="${round(h - (margin + frameGap) * 2)}" fill="none" stroke="${PAPER}" stroke-width="${round(hair)}" opacity="0.8"/>`,
  );
  const crop = clamp(margin * 0.42, 3, 9);
  const cropTL = cropMark(margin - crop, margin - crop, crop, PAPER);
  frameParts.push(cropTL);
  frameParts.push(
    `<g transform="translate(${round(w)} 0) scale(-1 1)">${cropTL}</g>`,
    `<g transform="translate(0 ${round(h)}) scale(1 -1)">${cropTL}</g>`,
    `<g transform="translate(${round(w)} ${round(h)}) scale(-1 -1)">${cropTL}</g>`,
  );

  // -------------------------------------------------------------- drawing zone
  const zoneParts: string[] = [];

  const rTarget = clamp(Math.min(zoneW, zoneH) * 0.042, 5, 18);
  const targetPad = rTarget * 0.4;
  const targetCX = zone.x + zoneW - rTarget * 1.5 - targetPad;
  const targetCY = zone.y + rTarget * 1.5 + targetPad;

  // Zone header.
  const headerBase = zone.y + fsTiny * 1.5;
  const headerX = zone.x + fsTiny * 0.7;
  const headerSquare = fsTiny * 0.75;
  zoneParts.push(
    `<rect x="${round(headerX)}" y="${round(headerBase - headerSquare)}" width="${round(headerSquare)}" height="${round(headerSquare)}" fill="${PAPER}"/>`,
  );
  const headerTextX = headerX + headerSquare + fsTiny * 0.5;
  zoneParts.push(
    textEl({
      x: headerTextX,
      y: headerBase,
      text: 'ISOMETRIC SURVEY / TERRACED PAVILION',
      size: fsTiny,
      fill: PAPER,
      opacity: 0.82,
      weight: 500,
      spacing: fsTiny * 0.1,
      fitWidth: Math.max(1, targetCX - rTarget * 1.5 - headerTextX - fsTiny),
    }),
  );

  // Pavilion, apron first and then every face in painter order.
  zoneParts.push(polyEl(geometry.plate.map(proj), `url(#${plateId})`, PAPER, hair * 0.9));
  for (const face of geometry.faces) {
    zoneParts.push(polyEl(face.pts.map(proj), toneFill[face.tone], PAPER, main * face.weight));
    for (const stroke of face.lines ?? []) {
      zoneParts.push(
        lineEl(proj(stroke.a), proj(stroke.b), PAPER, hair * 0.95, { opacity: 0.55 }),
      );
    }
  }
  // Vermilion ridge line picks out the roof's fold.
  zoneParts.push(
    lineEl(
      proj({ x: PAV.roof.x0, y: PAV.ridgeY, z: PAV.ridgeZ }),
      proj({ x: PAV.roof.x1, y: PAV.ridgeY, z: PAV.ridgeZ }),
      VERMILION,
      main * 1.1,
    ),
  );

  // Dimension helpers.
  const dimOff = s * 2.6;
  const fsDim = fsCall * 0.92;
  const tickLen = s * 1.05;

  function dimension(
    a: Pt,
    b: Pt,
    outward: Pt,
    value: string,
    rotation: number,
    normal: Pt,
  ): void {
    const aOut = add(a, scale(outward, dimOff));
    const bOut = add(b, scale(outward, dimOff));
    zoneParts.push(
      lineEl(add(a, scale(outward, s * 0.35)), add(aOut, scale(outward, s * 0.6)), PAPER, hair, { opacity: 0.65 }),
    );
    zoneParts.push(
      lineEl(add(b, scale(outward, s * 0.35)), add(bOut, scale(outward, s * 0.6)), PAPER, hair, { opacity: 0.65 }),
    );
    zoneParts.push(lineEl(aOut, bOut, PAPER, main * 0.75));
    const along = { x: b.x - a.x, y: b.y - a.y };
    const alongLen = Math.hypot(along.x, along.y) || 1;
    const dir = { x: along.x / alongLen, y: along.y / alongLen };
    const slash = {
      x: (dir.x - dir.y) * Math.SQRT1_2,
      y: (dir.x + dir.y) * Math.SQRT1_2,
    };
    for (const point of [aOut, bOut]) {
      zoneParts.push(
        lineEl(
          add(point, scale(slash, -tickLen / 2)),
          add(point, scale(slash, tickLen / 2)),
          PAPER,
          main * 1.1,
        ),
      );
    }
    const mid = { x: (aOut.x + bOut.x) / 2, y: (aOut.y + bOut.y) / 2 };
    const labelPoint = add(mid, scale(normal, fsDim * 0.95));
    zoneParts.push(
      textEl({
        x: labelPoint.x,
        y: labelPoint.y,
        text: value,
        size: fsDim,
        fill: PAPER,
        anchor: 'middle',
        weight: 500,
        spacing: fsDim * 0.03,
        rotate: rotation,
      }),
    );
  }

  // 12 000 wide along the south edge, 10 400 deep along the east edge.
  dimension(
    plinthSouthWest,
    plinthSouthEast,
    { x: -ISO_COS, y: ISO_SIN },
    '12 000',
    30,
    { x: 0.5, y: -0.866 },
  );
  dimension(
    plinthEastBack,
    plinthSouthEast,
    { x: ISO_COS, y: ISO_SIN },
    '10 400',
    -30,
    { x: -0.5, y: -0.866 },
  );

  // Overall height, taken from the ridge down to the east plinth corner.
  const heightX = plinthEastBack.x + s * 2.2;
  zoneParts.push(
    lineEl(
      { x: ridgeEnd.x, y: ridgeEnd.y },
      { x: heightX + s * 0.6, y: ridgeEnd.y },
      PAPER,
      hair,
      { opacity: 0.65 },
    ),
  );
  zoneParts.push(
    lineEl(
      { x: plinthEastBack.x, y: plinthEastBack.y },
      { x: heightX + s * 0.6, y: plinthEastBack.y },
      PAPER,
      hair,
      { opacity: 0.65 },
    ),
  );
  zoneParts.push(lineEl({ x: heightX, y: ridgeEnd.y }, { x: heightX, y: plinthEastBack.y }, PAPER, main * 0.75));
  for (const y of [ridgeEnd.y, plinthEastBack.y]) {
    zoneParts.push(
      lineEl({ x: heightX - s * 0.55, y }, { x: heightX + s * 0.55, y }, PAPER, main * 1.1),
    );
  }
  zoneParts.push(
    textEl({
      x: heightX + fsDim * 1.0,
      y: (ridgeEnd.y + plinthEastBack.y) / 2,
      text: '8 000',
      size: fsDim,
      fill: PAPER,
      anchor: 'middle',
      weight: 500,
      spacing: fsDim * 0.03,
      rotate: -90,
      fitWidth: Math.max(1, plinthEastBack.y - ridgeEnd.y - fsDim * 1.5),
    }),
  );

  // Leader callouts.
  const dotRadius = clamp(s * 0.15, 0.55, 2.4);
  function leader(anchor: Pt, labelEdgeX: number, labelMidY: number, side: 'left' | 'right'): void {
    const elbowX = side === 'left' ? labelEdgeX + fsCall * 0.9 : labelEdgeX - fsCall * 0.9;
    const endX = side === 'left' ? labelEdgeX + fsCall * 0.25 : labelEdgeX - fsCall * 0.25;
    zoneParts.push(polylineEl([anchor, { x: elbowX, y: labelMidY }, { x: endX, y: labelMidY }], PAPER, hair * 1.05, 0.9));
    zoneParts.push(
      `<circle cx="${round(anchor.x)}" cy="${round(anchor.y)}" r="${round(dotRadius)}" fill="${PAPER}"/>`,
    );
  }

  // Left: terrace levels.
  const fsLabel = fsCall * 0.84;
  const levelLabels: { p: Vec3; text: string }[] = [
    { p: { x: PAV.terrace3.x0, y: PAV.terrace3.y1, z: PAV.terrace3.z1 }, text: 'L3 +4 600' },
    { p: { x: PAV.terrace2.x0, y: PAV.terrace2.y1, z: PAV.terrace2.z1 }, text: 'L2 +3 300' },
    { p: { x: PAV.terrace1.x0, y: PAV.terrace1.y1, z: PAV.terrace1.z1 }, text: 'L1 +2 000' },
  ];
  for (const label of levelLabels) {
    const anchor = proj(label.p);
    const labelRight = anchor.x - fsLabel * 0.8;
    const baseline = anchor.y + fsLabel * 0.32;
    zoneParts.push(
      textEl({
        x: labelRight,
        y: baseline,
        text: label.text,
        size: fsLabel,
        fill: PAPER,
        anchor: 'end',
        weight: 500,
        spacing: fsLabel * 0.03,
        fitWidth: Math.max(1, labelRight - (zone.x + fsTiny * 0.6)),
      }),
    );
    leader(anchor, labelRight, baseline - fsLabel * 0.32, 'left');
  }

  // Right: ridge and columns.
  const ridgeAnchor = proj({ x: 6.3, y: PAV.ridgeY, z: PAV.ridgeZ });
  const ridgeBaseline = ridgeAnchor.y - fsCall * 2.2;
  const ridgeLabelX = Math.max(ridgeAnchor.x + fsCall * 1.6, zone.x + fsCall * 2);
  zoneParts.push(
    textEl({
      x: ridgeLabelX,
      y: ridgeBaseline,
      text: 'RIDGE +8 000',
      size: fsCall,
      fill: PAPER,
      weight: 500,
      spacing: fsCall * 0.03,
      fitWidth: Math.max(1, heightX - ridgeLabelX - fsCall * 0.8),
    }),
  );
  leader(ridgeAnchor, ridgeLabelX, ridgeBaseline - fsCall * 0.32, 'right');

  const columnAnchor = proj({
    x: PAV.columnXs[2] + PAV.columnHalf,
    y: PAV.columnYs[0],
    z: 6.0,
  });
  const columnLabelX = columnAnchor.x + fsCall * 1.5;
  const columnBase1 = columnAnchor.y + fsMeta * 0.55;
  const columnBase2 = columnBase1 + fsMeta * 1.15;
  const columnMax = Math.max(1, heightX - columnLabelX - fsMeta * 0.8);
  zoneParts.push(
    textEl({
      x: columnLabelX,
      y: columnBase1,
      text: 'COLUMN',
      size: fsCall,
      fill: PAPER,
      weight: 500,
      spacing: fsCall * 0.03,
      fitWidth: columnMax,
    }),
  );
  zoneParts.push(
    textEl({
      x: columnLabelX,
      y: columnBase2,
      text: '320 SQ.',
      size: fsMeta,
      fill: PAPER,
      weight: 500,
      spacing: fsMeta * 0.04,
      fitWidth: columnMax,
    }),
  );
  leader(columnAnchor, columnLabelX, columnBase1 - fsCall * 0.32, 'right');

  // North arrow. The model's north is -y, which the iso basis maps to +30°.
  const nr = clamp(Math.min(visual * 0.034, s * 1.5), 6, 26);
  const ncx = zone.x + zoneW * 0.075;
  const ncy = zone.y + zoneH * 0.18;
  const nLabel = Math.max(fsMeta, nr * 0.6);
  zoneParts.push(
    `<circle cx="${round(ncx)}" cy="${round(ncy)}" r="${round(nr)}" fill="none" stroke="${PAPER}" stroke-width="${round(hair * 1.1)}"/>`,
  );
  zoneParts.push(
    `<g transform="rotate(30 ${round(ncx)} ${round(ncy)})">`,
    lineEl({ x: ncx, y: ncy + nr * 0.55 }, { x: ncx, y: ncy - nr * 0.72 }, PAPER, main * 0.9),
    `<path d="M ${round(ncx)} ${round(ncy - nr * 0.98)} L ${round(ncx - nr * 0.26)} ${round(ncy - nr * 0.42)} L ${round(ncx + nr * 0.26)} ${round(ncy - nr * 0.42)} Z" fill="${VERMILION}"/>`,
    lineEl({ x: ncx - nr * 0.28, y: ncy + nr * 0.3 }, { x: ncx + nr * 0.28, y: ncy + nr * 0.3 }, PAPER, hair * 1.05),
    '</g>',
  );
  zoneParts.push(
    textEl({
      x: ncx + 0.5 * (nr + nLabel * 0.95),
      y: ncy - 0.866 * (nr + nLabel * 0.95) + nLabel * 0.35,
      text: 'N',
      size: nLabel,
      fill: VERMILION,
      anchor: 'middle',
      weight: 600,
    }),
  );

  // Registration target: one paper target with a vermilion core.
  zoneParts.push(registrationTarget(targetCX, targetCY, rTarget, PAPER, 'blueprint'));
  zoneParts.push(
    `<circle cx="${round(targetCX)}" cy="${round(targetCY)}" r="${round(rTarget * 0.18)}" fill="${VERMILION}"/>`,
  );

  // Scale bar.
  const metersTarget = zoneW * 0.34;
  let barMeters = 2;
  for (const candidate of [10, 8, 6, 4, 2]) {
    if (candidate * s <= metersTarget) {
      barMeters = candidate;
      break;
    }
  }
  const barSegments = barMeters / 2;
  const barSegLen = (barMeters * s) / barSegments;
  const barX = zone.x + zoneW * 0.032;
  const barY = zone.y + zoneH - zoneH * 0.062;
  const barH = clamp(s * 0.45, 1.6, 8);
  const barTitleY = barY - fsMeta * 2.2;
  const barSq = fsMeta * 0.8;
  zoneParts.push(
    `<rect x="${round(barX)}" y="${round(barTitleY - barSq)}" width="${round(barSq)}" height="${round(barSq)}" fill="${VERMILION}"/>`,
  );
  zoneParts.push(
    textEl({
      x: barX + barSq + fsMeta * 0.5,
      y: barTitleY,
      text: 'SCALE 1:100',
      size: fsMeta,
      fill: PAPER,
      weight: 600,
      spacing: fsMeta * 0.08,
    }),
  );
  for (let index = 0; index < barSegments; index += 1) {
    const x = barX + index * barSegLen;
    zoneParts.push(
      `<rect x="${round(x)}" y="${round(barY)}" width="${round(barSegLen)}" height="${round(barH)}" fill="${index % 2 === 0 ? PAPER : 'none'}" stroke="${PAPER}" stroke-width="${round(hair * 1.05)}"/>`,
    );
  }
  for (let index = 0; index <= barSegments; index += 1) {
    const x = barX + index * barSegLen;
    zoneParts.push(
      lineEl({ x, y: barY - barH * 0.6 }, { x, y: barY + barH * 1.15 }, PAPER, hair * 1.1),
    );
    const value = index * 2;
    zoneParts.push(
      textEl({
        x,
        y: barY - fsMeta * 0.7,
        text: String(value),
        size: fsMeta * 0.9,
        fill: PAPER,
        anchor: 'middle',
        weight: 500,
      }),
    );
  }
  zoneParts.push(
    textEl({
      x: barX + barMeters * s + fsMeta * 0.9,
      y: barY - fsMeta * 0.7,
      text: 'M',
      size: fsMeta * 0.9,
      fill: PAPER,
      anchor: 'start',
      weight: 500,
    }),
  );

  // Tall sheets get a small roof plan beneath the axonometric.
  if (tall) {
    const modelW = PAV.plate.x1 - PAV.plate.x0;
    const modelH = PAV.plate.y1 - PAV.plate.y0;
    const bandTop = zone.y + zoneH * 0.6;
    const bandBottom = barTitleY - fsMeta * 2.2;
    const bandH = Math.max(0, bandBottom - bandTop);
    const reserve = fsMeta * 2.4;
    const planScale = Math.min(
      (zoneW * 0.42) / modelW,
      Math.max(0, (bandH - reserve) / modelH),
    );
    if (planScale > 0.001) {
      const planCx = zone.x + zoneW * 0.62;
      const planLeft = planCx - (modelW * planScale) / 2;
      const planTop = bandTop + reserve + Math.max(0, (bandH - reserve - modelH * planScale) / 2);
      const planModelX = (PAV.plate.x0 + PAV.plate.x1) / 2;
      const planModelY = (PAV.plate.y0 + PAV.plate.y1) / 2;
      const planX = (x: number): number => planCx + (x - planModelX) * planScale;
      const planY = (y: number): number => planTop + modelH * planScale / 2 + (y - planModelY) * planScale;

      const planRect = (
        x0: number,
        y0: number,
        x1: number,
        y1: number,
        stroke: string,
        width: number,
        extra = '',
      ): string =>
        `<rect x="${round(planX(x0))}" y="${round(planY(y0))}" width="${round((x1 - x0) * planScale)}" height="${round((y1 - y0) * planScale)}" fill="none" stroke="${stroke}" stroke-width="${round(width)}"${extra}/>`;

      const planLabelSize = fsMeta;
      const planLabelY = planTop - planLabelSize * 0.8;
      const planSq = planLabelSize * 0.8;
      zoneParts.push(
        `<rect x="${round(planLeft)}" y="${round(planLabelY - planSq)}" width="${round(planSq)}" height="${round(planSq)}" fill="${VERMILION}"/>`,
      );
      zoneParts.push(
        textEl({
          x: planLeft + planSq + planLabelSize * 0.5,
          y: planLabelY,
          text: 'PLAN / TERRACES',
          size: planLabelSize,
          fill: PAPER,
          weight: 600,
          spacing: planLabelSize * 0.08,
          fitWidth: Math.max(1, modelW * planScale - planSq - planLabelSize * 0.5),
        }),
      );

      // Ground apron (dashed), plinth, terraces, and roof envelope.
      zoneParts.push(
        planRect(
          PAV.plate.x0,
          PAV.plate.y0,
          PAV.plate.x1,
          PAV.plate.y1,
          PAPER,
          hair * 0.95,
          ` opacity="0.42" stroke-dasharray="${round(planScale * 0.9)} ${round(planScale * 0.55)}"`,
        ),
      );
      zoneParts.push(planRect(PAV.plinth.x0, PAV.plinth.y0, PAV.plinth.x1, PAV.plinth.y1, PAPER, main * 0.9));
      for (const terrace of [PAV.terrace1, PAV.terrace2, PAV.terrace3]) {
        zoneParts.push(
          planRect(terrace.x0, terrace.y0, terrace.x1, terrace.y1, PAPER, hair * 1.5, ' opacity="0.9"'),
        );
      }
      zoneParts.push(planRect(PAV.roof.x0, PAV.roof.y0, PAV.roof.x1, PAV.roof.y1, PAPER, main * 1.05));
      zoneParts.push(
        lineEl(
          { x: planX(PAV.roof.x0), y: planY(PAV.ridgeY) },
          { x: planX(PAV.roof.x1), y: planY(PAV.ridgeY) },
          VERMILION,
          main * 1.1,
        ),
      );

      // Columns.
      for (const y of PAV.columnYs) {
        for (const x of PAV.columnXs) {
          zoneParts.push(
            `<rect x="${round(planX(x - PAV.columnHalf))}" y="${round(planY(y - PAV.columnHalf))}" width="${round(PAV.columnHalf * 2 * planScale)}" height="${round(PAV.columnHalf * 2 * planScale)}" fill="${PAPER}"/>`,
          );
        }
      }

      // Stair treads and their footprints.
      const planStepLines: [number, number, number, number][] = [];
      const southStair = (
        span: { x0: number; x1: number },
        yFace: number,
        run: number,
        steps: number,
      ): void => {
        planStepLines.push([span.x0, yFace, span.x0, yFace + run], [span.x1, yFace, span.x1, yFace + run]);
        for (let index = 1; index < steps; index += 1) {
          planStepLines.push([span.x0, yFace + (run * index) / steps, span.x1, yFace + (run * index) / steps]);
        }
      };
      const eastStair = (xFace: number, y0: number, y1: number, run: number, steps: number): void => {
        planStepLines.push([xFace, y0, xFace + run, y0], [xFace, y1, xFace + run, y1]);
        for (let index = 1; index < steps; index += 1) {
          planStepLines.push([xFace + (run * index) / steps, y0, xFace + (run * index) / steps, y1]);
        }
      };
      southStair({ x0: 4.4, x1: 7.6 }, PAV.terrace1.y1, 1.0, 6);
      eastStair(PAV.terrace2.x1, 3.6, 6.0, 1.0, 5);
      southStair({ x0: 4.8, x1: 7.2 }, PAV.terrace3.y1, 1.0, 5);
      for (const [x0, y0, x1, y1] of planStepLines) {
        zoneParts.push(
          lineEl(
            { x: planX(x0), y: planY(y0) },
            { x: planX(x1), y: planY(y1) },
            PAPER,
            hair * 1.0,
            { opacity: 0.65 },
          ),
        );
      }
    }
  }

  // ------------------------------------------------------------------ body
  const body = [
    `<rect x="0" y="0" width="${round(w)}" height="${round(h)}" fill="url(#${gridId})"/>`,
    zoneParts.join(''),
    titleParts.join(''),
    frameParts.join(''),
  ].join('');

  return svgDocument(board, body, { defs, background: COBALT });
}
