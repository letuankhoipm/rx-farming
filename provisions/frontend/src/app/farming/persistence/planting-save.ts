import { STORM_WEATHER, StormConfig } from '../config/weather.config';
import { PlotBlockSave } from '../land/land.types';
import { CropRegistry } from '../logic/crop-registry';
import { PlotGrid } from '../model/plot-grid';
import { bloomColorCount } from '../model/tree-visual';
import { isFertilizerEffect } from '../fertilizer/fertilizer';
import { CropFertilizer, CropInstance, DoomedCrop, hasSoil, Plot, SEASONS, SeasonState, StormState, TileState, WEATHERS, WeatherState } from '../model/types';

export const PLANTING_SAVE_VERSION = 4;

export interface PlantingSaveData {
  version: number;
  /** Only non-default plots are stored. */
  plots: Plot[];
  /** Since version 2. */
  weather?: WeatherState;
  /** Since version 3. */
  season?: SeasonState;
  /**
   * Since version 4: the unlocked blocks of land. Give it to `PlotBlockService.restore` before `load`, so that plots on
   * land that is locked are cleared.
   */
  blocks?: PlotBlockSave;
}

export interface SaveLogger {
  warn(message: string): void;
  error(message: string): void;
}

export interface LoadReport {
  /** One entry per repair that was applied. */
  repairs: string[];
  /** For `EnvironmentService.restoreWeather`; `null` when the save has no usable weather, so the current one stays. */
  weather: WeatherState | null;
  /** For `SeasonManager.restore`, before the weather is restored; `null` when the save has no usable date. */
  season: SeasonState | null;
}

const TILE_STATES: readonly TileState[] = ['untilled', 'tilled', 'planted'];

/**
 * Brings an older save to the current version. Version 1 had no weather, version 2 no date and version 3 no blocks of
 * land; all are optional, so only the number changes.
 */
export function migrate(data: PlantingSaveData): PlantingSaveData {
  return data.version === PLANTING_SAVE_VERSION ? data : { ...data, version: PLANTING_SAVE_VERSION };
}

export function serialize(grid: PlotGrid, weather?: WeatherState, season?: SeasonState, blocks?: PlotBlockSave): PlantingSaveData {
  const plots = grid.plots.filter((p) => p.state !== 'untilled' || p.watered || p.crop !== null);
  return JSON.parse(JSON.stringify({ version: PLANTING_SAVE_VERSION, plots, weather, season, blocks })) as PlantingSaveData;
}

/**
 * Rebuilds `grid` from a save blob. Invalid data is repaired by clearing the offending crop (never throws on
 * bad plot data); a blob that is not a save at all, or has a newer version, throws.
 */
export function load(
  data: unknown,
  grid: PlotGrid,
  registry: CropRegistry,
  logger: SaveLogger = console,
): LoadReport {
  const save = readBlob(data);
  const report: LoadReport = { repairs: [], weather: null, season: null };
  const repair = (log: (m: string) => void, message: string) => {
    report.repairs.push(message);
    log.call(logger, message);
  };

  grid.reset();
  for (const saved of save.plots) {
    const plot = grid.get(saved?.x, saved?.y);
    if (!plot) {
      repair(logger.error, `Skipped plot outside the grid: (${saved?.x}, ${saved?.y})`);
      continue;
    }
    const at = `(${plot.x}, ${plot.y})`;
    // An ornamental on grass may stand outside the land that can be tilled; its plot keeps no soil.
    const onGrass = saved.state === 'planted' && saved.crop?.onGrass === true && registry.get(saved.crop.cropId)?.ornamental === true;
    if (saved.state !== 'untilled' && !(onGrass ? grid.isPlaceable(plot.x, plot.y) : grid.isTillable(plot.x, plot.y))) {
      repair(logger.error, `Plot ${at} is on land that is locked; cleared`);
      continue;
    }

    plot.state = TILE_STATES.includes(saved.state) ? saved.state : 'untilled';
    if (plot.state !== saved.state) repair(logger.error, `Plot ${at} has invalid state "${saved.state}"; reset to untilled`);
    plot.watered = saved.watered === true;

    if (saved.crop === null || saved.crop === undefined) {
      if (plot.state === 'planted') {
        plot.state = 'tilled';
        repair(logger.error, `Plot ${at} was planted without a crop; reset to tilled`);
      }
    } else if (plot.state !== 'planted') {
      repair(logger.error, `Plot ${at} has a crop but is ${plot.state}; crop cleared`);
    } else {
      const problem = cropProblem(saved.crop, registry);
      if (problem) {
        plot.state = onGrass ? 'untilled' : 'tilled';
        repair(problem.severity === 'warn' ? logger.warn : logger.error, `Plot ${at}: ${problem.message}; crop cleared`);
      } else {
        plot.crop = { ...saved.crop };
        if (plot.crop.onGrass !== undefined && !onGrass) {
          // Only an ornamental stands on grass; any other crop is on the soil of its plot.
          delete plot.crop.onGrass;
          repair(logger.warn, `Plot ${at}: onGrass is only for ornamentals; the crop stays on soil`);
        }
        const fruitCount: unknown = plot.crop.fruitCount;
        if (fruitCount !== undefined && !(Number.isInteger(fruitCount) && (fruitCount as number) >= 0)) {
          // Only the fruit set is wrong: drop it and let growth roll it again.
          delete plot.crop.fruitCount;
          repair(logger.warn, `Plot ${at}: invalid fruitCount ${JSON.stringify(fruitCount)}; it will be rolled again`);
        }
        const pestDays: unknown = plot.crop.pestDays;
        if (pestDays !== undefined && !isCount(pestDays, 0)) {
          delete plot.crop.pestDays;
          repair(logger.warn, `Plot ${at}: invalid pestDays ${JSON.stringify(pestDays)}; pests removed`);
        }
        const fertilizer: unknown = plot.crop.fertilizer;
        if (fertilizer !== undefined && !isCropFertilizer(fertilizer)) {
          delete plot.crop.fertilizer;
          repair(logger.warn, `Plot ${at}: invalid fertilizer ${JSON.stringify(fertilizer)}; fertilizer removed`);
        }
        const colorIndex: unknown = plot.crop.colorIndex;
        if (colorIndex !== undefined && !(Number.isInteger(colorIndex) && (colorIndex as number) >= 0 && (colorIndex as number) < bloomColorCount(registry.get(plot.crop.cropId)?.visual))) {
          // Only the colour is wrong: the plant keeps the species' own.
          delete plot.crop.colorIndex;
          repair(logger.warn, `Plot ${at}: invalid colorIndex ${JSON.stringify(colorIndex)}; the plant takes its own colour`);
        }
      }
    }

    if (!hasSoil(plot)) plot.watered = false;
  }

  if (save.weather !== undefined) {
    report.weather = readWeather(save.weather);
    if (!report.weather) repair(logger.warn, `Invalid weather ${JSON.stringify(save.weather)}; the current weather stays`);
  }
  if (save.season !== undefined) {
    report.season = readSeason(save.season);
    if (!report.season) repair(logger.warn, `Invalid date ${JSON.stringify(save.season)}; the current date stays`);
  }
  return report;
}

