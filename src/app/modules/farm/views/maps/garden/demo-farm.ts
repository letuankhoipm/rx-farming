import {
  CropRegistry,
  DEFAULT_CROPS,
  EnvironmentService,
  GrowthService,
  InMemoryInventory,
  InMemoryPlayerStats,
  Inventory,
  PestService,
  PlantingConfig,
  PlantingService,
  PlotGrid,
  RealTimeGameClock,
  SeasonManager,
  SeededRng,
  SimpleEventBus,
  StormCoverService,
  StormService,
  WateringService,
} from '@farming/index';
import { RenderConfig, TileLabel } from '@render/index';

const GRID_WIDTH = 24;
const GRID_HEIGHT = 16;
const DEMO_ENERGY = 1_000_000;
const DEMO_LEVEL = 99;
const DEMO_SEED = 1;
const DEMO_STARTER_SEEDS = 5;

export interface DemoFarmOptions {
  width?: number;
  height?: number;
  /** Where the items go; the game passes its own store. */
  inventory?: Inventory;
}

/** In-memory farm for the grass-land screen until saves and a real inventory exist: an empty field and a few seeds of every crop. */
export function createDemoFarm({ width = GRID_WIDTH, height = GRID_HEIGHT, inventory = new InMemoryInventory() }: DemoFarmOptions = {}) {
  const grid = new PlotGrid(width, height);
  const registry = new CropRegistry([...DEFAULT_CROPS]);
  for (const crop of registry.all()) inventory.add(crop.seedItemId, DEMO_STARTER_SEEDS);
  const clock = new RealTimeGameClock();
  const bus = new SimpleEventBus();
  const calendar = new SeasonManager({ bus });
  const stats = new InMemoryPlayerStats(DEMO_ENERGY, DEMO_LEVEL);
  const planting = new PlantingService({
    grid,
    registry,
    inventory,
    stats,
    calendar,
    clock,
    rng: new SeededRng(DEMO_SEED),
    bus,
    config: PlantingConfig,
  });
  const watering = new WateringService({ grid, bus });
  // Generators of their own, so weather and storm rolls do not shift the harvest rolls.
  const storm = new StormService({ grid, registry, rng: new SeededRng(Date.now() + 2), bus });
  const environment = new EnvironmentService({ watering, storm, calendar, clock, rng: new SeededRng(Date.now()), bus });
  // Fruit sets (banana bunches) are rolled on ripening, from the season and the weather of that moment.
  const growth = new GrowthService({ grid, registry, calendar, clock, bus, rng: new SeededRng(Date.now() + 1), weather: environment });
  const pests = new PestService({ grid, stats, rng: new SeededRng(Date.now() + 3), bus });
  const covers = new StormCoverService({ grid, stats, bus, forecast: environment });
  /** Names shown on the ground. */
  const labels: TileLabel[] = [];
  return { grid, registry, inventory, calendar, bus, planting, growth, environment, pests, covers, labels, zoom: RenderConfig.defaultZoom };
}

export type DemoFarm = ReturnType<typeof createDemoFarm>;
