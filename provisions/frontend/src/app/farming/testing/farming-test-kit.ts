import { PlantingConfig, PlantingConfigValues } from '../config/planting.config';
import { SeasonConfig, SeasonConfigValues, SeasonProfile } from '../config/season.config';
import { PlantingEvent, PlantingEventName, SimpleEventBus } from '../events/planting-events';
import { CropRegistry } from '../crops/crop-registry';
import { DEFAULT_CROP_PROTOTYPES, resolveCropPrototype } from '../crops/crop-prototype';
import { GrowthService } from '../logic/growth.service';
import { PlantingService } from '../logic/planting.service';
import { WateringService } from '../logic/watering.service';
import { PlotGrid } from '../land/plot-grid';
import { GrowthModifier, RawCropDefinition, Season, Weather, YieldModifier } from '../model/types';
import { StormService } from '../weather/storm.service';
import { FrozenGameClock, InMemoryInventory, InMemoryPlayerStats, SeededRng } from '../ports/in-memory';
import { InMemoryCalendar } from '../season/in-memory-calendar';
import { FIELD_CROPS } from './field-crops';
import DEFAULT_CROPS_JSON from '../data/crops.json';

const FIELD_CROP_IDS = new Set(FIELD_CROPS.map((crop) => crop.id));

/**
 * The default crops with their prototypes already applied, as plain full definitions. A field crop fixture wins over
 * a game crop of the same id (carrot), so the specs keep the numbers they were written against.
 */
export const DEFAULT_CROP_DATA: RawCropDefinition[] = [...FIELD_CROPS, ...DEFAULT_CROPS_JSON.filter((entry) => !FIELD_CROP_IDS.has(entry.id)).map((entry) =>
  resolveCropPrototype(entry, DEFAULT_CROP_PROTOTYPES, (message) => {
    throw new Error(message);
  }),
)];

/** Regrowing crop used to exercise §6.6; lives in spring and summer so it survives one season change. */
export const BERRY: RawCropDefinition = {
  id: 'berry',
  displayName: 'crop.berry',
  seedItemId: 'berry_seed',
  harvestItemId: 'berry',
  seasons: ['spring', 'summer'],
  stages: [
    { name: 'seed', daysRequired: 1, spriteKey: 'berry_seed' },
    { name: 'growing', daysRequired: 2, spriteKey: 'berry_growing' },
    { name: 'mature', daysRequired: 0, spriteKey: 'berry_mature' },
  ],
  yield: { min: 1, max: 1 },
  xpOnHarvest: 3,
  regrow: { daysToRegrow: 2, maxHarvests: 2 },
};

const EVENT_NAMES: PlantingEventName[] = [
  'TileTilled',
  'CropPlanted',
  'PlotWatered',
  'CropStageAdvanced',
  'CropWithered',
  'CropHarvested',
  'CropCleared',
  'CropMoved',
  'DayEnded',
  'WeatherChanged',
  'StormStarted',
  'StormEnded',
  'PestsAppeared',
  'PestsRemoved',
  'CropFertilized',
  'FertilizerWornOff',
  'CropCovered',
  'CropUncovered',
];

export interface FixtureOptions {
  width?: number;
  height?: number;
  energy?: number;
  level?: number;
  season?: Season;
  day?: number;
  dayInSeason?: number;
  daysPerSeason?: number;
  maxPerItem?: number;
  seed?: number;
  crops?: RawCropDefinition[];
  isTillable?: (x: number, y: number) => boolean;
  /** Where an ornamental may stand; where it can be tilled when left out. */
  isPlaceable?: (x: number, y: number) => boolean;
  growthModifiers?: GrowthModifier[];
  yieldModifiers?: YieldModifier[];
  config?: PlantingConfigValues;
  /** Weather the fruit sets see; change it (or `growthDays`) through the fixture's `weather`. */
  weather?: Weather;
  /** False builds growth without a generator, so fruit sets are rolled only at harvest. */
  growthRolls?: boolean;
}

