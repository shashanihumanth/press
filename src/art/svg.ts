import type { Artboard } from './types';

export const PAPER = '#F4F1EA';
export const PAPER_DEEP = '#E8E3D8';
export const INK = '#141413';
export const VERMILION = '#D94B2B';
export const COBALT = '#1F4E79';
export const CYAN = '#00A3C7';
export const MAGENTA = '#D5006D';
export const YELLOW = '#F2C200';
export const KRAFT = '#C9AE86';

export const DISPLAY_FONT = "'Instrument Serif', Georgia, 'Times New Roman', serif";
export const BODY_FONT = "'Inter Variable', Inter, system-ui, sans-serif";
export const MONO_FONT = "'JetBrains Mono Variable', 'JetBrains Mono', ui-monospace, monospace";

let uidCounter = 0;

/** A document-unique prefix so inline defs never collide across mounts. */
export function nextUid(prefix = 'art'): string {
  uidCounter += 1;
  return `${prefix}${uidCounter}`;
}

export function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export interface SvgOptions {
  defs?: string;
  /** Ground colour of the sheet. Each poster paints edge to edge. */
  background?: string;
  /** Extra attributes for the root element. */
  attrs?: string;
}

/**
 * Wraps poster body markup in a root SVG that fills its host. The viewBox uses
 * logical millimetre units, so every composition is proportional.
 */
export function svgDocument(board: Artboard, body: string, options: SvgOptions = {}): string {
  const width = Math.max(1, board.width);
  const height = Math.max(1, board.height);
  const background = options.background ?? PAPER;
  const defs = options.defs ? `<defs>${options.defs}</defs>` : '';
  const attrs = options.attrs ? ` ${options.attrs}` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${round(width)} ${round(height)}" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" role="presentation" focusable="false" aria-hidden="true"${attrs}>${defs}<rect x="0" y="0" width="${round(width)}" height="${round(height)}" fill="${background}"/>${body}</svg>`;
}

export function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/** A small inline registration target, used across poster compositions. */
export function registrationTarget(cx: number, cy: number, radius: number, color: string, key = ''): string {
  const stroke = Math.max(0.35, radius * 0.09);
  return `<g data-part="registration${key ? `-${key}` : ''}" fill="none" stroke="${color}" stroke-width="${round(stroke)}">
    <circle cx="${round(cx)}" cy="${round(cy)}" r="${round(radius)}"/>
    <circle cx="${round(cx)}" cy="${round(cy)}" r="${round(radius * 0.34)}"/>
    <line x1="${round(cx - radius * 1.5)}" y1="${round(cy)}" x2="${round(cx + radius * 1.5)}" y2="${round(cy)}"/>
    <line x1="${round(cx)}" y1="${round(cy - radius * 1.5)}" x2="${round(cx)}" y2="${round(cy + radius * 1.5)}"/>
  </g>`;
}

/** A tiny crop-mark pair for poster corners. */
export function cropMark(x: number, y: number, size: number, color: string): string {
  const stroke = Math.max(0.3, size * 0.08);
  return `<path d="M ${round(x)} ${round(y + size)} V ${round(y)} H ${round(x + size)}" fill="none" stroke="${color}" stroke-width="${round(stroke)}"/>`;
}
