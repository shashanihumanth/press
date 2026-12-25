import './styles/tokens.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/sections.css';
import './styles/motion.css';

import { generalInquiry, stockSamplesInquiry } from './lib/inquiry';
import { initAnatomy } from './modules/anatomy';
import { initHero } from './modules/hero';
import {
  MOTION_ENABLED,
  enableMotionStyles,
  refreshScrollOnFontsReady,
} from './modules/motion';
import { initShowcase } from './modules/showcase';
import { SITE } from './site-config';

function wireInquiryLinks(): void {
  const general = generalInquiry();
  const stockSamples = stockSamplesInquiry();

  for (const link of document.querySelectorAll<HTMLAnchorElement>('a[data-inquiry="general"]')) {
    link.href = general.href;
  }
  for (const link of document.querySelectorAll<HTMLAnchorElement>('a[data-inquiry="stock-samples"]')) {
    link.href = stockSamples.href;
  }
  for (const link of document.querySelectorAll<HTMLAnchorElement>('a[data-inquiry="email"]')) {
    link.href = `mailto:${SITE.email}`;
    link.textContent = SITE.email;
  }
}

function init(): void {
  enableMotionStyles();
  wireInquiryLinks();

  // Build the cards and mounted art before measuring the page for ScrollTrigger.
  initShowcase();
  initAnatomy();
  initHero();

  if (MOTION_ENABLED) {
    void refreshScrollOnFontsReady();
  }
}

init();
