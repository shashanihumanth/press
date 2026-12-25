import type { ArtGenerator, ArtHandle, ArtOptions, Artboard, PosterId } from './types';
import { renderCounterform } from './bauhaus';
import { renderHerbarium } from './botanical';
import { renderBlueprint } from './blueprint';
import { renderManifesto } from './manifesto';
import { mountNightSignal } from './soundwave';
import { renderContourStudy } from './topographic';

function svgGenerator(render: (board: Artboard) => string): ArtGenerator {
  return (host, artboard): ArtHandle => {
    host.innerHTML = render(artboard);
    return {
      destroy() {
        host.replaceChildren();
      },
    };
  };
}

const GENERATORS: Record<PosterId, ArtGenerator> = {
  counterform: svgGenerator(renderCounterform),
  herbarium: svgGenerator(renderHerbarium),
  'section-04': svgGenerator(renderBlueprint),
  'form-is-a-decision': svgGenerator(renderManifesto),
  'night-signal': mountNightSignal,
  'contour-study': svgGenerator(renderContourStudy),
};

export function mountPosterArt(
  id: PosterId,
  host: HTMLElement,
  artboard: Artboard,
  options: ArtOptions,
): ArtHandle {
  return GENERATORS[id](host, artboard, options);
}
