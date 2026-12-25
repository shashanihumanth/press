import type { Format, Poster } from '../art/types';
import { STOCKS } from '../data/stocks';
import { SITE } from '../site-config';
import { formatDimensions } from './formats';

export interface InquiryLink {
  subject: string;
  body: string;
  href: string;
}

function mailto(subject: string, body: string): InquiryLink {
  const href = `mailto:${SITE.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  return { subject, body, href };
}

export function generalInquiry(): InquiryLink {
  return mailto(
    SITE.subjects.general,
    [
      'Hello Press,',
      '',
      "I'd like to start an inquiry.",
      '',
      'Format:',
      'Stock:',
      'Quantity:',
      'Date needed:',
      '',
      "Tell us the format, the stock, and the date. We'll handle the registration.",
    ].join('\n'),
  );
}

export function posterInquiry(poster: Poster, format: Format): InquiryLink {
  const dimensions = formatDimensions(format);
  return mailto(
    SITE.subjects.poster(poster.title),
    [
      `Poster: ${poster.title}`,
      `Category: ${poster.category}`,
      '',
      `Format: ${format.label}`,
      `Dimensions: ${dimensions}`,
      `Paper: ${poster.paper}`,
      `Ink passes: ${poster.inkPasses}`,
      `Finish: ${poster.finish}`,
      `Turnaround: ${poster.turnaround}`,
      '',
      `Hello Press, I'd like to inquire about ${poster.title} at ${format.label} (${dimensions}).`,
    ].join('\n'),
  );
}

export function stockSamplesInquiry(): InquiryLink {
  return mailto(
    SITE.subjects.stockSamples,
    [
      'Hello Press,',
      '',
      "I'd like to request stock samples.",
      '',
      'Stocks:',
      ...STOCKS.map((stock) => `- ${stock.name}, ${stock.weight}`),
      '',
      'Please let me know where to send them.',
    ].join('\n'),
  );
}

export function emailLink(): InquiryLink {
  return mailto(SITE.subjects.general, generalInquiry().body);
}
