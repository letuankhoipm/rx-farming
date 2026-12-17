import {
  CropRegistry,
  DEFAULT_CROPS,
  EnvironmentService,
  GrowthService,
  InMemoryCalendar,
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
import { layoutCropSamples, sampleCrop } from './crop-samples';

const GRID_WIDTH = 24;
const GRID_HEIGHT = 16;
const DEMO_ENERGY = 1_000_000;
const DEMO_LEVEL = 99;
const DEMO_SEED = 1;
const DEMO_STARTER_SEEDS = 5;
const EXAMPLE_TREES: readonly { cropId: string; x: number; y: number }[] = [
  { cropId: 'orange_tree', x: 10, y: 4 },
  { cropId: 'banana_tree', x: 13, y: 4 },
  { cropId: 'tomato_plant', x: 16, y: 4 },
];
const MAX_GROWTH_DAYS = 60;

/**
 * Plants fully grown example trees. Growth runs on a throwaway calendar and bus so the demo's own day counter and
 * event stream are untouched.
 */
function plantExampleTrees(farm: {
  grid: PlotGrid;
  registry: CropRegistry;
  inventory: Inventory;
  planting: PlantingService;
  watering: WateringService;
  environment: EnvironmentService;
}): void {
  const { grid, registry, inventory, planting, watering, environment } = farm;
  const clock = new RealTimeGameClock();
  const calendar = new InMemoryCalendar();
  const rng = new SeededRng(Date.now());
  const growth = new GrowthService({ grid, registry, calendar, clock, bus: new SimpleEventBus(), rng, weather: environment });

  for (const { cropId, x, y } of EXAMPLE_TREES) {
    const crop = registry.get(cropId);
    if (!crop || !grid.inBounds(x, y)) continue;

    inventory.add(crop.seedItemId, 1);
    if (!planting.till(x, y).ok || !planting.plant(x, y, crop.seedItemId).ok) {
      inventory.remove(crop.seedItemId, 1);
      continue;
    }

    const matureStage = crop.stages.length - 1;
    for (let day = 0; day < MAX_GROWTH_DAYS && grid.get(x, y)?.crop?.stageIndex !== matureStage; day++) {
      watering.waterAll();
      growth.endDay();
    }
  }
}
const DEMO_TREE_ORIGIN = { x: 10, y: 8 };
const DEMO_TREE_SPACING = 2;

/**
 * Dev mode: a field that fills the whole screen, also after the window is enlarged, with a sample of every crop at
 * every stage in the middle.
 */
export function createDevFarm(inventory?: Inventory) {
  const view = { width: Math.max(screen.width, innerWidth), height: Math.max(screen.height, innerHeight) };
  const crops = new CropRegistry([...DEFAULT_CROPS]).all();
  const { samples, labels, size, zoom } = layoutCropSamples(crops, { width: innerWidth, height: innerHeight }, view);
  const farm: DemoFarm = { ...createDemoFarm({ width: size, height: size, withExampleTrees: false, inventory }), labels, zoom };
  for (const sample of samples) {
    const plot = farm.grid.get(sample.x, sample.y)!;
    plot.state = 'planted';
    plot.crop = sampleCrop(sample, farm.calendar.currentDay);
    farm.growth.setFruit(plot.crop);
  }
  return farm;
}

export interface DemoFarmOptions {
  width?: number;
  height?: number;
  withExampleTrees?: boolean;
  /** Where the items go; the game passes its own store. */
  inventory?: Inventory;
}

/** In-memory farm for the grass-land screen until saves and a real inventory exist. */
export function createDemoFarm({ width = GRID_WIDTH, height = GRID_HEIGHT, withExampleTrees = true, inventory = new InMemoryInventory() }: DemoFarmOptions = {}) {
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
  if (withExampleTrees) {
    plantExampleTrees({ grid, registry, inventory, planting, watering, environment });
    plantDemoTrees(grid, registry, inventory, planting, growth);
  }
  /** Names shown on the ground. */
  const labels: TileLabel[] = [];
  return { grid, registry, inventory, calendar, bus, planting, growth, environment, pests, covers, labels, zoom: RenderConfig.defaultZoom };
}

/** Test trees for the RXF-004 graphics: one per growth stage, placed side by side near the middle of the field. */
function plantDemoTrees(grid: PlotGrid, registry: CropRegistry, inventory: Inventory, planting: PlantingService, growth: GrowthService): void {
  const tree = registry.all().find((crop) => crop.visual?.kind === 'tree');
  if (!tree) return;
  tree.stages.forEach((_, stageIndex) => {
    const x = DEMO_TREE_ORIGIN.x + stageIndex * DEMO_TREE_SPACING;
    if (!grid.inBounds(x, DEMO_TREE_ORIGIN.y)) return;
    inventory.add(tree.seedItemId, 1);
    if (!planting.till(x, DEMO_TREE_ORIGIN.y).ok || !planting.plant(x, DEMO_TREE_ORIGIN.y, tree.seedItemId).ok) return;
    // Demo only: jump straight to the stage instead of waiting for days to pass.
    const crop = grid.get(x, DEMO_TREE_ORIGIN.y)!.crop!;
    crop.stageIndex = stageIndex;
    growth.setFruit(crop);
  });
}

export type DemoFarm = ReturnType<typeof createDemoFarm>;
