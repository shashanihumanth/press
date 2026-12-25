import type { FilterCategory, Poster, PosterId } from '../art/types';

export const FILTER_CATEGORIES: readonly FilterCategory[] = [
  'All',
  'Exhibition',
  'Typographic',
  'Botanical',
  'Architectural',
  'Concert',
];

export const POSTERS: readonly Poster[] = [
  {
    id: 'counterform',
    title: 'Counterform',
    category: 'Exhibition',
    description:
      'Interlocking arcs and quarter rounds plotted on a Swiss grid. A Bauhaus exhibition bill in three inks, stacked heavy and set off the baseline.',
    paper: 'Cotton Rag 320gsm',
    inkPasses: 3,
    finish: 'Deckled edge',
    turnaround: '5 working days',
  },
  {
    id: 'herbarium',
    title: 'Herbarium No. 7',
    category: 'Botanical',
    description:
      'A woodcut botanical study: seeded stems, leaf silhouettes, and stippled halftone shadow cut into four passes.',
    paper: 'Uncoated Natural 250gsm',
    inkPasses: 4,
    finish: 'Hand-torn edge',
    turnaround: '7 working days',
  },
  {
    id: 'section-04',
    title: 'Section 04: Terrain',
    category: 'Architectural',
    description:
      'An isometric survey of a terraced pavilion, drawn as a cobalt blueprint with dimension callouts and registration marks.',
    paper: 'Cotton Rag 320gsm',
    inkPasses: 3,
    finish: 'Trimmed',
    turnaround: '6 working days',
  },
  {
    id: 'form-is-a-decision',
    title: 'Form Is a Decision',
    category: 'Typographic',
    description:
      'Oversized letterforms stacked on a skewed baseline. Three inks overprint at multiply, each word a commitment.',
    paper: 'Uncoated Natural 250gsm',
    inkPasses: 3,
    finish: 'Trimmed',
    turnaround: '5 working days',
  },
  {
    id: 'night-signal',
    title: 'Night Signal',
    category: 'Concert',
    description:
      'A jazz bill drawn in light: algorithmic Lissajous curves and concentric acoustic waveforms drift over an ink ground.',
    paper: 'Cotton Rag 320gsm',
    inkPasses: 4,
    finish: 'Deckled edge',
    turnaround: '6 working days',
  },
  {
    id: 'contour-study',
    title: 'Contour Study 03',
    category: 'Architectural',
    description:
      'A topographic survey computed from a deterministic scalar field, with indexed contours and spot-colour accents.',
    paper: 'Recycled Kraft 300gsm',
    inkPasses: 2,
    finish: 'Trimmed',
    turnaround: '4 working days',
  },
];

export function posterById(id: PosterId): Poster {
  const poster = POSTERS.find((entry) => entry.id === id);
  if (!poster) throw new Error(`Unknown poster: ${id}`);
  return poster;
}

export function countForCategory(category: FilterCategory): number {
  if (category === 'All') return POSTERS.length;
  return POSTERS.filter((poster) => poster.category === category).length;
}
