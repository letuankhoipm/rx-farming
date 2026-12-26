import { computed, Inject, Injectable, NgZone, OnDestroy, Signal, signal, WritableSignal } from '@angular/core';
import { seedLabel } from '@core/functions/seed-option.func';
import {
  advanceLivestock,
  Animal,
  AnimalFactory,
  AnimalSpecies,
  AnimalStage,
  AnimalState,
  buildPen,
  buyAnimal,
  buySupply,
  canPlacePen,
  cleanPen,
  collectable,
  collectPen,
  createLivestockState,
  feedNeeded,
  feedPen,
  FeedRecipe,
  LandQuery,
  LIVESTOCK_CONFIG,
  LivestockAction,
  LivestockConfig,
  LivestockContext,
  LivestockEvent,
  LivestockResult,
  LivestockState,
  LivestockSupply,
  LivestockWeather,
  makeFeed,
  PenAlert,
  penAlerts,
  penAllows,
  penAt,
  PenLevel,
  penLevelOf,
  PenState,
  PenType,
  penTypeOf,
  productPrice,
  repairLivestockState,
  rewindLivestock,
  sellAllProducts,
  sellAnimal,
  sellProduct,
  setShelter,
  shelterAll,
  storageUsed,
  Swine,
  treatPen,
  upgradePen,
  WoolAnimal,
} from '@livestock/index';
import { DemoFarm } from '@modules/farm/views/maps/garden/demo-farm';
import { PenSource, PenView } from '@render/livestock/pen-view';
import { AQUA_CLOCK, AQUA_SEED } from './aquaculture.store';
import { EnvironmentStore } from './environment.store';
import { FARM } from './farm.token';
import { InventoryStore } from './inventory.store';
import { PlayerStore } from './player.store';

/** How often the screens and the map see time go by; the simulation itself moves in ticks of `LIVESTOCK_TICK_MS`. */
const UI_TICK_MS = 1000;

const PEN_ACTIONS: readonly LivestockAction[] = ['buy', 'feed', 'clean', 'treat', 'collect'];

/** One animal as the detail view shows it. */
export interface AnimalView {
  animal: AnimalState;
  species: AnimalSpecies;
  model: Animal;
  stage: AnimalStage;
  size: number;
  hungry: boolean;
  grown: boolean;
  /** Something to collect from it, or ready for sale (a pig). */
  ready: boolean;
  /** Coins it sells for now. */
  value: number;
  /** Pigs: weight against a standard pig. */
  weight?: number;
  /** Sheep: how full the fleece is, 0..1. */
  fleece?: number;
}

/** Products waiting in a pen. */
export interface StorageLine {
  itemId: string;
  name: AnimalSpecies['name'];
  count: number;
}

/** Feed a feeding of a pen takes, against what the barn holds. */
export interface FeedNeed {
  supply: LivestockSupply;
  units: number;
  owned: number;
}

/** One pen as the detail view, the toolbar and the map show it: all of them read this, so they agree. */
export interface PenDetailView {
  pen: PenState;
  type: PenType;
  /** Level, counted from 1, and the number of levels. */
  level: number;
  levels: number;
  capacity: number;
  /** The next level, null at the last. */
  next: PenLevel | null;
  storageLimit: number;
  storageUsed: number;
  storage: StorageLine[];
  /** Sheep holding a full fleece (sheared when the pen is collected). */
  fleeces: number;
  cleanliness: number;
  dirty: boolean;
  alerts: PenAlert[];
  allows: Record<LivestockAction, boolean>;
  animals: AnimalView[];
  /** Species it houses. */
  species: AnimalSpecies[];
  feed: FeedNeed[];
}

export interface PenTypeOffer {
  type: PenType;
  unlocked: boolean;
  built: number;
}

/** A species as the Buy Animals dialog offers it. */
export interface AnimalOffer {
  species: AnimalSpecies;
  model: Animal;
  unlocked: boolean;
  penType: PenType | null;
  /** Pens of its type with room for one more. */
  pensWithRoom: number;
}

export type BarnKind = 'product' | 'feed' | 'medicine';

export interface BarnLine {
  itemId: string;
  kind: BarnKind;
  name: AnimalSpecies['name'];
  count: number;
  /** Coins one unit sells for (products) or one pack costs (supplies). */
  price: number;
  /** Units in a pack (supplies). */
  pack: number;
  color: string;
}