export function createFixture(options: FixtureOptions = {}) {
  const grid = new PlotGrid(options.width ?? 5, options.height ?? 5, options.isTillable, options.isPlaceable);
  const registry = new CropRegistry(options.crops ?? [...DEFAULT_CROP_DATA, BERRY]);
  const inventory = new InMemoryInventory(options.maxPerItem);
  const stats = new InMemoryPlayerStats(options.energy ?? 1000, options.level ?? 5);
  const calendar = new InMemoryCalendar({
    day: options.day,
    season: options.season,
    dayInSeason: options.dayInSeason,
    daysPerSeason: options.daysPerSeason,
  });
  const clock = new FrozenGameClock(0);
  const rng = new SeededRng(options.seed ?? 7);
  // A generator of its own, so ripening rolls never shift the harvest rolls.
  const fruitRng = new SeededRng((options.seed ?? 7) + 1);
  const weather: { weather: Weather; growthDays?: number } = { weather: options.weather ?? 'sunny' };
  const bus = new SimpleEventBus();
  const events: PlantingEvent[] = [];
  EVENT_NAMES.forEach((name) => bus.on(name, (event) => events.push(event)));

  const planting = new PlantingService({
    grid,
    registry,
    inventory,
    stats,
    calendar,
    clock,
    rng,
    bus,
    config: options.config ?? PlantingConfig,
    yieldModifiers: options.yieldModifiers,
    weather,
  });
  const growth = new GrowthService({
    grid,
    registry,
    calendar,
    clock,
    bus,
    growthModifiers: options.growthModifiers,
    rng: options.growthRolls === false ? undefined : fruitRng,
    weather,
  });
  const watering = new WateringService({ grid, bus, registry });
  const storm = new StormService({ grid, registry, rng: new SeededRng((options.seed ?? 7) + 2), bus });

  return { grid, registry, inventory, stats, calendar, clock, rng, fruitRng, weather, bus, events, planting, growth, watering, storm };
}

export type Fixture = ReturnType<typeof createFixture>;

/** Tills `(x, y)`, grants one seed and plants it. */
export function plantAt(f: Fixture, x: number, y: number, cropId: string): void {
  const seedItemId = f.registry.get(cropId)!.seedItemId;
  f.inventory.add(seedItemId, 1);
  expect(f.planting.till(x, y).ok).toBeTrue();
  expect(f.planting.plant(x, y, seedItemId).ok).toBeTrue();
}

/** Seasons with the same weather chances all year, normal growth and no heat, so that a test sees only the weather. */
export function sameWeather(weatherChances: SeasonProfile['weatherChances'], calmWeather: Weather, over: Partial<SeasonProfile> = {}): SeasonConfigValues {
  const profile: SeasonProfile = { weatherChances, calmWeather, growthRate: 1, pestRate: 0, ...over };
  return { ...SeasonConfig, seasons: { spring: profile, summer: profile, autumn: profile, winter: profile } };
}

/** Waters every living crop, then ends the day, `days` times. */
export function waterAllAndEndDay(f: Fixture, days = 1): void {
  for (let i = 0; i < days; i++) {
    f.watering.waterAll();
    f.growth.endDay();
  }
}

export function endDays(f: Fixture, days: number): void {
  for (let i = 0; i < days; i++) f.growth.endDay();
}

/** Asserts the §4.3 invariants for every plot. */
export function expectInvariants(f: Pick<Fixture, 'grid' | 'registry'>): void {
  for (const plot of f.grid.plots()) {
    expect(plot.state === 'planted').toBe(plot.crop !== null);
    if (plot.state === 'untilled') expect(plot.watered).toBeFalse();
    if (plot.crop) {
      const definition = f.registry.get(plot.crop.cropId)!;
      expect(plot.crop.stageIndex).toBeGreaterThanOrEqual(0);
      expect(plot.crop.stageIndex).toBeLessThan(definition.stages.length);
    }
  }
}
