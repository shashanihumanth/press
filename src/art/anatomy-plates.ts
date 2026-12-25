import type { Artboard } from './types';
import {
  CYAN,
  INK,
  MAGENTA,
  MONO_FONT,
  DISPLAY_FONT,
  YELLOW,
  round,
} from './svg.ts';

export type PlateKey = 'cyan' | 'magenta' | 'yellow' | 'key';
export const ANATOMY_PLATE_ORDER: readonly PlateKey[] = ['yellow', 'cyan', 'magenta', 'key'];

export interface AnatomyPlates {
  cyan: string;
  magenta: string;
  yellow: string;
  key: string;
}

type PlateItem = { plate: PlateKey; markup: string };

const BASE_WIDTH = 300;
const BASE_HEIGHT = 400;

function plateSvg(board: Artboard, markup: string): string {
  const width = Math.max(1, board.width);
  const height = Math.max(1, board.height);
  const scaleX = width / BASE_WIDTH;
  const scaleY = height / BASE_HEIGHT;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${round(width)} ${round(height)}" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" role="presentation" focusable="false" aria-hidden="true"><g transform="scale(${round(scaleX)} ${round(scaleY)})">${markup}</g></svg>`;
}

/**
 * A single geometry description drives four separable process-colour plates.
 * Registered, the multiply-blended layers reconstruct one print exactly; the
 * anatomy module mounts each string into its own full-art layer.
 */
export function renderAnatomyPlates(
  board: Artboard = { width: BASE_WIDTH, height: BASE_HEIGHT },
): AnatomyPlates {
  const items: PlateItem[] = [
    // Yellow: the warm ground shapes.
    { plate: 'yellow', markup: `<circle cx="196" cy="146" r="98" fill="${YELLOW}"/>` },
    {
      plate: 'yellow',
      markup: `<rect x="22" y="298" width="256" height="34" fill="${YELLOW}"/><rect x="42" y="54" width="18" height="236" fill="${YELLOW}"/>`,
    },
    // Cyan: the cool mass and an arc.
    { plate: 'cyan', markup: `<circle cx="108" cy="214" r="86" fill="${CYAN}"/>` },
    {
      plate: 'cyan',
      markup: `<path d="M 182 58 H 262 V 128 A 80 80 0 0 1 182 58 Z" fill="${CYAN}"/><path d="M 44 332 A 118 118 0 0 0 256 332" fill="none" stroke="${CYAN}" stroke-width="14"/>`,
    },
    // Magenta: the diagonal and counter-shapes.
    {
      plate: 'magenta',
      markup: `<rect x="-60" y="178" width="420" height="38" fill="${MAGENTA}" transform="rotate(-34 150 200)"/>`,
    },
    {
      plate: 'magenta',
      markup: `<circle cx="238" cy="296" r="46" fill="${MAGENTA}"/><path d="M 34 62 L 102 62 L 68 122 Z" fill="${MAGENTA}"/>`,
    },
    // Key: frame, letterform, and the printer's particulars.
    {
      plate: 'key',
      markup: `<rect x="16" y="16" width="268" height="368" fill="none" stroke="${INK}" stroke-width="1.4"/>
        <rect x="24" y="24" width="252" height="352" fill="none" stroke="${INK}" stroke-width="0.5" opacity="0.55"/>`,
    },
    {
      plate: 'key',
      markup: `<text x="30" y="372" font-family="${DISPLAY_FONT}" font-size="250" font-style="italic" fill="${INK}">P</text>`,
    },
    {
      plate: 'key',
      markup: `<text x="34" y="42" font-family="${MONO_FONT}" font-size="7.2" letter-spacing="1" fill="${INK}">PROCESS SPECIMEN / 04 PLATES</text>
        <text x="266" y="42" text-anchor="end" font-family="${MONO_FONT}" font-size="7.2" letter-spacing="1" fill="${INK}">320 GSM COTTON</text>
        <text x="34" y="386" font-family="${MONO_FONT}" font-size="6.4" letter-spacing="1.2" fill="${INK}">CYAN · MAGENTA · YELLOW · KEY</text>`,
    },
    {
      plate: 'key',
      markup: `<g fill="none" stroke="${INK}" stroke-width="0.9">
          <circle cx="247" cy="72" r="12"/><circle cx="247" cy="72" r="4"/>
          <path d="M 229 72 H 241 M 253 72 H 265 M 247 54 V 66 M 247 78 V 90"/>
        </g>
        `,
    },
  ];

  const byPlate = new Map<PlateKey, string[]>();
  for (const item of items) {
    const list = byPlate.get(item.plate) ?? [];
    list.push(item.markup);
    byPlate.set(item.plate, list);
  }

  const plates: AnatomyPlates = {
    cyan: plateSvg(board, (byPlate.get('cyan') ?? []).join('')),
    magenta: plateSvg(board, (byPlate.get('magenta') ?? []).join('')),
    yellow: plateSvg(board, (byPlate.get('yellow') ?? []).join('')),
    key: plateSvg(board, (byPlate.get('key') ?? []).join('')),
  };

  return plates;
}
