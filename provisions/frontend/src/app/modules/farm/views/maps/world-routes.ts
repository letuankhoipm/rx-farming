import { Routes } from '@angular/router';
import { GameModeId } from '@state/index';

/** Address of the world map, under the game route of a mode. */
export const WORLD_MAP_PATH = 'map';

/** Address of each region's screen; the farming land is the garden, the page of the game route itself. */
export const REGION_PATHS: Readonly<Record<string, string>> = { farm: '', pond: 'pond', 'sea-bay': 'sea-bay', offshore: 'offshore' };

/** The absolute address of a screen of the game: `/game/<mode>/<path>`. */
export function gameUrl(mode: GameModeId, path: string): string {
  return path ? `/game/${mode}/${path}` : `/game/${mode}`;
}

/**
 * The world map and the water regions, each a module of its own, loaded when first opened. A game route adds them next
 * to its garden page (`MyLandModule`, `DemoFarmModule`), so they run under its layout and share its game.
 */
export const WORLD_ROUTES: Routes = [
  { path: WORLD_MAP_PATH, loadChildren: () => import('./world-map/world-map.module').then((mod) => mod.WorldMapModule) },
  { path: 'pond', loadChildren: () => import('./pond/pond.module').then((mod) => mod.PondModule) },
  { path: 'sea-bay', loadChildren: () => import('./sea-bay/sea-bay.module').then((mod) => mod.SeaBayModule) },
  { path: 'offshore', loadChildren: () => import('./offshore/offshore.module').then((mod) => mod.OffshoreModule) },
];