/** A crop a feed can be made of, with what the farm holds of it. */
export interface RecipeOption {
  itemId: string;
  label: string;
  count: number;
  owned: number;
  /** Batches the crops in stock make. */
  batches: number;
}

export interface RecipeView {
  recipe: FeedRecipe;
  feed: LivestockSupply;
  options: RecipeOption[];
}

export interface LivestockEventBatch {
  id: number;
  events: LivestockEvent[];
}

/** Farm weather as the animals feel it. */
function livestockWeather(weather: string): LivestockWeather {
  return weather === 'sunny' || weather === 'cloudy' || weather === 'rainy' || weather === 'stormy' || weather === 'snowy' ? weather : null;
}

/**
 * The livestock of the Main Farm (RXF-018): pens on the farm's map, their animals, and the barn of products, feed and
 * medicine. Wraps the pure domain of `@livestock` the way `SeaFarmStore` wraps the sea farm: every action brings the
 * simulation up to now, runs the domain function with the player's coins and level (and the farm's crops and map), and
 * only then pays. Time alone never bumps `revision`, the signal the save follows. It is also the `PenSource` the farm
 * map draws.
 */
@Injectable()
export class LivestockStore implements OnDestroy {
  public readonly config: LivestockConfig = LIVESTOCK_CONFIG;
  public readonly factory: AnimalFactory = AnimalFactory.default;

  private readonly _state: WritableSignal<LivestockState>;
  private readonly _now: WritableSignal<number>;
  private readonly _revision = signal(0);
  private readonly _events = signal<LivestockEventBatch>({ id: 0, events: [] });
  private _timer: ReturnType<typeof setInterval> | null = null;
  private readonly _listeners = new Set<() => void>();
  private _penViews: readonly PenView[] = [];
  private _penKey = '';
  private readonly _offLot: () => void;

  public readonly state: Signal<LivestockState>;
  public readonly now: Signal<number>;
  /** Changes with each action that went through (not with time). */
  public readonly revision = this._revision.asReadonly();
  /** What the simulation did lately (animals grown, sick, lost...). */
  public readonly events = this._events.asReadonly();

  public readonly pens = computed(() => this._state().pens.map((pen) => this._penDetail(pen)));
  public readonly penTypes = computed<PenTypeOffer[]>(() => {
    const level = this._player.unlockLevel();
    const pens = this._state().pens;
    return this.config.pens.map((type) => ({ type, unlocked: level >= type.unlockLevel, built: pens.filter((pen) => pen.typeId === type.id).length }));
  });
  public readonly offers = computed(() => this._offers());
  public readonly barn = computed(() => this._barn());
  public readonly recipes = computed(() => this._recipes());
  /** Units in the barn, for the toolbar badge. */
  public readonly barnCount = computed(() => Object.values(this._state().inventory).reduce((sum, n) => sum + n, 0));
  /** Pens with animals left outside their shelter: the storm banner offers to shelter them. */
  public readonly unsheltered = computed(() => this._state().pens.filter((pen) => !pen.sheltered && pen.animals.length > 0).length);
  public readonly sheltered = computed(() => this._state().pens.filter((pen) => pen.sheltered && pen.animals.length > 0).length);

  /** What the farm map reads: the pens to draw, a call when they change, and which tiles they cover. */
  public readonly penSource: PenSource = {
    pens: () => this._penViews,
    onChange: (listener) => {
      this._listeners.add(listener);
      return () => this._listeners.delete(listener);
    },
    isPenTile: (x, y) => !!penAt(this.config, this._state(), x, y),
  };

  /** The farm map, for building: grass outside the crop land, off the house's lot, without a tree. */
  public readonly land: LandQuery;

  constructor(
    private readonly _player: PlayerStore,
    private readonly _inventory: InventoryStore,
    private readonly _environment: EnvironmentStore,
    @Inject(FARM) private readonly _farm: DemoFarm,
    private readonly _zone: NgZone,
    @Inject(AQUA_CLOCK) private readonly _clock: () => number,
    @Inject(AQUA_SEED) private readonly _seed: () => number,
  ) {
    const now = this._clock();
    this._now = signal(now);
    this._state = signal(createLivestockState(this.config, now, this._seed()));
    this.state = this._state.asReadonly();
    this.now = this._now.asReadonly();
    const { grid, blocks, house } = _farm;
    this.land = {
      cols: grid.width,
      rows: grid.height,
      isFree: (x, y) => blocks.tileAccess(x, y) === 'locked' && !house.isLotTile(x, y) && !grid.get(x, y)?.crop,
    };
    // No ornamental tree may be planted under a pen.
    this._offLot = _farm.lots.add((x, y) => !!penAt(this.config, this._state(), x, y));
    this._refreshPens();
  }

