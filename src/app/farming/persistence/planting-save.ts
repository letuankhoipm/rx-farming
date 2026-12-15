import { STORM_WEATHER, StormConfig } from '../config/weather.config';
import { CropRegistry } from '../logic/crop-registry';
import { PlotGrid } from '../model/plot-grid';
import { CropInstance, Plot, StormState, TileState, WEATHERS, WeatherState } from '../model/types';

export const PLANTING_SAVE_VERSION = 2;

export interface PlantingSaveData {
  version: number;
  /** Only non-default plots are stored. */
  plots: Plot[];
  /** Since version 2. */
  weather?: WeatherState;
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
}

const TILE_STATES: readonly TileState[] = ['untilled', 'tilled', 'planted'];

/** Brings an older save to the current version. Version 1 had no weather, which is optional, so only the number changes. */
export function migrate(data: PlantingSaveData): PlantingSaveData {
  return data.version === PLANTING_SAVE_VERSION ? data : { ...data, version: PLANTING_SAVE_VERSION };
}

export function serialize(grid: PlotGrid, weather?: WeatherState): PlantingSaveData {
  const plots = grid.plots.filter((p) => p.state !== 'untilled' || p.watered || p.crop !== null);
  return JSON.parse(JSON.stringify({ version: PLANTING_SAVE_VERSION, plots, weather })) as PlantingSaveData;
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
  const report: LoadReport = { repairs: [], weather: null };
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
        plot.state = 'tilled';
        repair(problem.severity === 'warn' ? logger.warn : logger.error, `Plot ${at}: ${problem.message}; crop cleared`);
      } else {
        plot.crop = { ...saved.crop };
        const fruitCount: unknown = plot.crop.fruitCount;
        if (fruitCount !== undefined && !(Number.isInteger(fruitCount) && (fruitCount as number) >= 0)) {
          // Only the fruit set is wrong: drop it and let growth roll it again.
          delete plot.crop.fruitCount;
          repair(logger.warn, `Plot ${at}: invalid fruitCount ${JSON.stringify(fruitCount)}; it will be rolled again`);
        }
      }
    }

    if (plot.state === 'untilled') plot.watered = false;
  }

  if (save.weather !== undefined) {
    report.weather = readWeather(save.weather);
    if (!report.weather) repair(logger.warn, `Invalid weather ${JSON.stringify(save.weather)}; the current weather stays`);
  }
  return report;
}

function readWeather(data: unknown): WeatherState | null {
  const { weather, storm } = (data ?? {}) as Partial<WeatherState>;
  if (!weather || !WEATHERS.includes(weather)) return null;
  if (weather !== STORM_WEATHER) return storm ? null : { weather, storm: null };
  return isStorm(storm) ? { weather, storm: { startedOnDay: storm.startedOnDay, daysLeft: storm.daysLeft } } : null;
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
