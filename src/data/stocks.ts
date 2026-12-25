export type StockId = 'cotton-rag' | 'uncoated-natural' | 'recycled-kraft' | 'newsprint';

export interface Stock {
  id: StockId;
  name: string;
  weight: string;
  character: string;
  finish: string;
  bestFor: string;
}

export const STOCKS: readonly Stock[] = [
  {
    id: 'cotton-rag',
    name: 'Cotton Rag',
    weight: '320gsm',
    character: 'Soft tooth, warm white, 100% cotton',
    finish: 'Matte, deckle-friendly',
    bestFor: 'Fine-art editions and exhibition posters',
  },
  {
    id: 'uncoated-natural',
    name: 'Uncoated Natural',
    weight: '250gsm',
    character: 'Warm ivory, fine tooth, uncoated',
    finish: 'Dry and tactile',
    bestFor: 'Typographic posters and overprint',
  },
  {
    id: 'recycled-kraft',
    name: 'Recycled Kraft',
    weight: '300gsm',
    character: 'Fibrous, speckled, warm brown',
    finish: 'Rough and absorbent',
    bestFor: 'Book arts and poster editions with grit',
  },
  {
    id: 'newsprint',
    name: 'Newsprint',
    weight: '90gsm',
    character: 'Cool grey, light, absorbent',
    finish: 'Smooth and economical',
    bestFor: 'Broadsides and editioned ephemera',
  },
];