  /** Lets time go by while the game runs. */
  public start(): void {
    if (this._timer !== null) return;
    this.tick();
    this._zone.runOutsideAngular(() => (this._timer = setInterval(() => this.tick(), UI_TICK_MS)));
  }

  public stop(): void {
    if (this._timer !== null) clearInterval(this._timer);
    this._timer = null;
  }

  public ngOnDestroy(): void {
    this.stop();
    this._offLot();
    this._listeners.clear();
  }

  /** Brings the simulation up to the clock, in the farm's weather of now. */
  public tick(): void {
    const now = this._clock();
    this._now.set(now);
    const { state, events } = advanceLivestock(this._state(), now, this.config, this.factory, livestockWeather(this._environment.weather()));
    if (state !== this._state()) {
      this._state.set(state);
      if (events.length > 0) this._events.update((last) => ({ id: last.id + 1, events }));
    }
    this._refreshPens();
  }

  public pen(penId: number): PenDetailView | null {
    return this.pens().find((view) => view.pen.id === penId) ?? null;
  }

  public penAt(x: number, y: number): PenDetailView | null {
    const pen = penAt(this.config, this._state(), x, y);
    return pen ? this.pen(pen.id) : null;
  }

  public penType(typeId: string | null | undefined): PenType | undefined {
    return penTypeOf(this.config, typeId);
  }

  /** May a pen of `typeId` stand with its top-left tile on `(x, y)`? */
  public canPlace(typeId: string, x: number, y: number): boolean {
    return canPlacePen(this._state(), typeId, x, y, { config: this.config, land: this.land });
  }

  // ------------------------------------------------------------ actions

  public build(typeId: string, x: number, y: number): LivestockResult {
    return this._apply((state, ctx) => buildPen(state, typeId, x, y, ctx));
  }

  public upgrade(penId: number): LivestockResult {
    return this._apply((state, ctx) => upgradePen(state, penId, ctx));
  }

  public buy(penId: number, speciesId: string): LivestockResult {
    return this._apply((state, ctx) => buyAnimal(state, penId, speciesId, ctx));
  }

  public sell(penId: number, animalId: number): LivestockResult {
    return this._apply((state, ctx) => sellAnimal(state, penId, animalId, ctx));
  }

  public feed(penId: number): LivestockResult {
    return this._apply((state, ctx) => feedPen(state, penId, ctx));
  }

  public clean(penId: number): LivestockResult {
    return this._apply((state, ctx) => cleanPen(state, penId, ctx));
  }

  public treat(penId: number): LivestockResult {
    return this._apply((state, ctx) => treatPen(state, penId, ctx));
  }

  public collect(penId: number): LivestockResult {
    return this._apply((state, ctx) => collectPen(state, penId, ctx));
  }

  public shelter(penId: number, sheltered: boolean): LivestockResult {
    return this._apply((state) => setShelter(state, penId, sheltered));
  }

  public shelterAll(sheltered: boolean): LivestockResult {
    return this._apply((state) => shelterAll(state, sheltered));
  }

  public buySupply(supplyId: string, packs = 1): LivestockResult {
    return this._apply((state, ctx) => buySupply(state, supplyId, packs, ctx));
  }

  public sellProduct(itemId: string, quantity: number): LivestockResult {
    return this._apply((state, ctx) => sellProduct(state, itemId, quantity, ctx));
  }

  public sellAllProducts(): LivestockResult {
    return this._apply((state, ctx) => sellAllProducts(state, ctx));
  }

  /** Makes feed at the feed mill from a crop of the farm inventory. */
  public makeFeed(recipeId: string, cropItemId: string, batches = 1): LivestockResult {
    return this._apply((state, ctx) => makeFeed(state, recipeId, cropItemId, batches, ctx));
  }

  /** The state to save: plain JSON. */
  public toSave(): LivestockState {
    return this._state();
  }

