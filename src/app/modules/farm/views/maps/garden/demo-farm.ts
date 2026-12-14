import {
  CropRegistry,
  DEFAULT_CROPS,
  GrowthService,
  InMemoryCalendar,
  InMemoryInventory,
  InMemoryPlayerStats,
  PlantingConfig,
  PlantingService,
  PlotGrid,
  RealTimeGameClock,
  SeededRng,
  SimpleEventBus,
} from '@farming/index';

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
/** Dev mode starts with only 12 plots available (4 × 3), so there is no room for the example trees. */
export const DEV_GRID = { width: 4, height: 3 } as const;

/**
 * Plants fully grown example trees. Growth runs on a throwaway calendar and bus so the demo's own day counter and
 * event stream are untouched.
 */
function plantExampleTrees(farm: {
  grid: PlotGrid;
  registry: CropRegistry;
  inventory: InMemoryInventory;
  planting: PlantingService;
}): void {
  const { grid, registry, inventory, planting } = farm;
  const clock = new RealTimeGameClock();
  const growth = new GrowthService({ grid, registry, calendar: new InMemoryCalendar(), clock, bus: new SimpleEventBus() });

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
      planting.water(x, y);
      growth.endDay();
    }
  }
}
const DEMO_TREE_ORIGIN = { x: 10, y: 8 };
const DEMO_TREE_SPACING = 2;

/** In-memory farm for the grass-land screen until saves and a real inventory exist. */
export function createDemoFarm(size: { width: number; height: number } = { width: GRID_WIDTH, height: GRID_HEIGHT }) {
  const grid = new PlotGrid(size.width, size.height);
  const registry = new CropRegistry([...DEFAULT_CROPS]);
  const inventory = new InMemoryInventory();
  for (const crop of registry.all()) inventory.add(crop.seedItemId, DEMO_STARTER_SEEDS);
  const calendar = new InMemoryCalendar();
  const clock = new RealTimeGameClock();
  const bus = new SimpleEventBus();
  const planting = new PlantingService({
    grid,
    registry,
    inventory,
    stats: new InMemoryPlayerStats(DEMO_ENERGY, DEMO_LEVEL),
    calendar,
    clock,
    rng: new SeededRng(DEMO_SEED),
    bus,
    config: PlantingConfig,
  });
  const growth = new GrowthService({ grid, registry, calendar, clock, bus });
  plantExampleTrees({ grid, registry, inventory, planting });
  plantDemoTrees(grid, registry, inventory, planting);
  return { grid, registry, inventory, calendar, bus, planting, growth };
}

/** Test trees for the RXF-004 graphics: one per growth stage, placed side by side near the middle of the field. */
function plantDemoTrees(grid: PlotGrid, registry: CropRegistry, inventory: InMemoryInventory, planting: PlantingService): void {
  const tree = registry.all().find((crop) => crop.visual?.kind === 'tree');
  if (!tree) return;
  tree.stages.forEach((_, stageIndex) => {
    const x = DEMO_TREE_ORIGIN.x + stageIndex * DEMO_TREE_SPACING;
    if (!grid.inBounds(x, DEMO_TREE_ORIGIN.y)) return;
    inventory.add(tree.seedItemId, 1);
    if (!planting.till(x, DEMO_TREE_ORIGIN.y).ok || !planting.plant(x, DEMO_TREE_ORIGIN.y, tree.seedItemId).ok) return;
    // Demo only: jump straight to the stage instead of waiting for days to pass.
    grid.get(x, DEMO_TREE_ORIGIN.y)!.crop!.stageIndex = stageIndex;
  });
}

export type DemoFarm = ReturnType<typeof createDemoFarm>;
