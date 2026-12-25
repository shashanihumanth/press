import type { Format, FormatKey } from '../art/types';

export const CUSTOM_MIN = 100;
export const CUSTOM_MAX = 1200;
export const CUSTOM_DEFAULT = { width: 500, height: 700 } as const;

export const ISO_ARTBOARD = { width: 297, height: 420 } as const;

const ISO_FORMATS: Record<'a3' | 'a2' | 'b1', Omit<Format, 'isCustom'>> = {
  a3: { key: 'a3', label: 'A3', width: 297, height: 420, scale: 0.82 },
  a2: { key: 'a2', label: 'A2', width: 420, height: 594, scale: 0.91 },
  b1: { key: 'b1', label: 'B1', width: 707, height: 1000, scale: 1 },
};

export const FORMAT_KEYS: readonly FormatKey[] = ['a3', 'a2', 'b1', 'custom'];

export interface CustomSize {
  width: number;
  height: number;
}

export function isIsoFormat(key: FormatKey): key is 'a3' | 'a2' | 'b1' {
  return key !== 'custom';
}

export function formatFor(key: FormatKey, custom: CustomSize = CUSTOM_DEFAULT): Format {
  if (key === 'custom') {
    return {
      key: 'custom',
      label: 'Custom',
      width: custom.width,
      height: custom.height,
      scale: 1,
      isCustom: true,
    };
  }
  return { ...ISO_FORMATS[key], isCustom: false };
}

export function clampCustom(value: number): number {
  return Math.min(CUSTOM_MAX, Math.max(CUSTOM_MIN, Math.round(value)));
}

export function formatDimensions(format: Pick<Format, 'width' | 'height'>): string {
  return `${format.width} × ${format.height} mm`;
}

export function formatReadout(format: Format): string {
  return `FORMAT ${format.label.toUpperCase()} · ${format.width} × ${format.height} MM`;
}

export function formatRatio(format: Pick<Format, 'width' | 'height'>): number {
  return format.width / format.height;
}

export interface ParsedDimension {
  value: number | null;
  valid: boolean;
  error: string | null;
}

/** Parses one custom side, keeping the last valid value on bad input. */
export function parseDimension(raw: string, side: 'Width' | 'Height'): ParsedDimension {
  const trimmed = raw.trim();
  if (trimmed === '') {
    return { value: null, valid: false, error: `${side} is required.` };
  }
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) {
    return { value: null, valid: false, error: `${side} must be a number.` };
  }
  if (parsed < CUSTOM_MIN || parsed > CUSTOM_MAX) {
    return {
      value: null,
      valid: false,
      error: `${side} must be between ${CUSTOM_MIN} and ${CUSTOM_MAX} mm.`,
    };
  }
  if (!Number.isInteger(parsed)) {
    return { value: null, valid: false, error: `${side} must be a whole number of millimetres.` };
  }
  return { value: parsed, valid: true, error: null };
}

/** Logical artboard for a format: ISO formats share one canonical board. */
export function artboardFor(format: Format): { width: number; height: number } {
  if (format.isCustom) return { width: format.width, height: format.height };
  return { ...ISO_ARTBOARD };
}
