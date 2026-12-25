export const SITE = {
  name: 'Press',
  email: 'studio@press.example',
  nav: [
    { label: 'Process', href: '#process' },
    { label: 'Posters', href: '#posters' },
    { label: 'Stocks', href: '#stocks' },
    { label: 'Inquire', href: '#inquire' },
  ],
  subjects: {
    general: 'Project inquiry',
    poster: (title: string) => `Print inquiry: ${title}`,
    stockSamples: 'Stock samples request',
  },
} as const;
