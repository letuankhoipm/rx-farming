import {
  CropRegistry,
  DEFAULT_CROPS,
  EnvironmentService,
  FertilizerService,
  GAME_MAP_CONFIG,
  GameMapConfig,
  GrowthService,
  InMemoryInventory,
  InMemoryPlayerStats,
  Inventory,
  PestService,
  PlayerStats,
  PlantingConfig,
  PlantingSaveData,
  PlantingService,
  PlotBlockService,
  PlotGrid,
  RealTimeGameClock,
  resolveMapLayout,
  SeasonManager,
  SaveLogger,
  SeededRng,
  serialize,
  SimpleEventBus,
  StormCoverService,
  StormService,
  WateringService,
  load,
} from '@farming/index';
import { HouseSave, HouseService } from '@game-core/structures';
import { RenderConfig, TileLabel } from '@render/index';

const DEMO_ENERGY = 1_000_000;
const DEMO_LEVEL = 99;
const DEMO_SEED = 1;
const DEMO_STARTER_SEEDS = 5;

export interface DemoFarmOptions {
  /** Shape of the land: the grid is the whole world, and only unlocked blocks can be tilled. */
  map?: GameMapConfig;
  /** Where the items go; the game passes its own store. */
  inventory?: Inventory;
  /** The dev tools may move the house; in the player's land it stays where the config puts it. */
  houseMovable?: boolean;
  /** Level and XP of the player; the game passes its own (`PlayerStoreStats`). Without it every crop is open. */
  stats?: PlayerStats;
}

/** What a save holds: the planting data and the position of the house. */
export type FarmSaveData = PlantingSaveData & { house?: HouseSave | null };

/**
 * The farming domain of one game: a world of grass, its blocks of land (the unlocked ones are fields of soil, ready to
 * sow) and a few seeds of every crop.
 */
export function createDemoFarm({
  map = GAME_MAP_CONFIG,
  inventory = new InMemoryInventory(),
  houseMovable = false,
  stats = new InMemoryPlayerStats(DEMO_ENERGY, DEMO_LEVEL),
}: DemoFarmOptions = {}) {
  const bus = new SimpleEventBus();
  const layout = resolveMapLayout(map);
  const { worldCols, worldRows } = layout;
  const lots = new BuiltLots();
  // Tilling asks the blocks first, so no action can ever use a locked tile. `blocks` exists by the time anything tills.
  // An ornamental may stand on any grass too, but not in a block still for sale, on the lot of the house or under a pen.
  const grid: PlotGrid = new PlotGrid(
    worldCols,
    worldRows,
    (x, y) => blocks.isUsable(x, y),
    (x, y) => blocks.tileAccess(x, y) !== 'locked-purchasable' && !house.isLotTile(x, y) && !lots.isTaken(x, y),
  );
  const blocks: PlotBlockService = new PlotBlockService({ config: map, bus, grid });
  const registry = new CropRegistry([...DEFAULT_CROPS]);
  for (const crop of registry.all()) inventory.add(crop.seedItemId, DEMO_STARTER_SEEDS);
  const clock = new RealTimeGameClock();
  const calendar = new SeasonManager({ bus });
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
  const watering = new WateringService({ grid, bus, registry });
  // Generators of their own, so weather and storm rolls do not shift the harvest rolls.
  const storm = new StormService({ grid, registry, rng: new SeededRng(Date.now() + 2), bus });
  const environment = new EnvironmentService({ watering, storm, calendar, clock, rng: new SeededRng(Date.now()), bus });
  // Fruit sets (banana bunches) are rolled on ripening, from the season and the weather of that moment.
  const growth = new GrowthService({ grid, registry, calendar, clock, bus, rng: new SeededRng(Date.now() + 1), weather: environment });
  const pests = new PestService({ grid, stats, rng: new SeededRng(Date.now() + 3), bus, registry, inventory });
  const fertilizer = new FertilizerService({ grid, inventory, bus, registry });
  const covers = new StormCoverService({ grid, stats, bus, forecast: environment, registry });
  // The house stands outside the playable area; it checks its place against the layout of this map.
  const house = new HouseService({ layout, movable: houseMovable });
  /** Names shown on the ground. */
  const labels: TileLabel[] = [];
  return { grid, blocks, registry, inventory, calendar, bus, planting, growth, environment, pests, fertilizer, covers, house, lots, labels, zoom: RenderConfig.defaultZoom };
}

/** Tiles built on after the map was made (livestock pens, RXF-018): no ornamental tree may be planted there. */
export class BuiltLots {
  private readonly _owners: ((x: number, y: number) => boolean)[] = [];

  /** Adds an owner of tiles; returns the function that takes it away again. */
  public add(isTaken: (x: number, y: number) => boolean): () => void {
    this._owners.push(isTaken);
    return () => {
      const index = this._owners.indexOf(isTaken);
      if (index >= 0) this._owners.splice(index, 1);
    };
  }

  public isTaken(x: number, y: number): boolean {
    return this._owners.some((isTaken) => isTaken(x, y));
  }
}

export type DemoFarm = ReturnType<typeof createDemoFarm>;

/** The save of a farm: plots, date, weather and unlocked blocks. The inventory is not part of it yet. */
// TODO(spec): should the inventory (seeds, produce) and the player (level, money) be saved too? Today they start over.
export function snapshotFarm(farm: DemoFarm): FarmSaveData {
  return { ...serialize(farm.grid, farm.environment.weatherState, farm.calendar.state, farm.blocks.toSave()), house: farm.house.toSave() };
}

/**
 * Puts a save back into a new farm. Never throws: bad parts are repaired by `load`, and a blob that is not a save at all
 * leaves a new game. Returns whether a save was used.
 */
export function restoreFarm(farm: DemoFarm, data: unknown, logger: SaveLogger = console): boolean {
  if (data === null || data === undefined) return false;
  try {
    // Only the demo farm takes its house position from the save; the player's house follows the config.
    farm.house.restore((data as Partial<FarmSaveData>).house);
    // Blocks first: plots that lie on land that is locked are then cleared by `load`.
    farm.blocks.restore((data as Partial<PlantingSaveData>).blocks).forEach((message) => logger.warn(message));
    const report = load(data, farm.grid, farm.registry, logger);
    // A save from before fields existed has grass in the open blocks.
    farm.blocks.prepareSoil();
    if (report.season) farm.calendar.restore(report.season);
    if (report.weather) farm.environment.restoreWeather(report.weather);
    return true;
  } catch (error) {
    logger.error(`Save not loaded, a new game starts: ${error instanceof Error ? error.message : String(error)}`);
    farm.grid.reset();
    farm.blocks.reset();
    return false;
  }
}