function readWeather(data: unknown): WeatherState | null {
  const { weather, storm, tomorrow: forecast } = (data ?? {}) as Partial<WeatherState>;
  if (!weather || !WEATHERS.includes(weather)) return null;
  // A missing or unknown forecast is simply rolled again.
  const tomorrow = forecast && WEATHERS.includes(forecast) ? { tomorrow: forecast } : {};
  if (weather !== STORM_WEATHER) return storm ? null : { weather, storm: null, ...tomorrow };
  return isStorm(storm) ? { weather, storm: { startedOnDay: storm.startedOnDay, daysLeft: storm.daysLeft, ...readDoomed(storm) }, ...tomorrow } : null;
}

/** The crops a saved storm has yet to kill; broken entries are left out, and a broken wait means the next dies at once. */
function readDoomed({ doomed, msToNextDeath }: StormState): Pick<StormState, 'doomed' | 'msToNextDeath'> {
  const crops = Array.isArray(doomed) ? doomed.filter(isDoomed).map(({ x, y, cropId, plantedOnDay }) => ({ x, y, cropId, plantedOnDay })) : [];
  if (!crops.length) return {};
  const wait = typeof msToNextDeath === 'number' && Number.isFinite(msToNextDeath) && msToNextDeath > 0 ? msToNextDeath : 0;
  return { doomed: crops, msToNextDeath: wait };
}

function isDoomed(crop: unknown): crop is DoomedCrop {
  const { x, y, cropId, plantedOnDay } = (crop ?? {}) as Partial<DoomedCrop>;
  return isCount(x, 0) && isCount(y, 0) && typeof cropId === 'string' && Number.isInteger(plantedOnDay);
}

function readSeason(data: unknown): SeasonState | null {
  const { day, season, dayInSeason } = (data ?? {}) as Partial<SeasonState>;
  if (!season || !SEASONS.includes(season) || !isCount(day, 1) || !isCount(dayInSeason, 1)) return null;
  return { day, season, dayInSeason };
}

function isCropFertilizer(value: unknown): value is CropFertilizer {
  const fertilizer = value as Partial<CropFertilizer> | null;
  return (
    typeof fertilizer === 'object' &&
    fertilizer !== null &&
    typeof fertilizer.itemId === 'string' &&
    isFertilizerEffect({ kind: fertilizer.kind, rate: fertilizer.rate, days: fertilizer.daysLeft })
  );
}

function isCount(value: unknown, min: number): value is number {
  return Number.isInteger(value) && (value as number) >= min;
}

function isStorm(storm: StormState | null | undefined): storm is StormState {
  if (!storm || !Number.isInteger(storm.startedOnDay) || !Number.isInteger(storm.daysLeft)) return false;
  return storm.daysLeft >= 1 && storm.daysLeft <= StormConfig.durationDays.max;
}

function readBlob(data: unknown): PlantingSaveData {
  const blob = data as Partial<PlantingSaveData> | null;
  if (!blob || typeof blob !== 'object' || typeof blob.version !== 'number' || !Array.isArray(blob.plots)) {
    throw new Error('Invalid planting save data');
  }
  if (blob.version > PLANTING_SAVE_VERSION) {
    throw new Error(`Unsupported planting save version ${blob.version}`);
  }
  return migrate(blob as PlantingSaveData);
}

function cropProblem(crop: CropInstance, registry: CropRegistry): { severity: 'warn' | 'error'; message: string } | null {
  const definition = registry.get(crop.cropId);
  if (!definition) return { severity: 'warn', message: `unknown cropId "${crop.cropId}"` };
  if (!Number.isInteger(crop.stageIndex) || crop.stageIndex < 0 || crop.stageIndex >= definition.stages.length) {
    return { severity: 'error', message: `stageIndex ${crop.stageIndex} out of range for "${crop.cropId}"` };
  }
  if (!(crop.daysInStage >= 0) || !(crop.consecutiveDryDays >= 0) || !(crop.harvestsDone >= 0)) {
    return { severity: 'error', message: 'negative or non-numeric counters' };
  }
  return null;
}
