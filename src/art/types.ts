export interface Artboard {
  width: number;
  height: number;
}

export interface ArtHandle {
  destroy(): void;
}

export interface ArtOptions {
  /** Shared preference detected once by src/modules/motion.ts. */
  reducedMotion: boolean;
}

export type ArtGenerator = (
  host: HTMLElement,
  artboard: Artboard,
  options: ArtOptions,
) => ArtHandle;

export type FormatKey = 'a3' | 'a2' | 'b1' | 'custom';

export interface Format {
  key: FormatKey;
  label: string;
  /** Logical sheet width in millimetres. */
  width: number;
  /** Logical sheet height in millimetres. */
  height: number;
  /** How much of the mount's usable fit the sheet occupies. */
  scale: number;
  isCustom: boolean;
}

export type PosterCategory =
  | 'Exhibition'
  | 'Typographic'
  | 'Botanical'
  | 'Architectural'
  | 'Concert';

export type FilterCategory = 'All' | PosterCategory;

export type PosterId =
  | 'counterform'
  | 'herbarium'
  | 'section-04'
  | 'form-is-a-decision'
  | 'night-signal'
  | 'contour-study';

export interface Poster {
  id: PosterId;
  title: string;
  category: PosterCategory;
  description: string;
  paper: string;
  inkPasses: number;
  finish: string;
  turnaround: string;
}
