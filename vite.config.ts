import { defineConfig, type Plugin } from 'vite';
import { ANATOMY_PLATE_ORDER, renderAnatomyPlates } from './src/art/anatomy-plates.ts';
import { renderPressMachine } from './src/art/press-machine.ts';
import {
  CUSTOM_DEFAULT,
  CUSTOM_MAX,
  CUSTOM_MIN,
  formatFor,
  formatReadout,
} from './src/lib/formats.ts';
import { SITE } from './src/site-config.ts';

function navMarkup(): { primary: string; footer: string } {
  const primaryLinks = SITE.nav
    .map((item) => {
      const modifier =
        item.label === 'Process'
          ? ' site-nav__link--process'
          : item.label === 'Stocks'
            ? ' site-nav__link--stocks'
            : '';
      return `<a class="site-nav__link${modifier}" href="${item.href}">${item.label}</a>`;
    })
    .join('\n          ');
  const footerLinks = SITE.nav
    .map((item) => `<a href="${item.href}">${item.label}</a>`)
    .join('\n              ');

  return {
    primary: `<nav class="site-nav" aria-label="Primary">\n          ${primaryLinks}\n        </nav>`,
    footer: `<nav class="footer__nav" aria-label="Footer">\n              ${footerLinks}\n            </nav>`,
  };
}

/**
 * Injects the static press frame, the finished anatomy print, and the shared
 * site configuration into index.html at build/dev time. The page is complete
 * without JavaScript; runtime modules then take over the same hosts.
 */
function pressStaticContent(): Plugin {
  return {
    name: 'press-static-content',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const plates = renderAnatomyPlates({ width: 300, height: 400 });
        const platesMarkup = ANATOMY_PLATE_ORDER.map(
          (key) =>
            `<div class="anatomy-plate anatomy-plate--${key}" data-plate="${key}" aria-hidden="true">${plates[key]}</div>`,
        ).join('\n                    ');
        const nav = navMarkup();
        const a3Readout = formatReadout(formatFor('a3'));

        return html
          .replaceAll('__PRESS_SITE_NAME__', SITE.name)
          .replaceAll('__PRESS_EMAIL__', SITE.email)
          .replaceAll('__PRESS_CUSTOM_MIN__', String(CUSTOM_MIN))
          .replaceAll('__PRESS_CUSTOM_MAX__', String(CUSTOM_MAX))
          .replaceAll('__PRESS_CUSTOM_WIDTH__', String(CUSTOM_DEFAULT.width))
          .replaceAll('__PRESS_CUSTOM_HEIGHT__', String(CUSTOM_DEFAULT.height))
          .replaceAll('__PRESS_FORMAT_READOUT__', a3Readout)
          .replace('<!--press-nav-primary-->', nav.primary)
          .replace('<!--press-nav-footer-->', nav.footer)
          .replace('<!--press-hero-art-->', renderPressMachine())
          .replace('<!--press-anatomy-plates-->', platesMarkup);
      },
    },
  };
}

export default defineConfig({
  plugins: [pressStaticContent()],
  build: {
    target: 'es2022',
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
    strictPort: true,
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
});
