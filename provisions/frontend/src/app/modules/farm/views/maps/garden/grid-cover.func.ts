import { RenderConfigValues } from '@render/config/render.config';

/** Smallest grid (in tiles) that, centred at the default zoom, hides the background behind it in a view of this size (px). */
export function gridToCover(
  view: { width: number; height: number },
  { viewMode, tileSize, isoSquash, defaultZoom }: Pick<RenderConfigValues, 'viewMode' | 'tileSize' | 'isoSquash' | 'defaultZoom'>,
): { width: number; height: number } {
  const tile = tileSize * defaultZoom;
  if (viewMode === 'flat') return { width: Math.max(1, Math.ceil(view.width / tile)), height: Math.max(1, Math.ceil(view.height / tile)) };
  // An n × n grid is a diamond with half-diagonals n * tile and n * tile * squash; the view's corners must lie inside it.
  const side = Math.max(1, Math.ceil((view.width / 2 + view.height / 2 / isoSquash) / tile));
  return { width: side, height: side };
}