  /**
   * Puts a save back (repaired, never thrown on) and runs the time that went by since, in calm weather: the farm's own
   * weather did not move while the game was closed. Returns whether it was a save.
   */
  public restore(data: unknown): boolean {
    const now = this._clock();
    const repaired = repairLivestockState(data, this.config, this.factory, now, this._seed(), { cols: this.land.cols, rows: this.land.rows });
    const { state } = advanceLivestock(repaired, now, this.config, this.factory, null);
    this._now.set(now);
    this._state.set(state);
    this._refreshPens();
    return typeof data === 'object' && data !== null && (data as { version?: unknown }).version === repaired.version;
  }

  // ------------------------------------------------------------ dev tools (demo farm only)

  /** Dev tools: runs `ms` of the farm at once, as if that time had gone by; the clock itself does not move. */
  public devSkip(ms: number): void {
    this.tick();
    const { state, events } = advanceLivestock(rewindLivestock(this._state(), ms), this._now(), this.config, this.factory, null);
    if (state === this._state()) return;
    this._state.set(state);
    if (events.length > 0) this._events.update((last) => ({ id: last.id + 1, events }));
    this._revision.update((n) => n + 1);
    this._refreshPens();
  }

  private _context(): LivestockContext {
    const wallet = this._player.state();
    return {
      config: this.config,
      factory: this.factory,
      now: this._now(),
      coins: wallet.silver,
      level: this._player.unlockLevel(),
      crops: (itemId) => this._inventory.count(itemId),
      land: this.land,
    };
  }

  private _apply(action: (state: LivestockState, ctx: LivestockContext) => LivestockResult): LivestockResult {
    this.tick();
    const ctx = this._context();
    const result = action(this._state(), ctx);
    if (!result.ok) return result;
    if (result.cost > 0 && !this._player.spend('silver', result.cost)) return { ok: false, error: { code: 'coins', need: result.cost - ctx.coins } };
    if (result.earned > 0) this._player.earn('silver', result.earned);
    for (const [itemId, n] of Object.entries(result.crops)) this._inventory.remove(itemId, n);
    this._state.set(result.state);
    if (result.xp > 0) this._player.gainXp(result.xp);
    this._revision.update((n) => n + 1);
    this._refreshPens();
    return result;
  }

  // ------------------------------------------------------------ the map

  /** Rebuilds what the map draws and tells it, only when something it shows changed. */
  private _refreshPens(): void {
    const views = this._buildPenViews();
    const key = JSON.stringify(views);
    if (key === this._penKey) return;
    this._penKey = key;
    this._penViews = views;
    this._listeners.forEach((listener) => listener());
  }

  private _buildPenViews(): PenView[] {
    const state = this._state();
    const now = this._now();
    const night = this._environment.isNight();
    const tuning = this.config.tuning;
    return state.pens.flatMap((pen) => {
      const type = penTypeOf(this.config, pen.typeId);
      if (!type) return [];
      const stored = storageUsed(pen) > 0;
      return [
        {
          id: pen.id,
          typeId: pen.typeId,
          x: pen.x,
          y: pen.y,
          cols: type.cols,
          rows: type.rows,
          ground: type.ground,
          look: type.look,
          level: pen.level,
          sheltered: pen.sheltered,
          count: pen.animals.length,
          capacity: penLevelOf(this.config, pen).capacity,
          alerts: penAlerts(pen, this._context()),
          animals: pen.animals.flatMap((animal, index) => {
            const model = this.factory.create(animal.speciesId);
            if (!model) return [];
            const visual = model.species.visual;
            const ownStored = stored && !!model.species.product && (pen.storage[model.species.product.itemId] ?? 0) > 0;
            return [
              {
                id: animal.id,
                speciesId: animal.speciesId,
                look: { painter: visual.painter, color: visual.color, accent: visual.accent, detail: visual.detail, drawnSize: visual.drawnSize ?? 1 },
                size: Math.round(model.sizeOf(animal) * 20) / 20,
                animation: model.animationOf(animal, { now, index, sheltered: pen.sheltered, night, stored: ownStored }, tuning),
                ...(model instanceof WoolAnimal ? { fleece: Math.round(model.fleece(animal) * 4) / 4 } : {}),
              },
            ];
          }),
        },
      ];
    });
  }

  // ------------------------------------------------------------ views

