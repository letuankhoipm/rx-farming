import { CropDataEntry } from './model/types';
import cropsData from './data/crops.json';

export * from './config/environment.config';
export * from './config/game-map.config';
export * from './config/pest.config';
export * from './config/planting.config';
export * from './config/season.config';
export * from './config/weather.config';
export * from './events/planting-events';
export * from './land/land.types';
export * from './land/map-layout';
export * from './land/plot-block.service';
export * from './logic/calendar-date';
export * from './crops/crop-prototype';
export * from './crops/crop-registry';
export * from './logic/environment.service';
export * from './crops/fruit-set';
export * from './crops/visual-kind';
export * from './logic/growth.service';
export * from './logic/planting.service';
export * from './logic/watering.service';
export * from './land/plot-grid';
export * from './model/tree-visual';
export * from './model/types';
export * from './persistence/planting-save';
export * from './pests/pest.service';
export * from './fertilizer/fertilizer';
export * from './fertilizer/fertilizer.service';
export * from './ports/in-memory';
export * from './ports/ports';
export * from './season/in-memory-calendar';
export * from './season/season-date';
export * from './season/season-manager';
export * from './weather/storm-cover.service';
export * from './weather/storm.service';

/** Default crops from `data/crops.json` (prototype-based entries are resolved by `CropRegistry`); adding a crop only needs a data change. */
export const DEFAULT_CROPS: readonly CropDataEntry[] = cropsData;