  private _penDetail(pen: PenState): PenDetailView {
    const ctx = this._context();
    const state = this._state();
    const type = penTypeOf(this.config, pen.typeId)!;
    const level = penLevelOf(this.config, pen);
    const tuning = this.config.tuning;
    const stored = storageUsed(pen) > 0;
    const allows = {} as Record<LivestockAction, boolean>;
    for (const action of PEN_ACTIONS) allows[action] = penAllows(state, pen.id, action, ctx);
    const animals = pen.animals.flatMap((animal): AnimalView[] => {
      const model = this.factory.create(animal.speciesId);
      if (!model) return [];
      return [
        {
          animal,
          species: model.species,
          model,
          stage: model.stageOf(animal),
          size: model.sizeOf(animal),
          hungry: model.isHungry(animal, tuning),
          grown: model.isGrown(animal),
          ready: model.isReady(animal, stored),
          value: model.sellValue(animal, tuning),
          ...(model instanceof Swine ? { weight: model.weight(animal) } : {}),
          ...(model instanceof WoolAnimal ? { fleece: model.fleece(animal) } : {}),
        },
      ];
    });
    const collect = collectable(pen, ctx);
    return {
      pen,
      type,
      level: pen.level + 1,
      levels: type.levels.length,
      capacity: level.capacity,
      next: type.levels[pen.level + 1] ?? null,
      storageLimit: level.storage,
      storageUsed: storageUsed(pen),
      storage: Object.entries(pen.storage).map(([itemId, count]) => ({ itemId, name: this._itemName(itemId), count })),
      fleeces: animals.filter((view) => view.fleece !== undefined && view.ready).length,
      cleanliness: pen.cleanliness,
      dirty: pen.cleanliness < tuning.dirtyBelow,
      alerts: penAlerts(pen, ctx),
      allows: { ...allows, collect: allows.collect && (Object.keys(collect.products).length > 0 || collect.sold.length > 0) },
      animals,
      species: this.factory.catalog.forPen(pen.typeId),
      feed: Object.entries(feedNeeded(pen, ctx)).flatMap(([feedId, units]) => {
        const supply = this.config.supplies.find((entry) => entry.id === feedId);
        return supply ? [{ supply, units, owned: state.inventory[feedId] ?? 0 }] : [];
      }),
    };
  }

  /** The name of a barn item: a supply or the product of a species. */
  private _itemName(itemId: string): AnimalSpecies['name'] {
    const supply = this.config.supplies.find((entry) => entry.id === itemId);
    if (supply) return supply.name;
    return this.factory.catalog.all().find((species) => species.product?.itemId === itemId)?.product?.name ?? { en: itemId, vi: itemId };
  }

  private _offers(): AnimalOffer[] {
    const level = this._player.unlockLevel();
    const pens = this.pens();
    return this.factory.all().map((model) => ({
      species: model.species,
      model,
      unlocked: level >= model.species.unlockLevel,
      penType: penTypeOf(this.config, model.species.pen) ?? null,
      pensWithRoom: pens.filter((view) => view.pen.typeId === model.species.pen && view.pen.animals.length < view.capacity).length,
    }));
  }

  private _barn(): BarnLine[] {
    const inventory = this._state().inventory;
    const ctx = { factory: this.factory };
    const supplies: BarnLine[] = this.config.supplies.map((supply) => ({
      itemId: supply.id,
      kind: supply.kind,
      name: supply.name,
      count: inventory[supply.id] ?? 0,
      price: supply.price,
      pack: supply.pack,
      color: supply.color,
    }));
    const seen = new Set<string>();
    const products: BarnLine[] = [];
    for (const species of this.factory.catalog.all()) {
      const product = species.product;
      if (!product || seen.has(product.itemId)) continue;
      seen.add(product.itemId);
      products.push({ itemId: product.itemId, kind: 'product', name: product.name, count: inventory[product.itemId] ?? 0, price: productPrice(ctx, product.itemId), pack: 1, color: species.visual.color });
    }
    return [...products, ...supplies];
  }

  private _recipes(): RecipeView[] {
    // Read so the view follows the farm inventory.
    this._inventory.entries();
    return this.config.recipes.flatMap((recipe) => {
      const feed = this.config.supplies.find((supply) => supply.id === recipe.feedId);
      if (!feed) return [];
      const options = recipe.inputs.map(({ itemId, count }) => {
        const owned = this._inventory.count(itemId);
        return { itemId, label: this._cropLabel(itemId), count, owned, batches: Math.floor(owned / count) };
      });
      return [{ recipe, feed, options }];
    });
  }

  /** The name of a crop's produce, from the crop data. */
  private _cropLabel(itemId: string): string {
    const crop = this._farm.registry.all().find((definition) => definition.harvestItemId === itemId);
    return crop ? seedLabel(crop.displayName) : itemId;
  }
}
