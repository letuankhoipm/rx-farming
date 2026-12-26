import { computed, Inject, Injectable, NgZone, OnDestroy, Signal, signal, WritableSignal } from '@angular/core';
import {
  advanceSeaFarm,
  Crab,
  createSeaFarmState,
  Crustacean,
  forceSeaWeather,
  gearEffects,
  gearFor,
  juvenileKey,
  lotUnitPrice,
  repairSeaFarmState,
  rewindSeaFarm,
  runSeaAction,
  SEA_FARM_CONFIG,
  SeaBatch,
  SeaContext,
  SeaEvent,
  SeaFarmConfig,
  SeaFarmState,
  Seafood,
  SeafoodFactory,
  SeafoodSpecies,
  SeafoodStage,
  SeaResult,
  SeaTileAction,
  SeaTileStatus,
  seaTileStatus,
  SeaWater,
  seaWaterAt,
  SeaWeather,
  seaWeatherOf,
  Shrimp,
  supplyOf,
  SupplyConfig,
  SupplyKind,
  tankCapacity,
  TankLot,
  tankUsed,
  tileAllows,
  tileBuildCost,
  tileXY,
} from '@aquaculture/index';
import { LevelUnlock } from '@player/index';
import { AQUA_CLOCK, AQUA_SEED } from './aquaculture.store';
import { PlayerStore } from '../player/player.store';

/** How often the screens see time go by; the simulation itself moves in ticks of `TICK_MS`. */
const UI_TICK_MS = 1000;

const TILE_ACTIONS: readonly SeaTileAction[] = ['stock', 'feed', 'harvest', 'clean', 'treat', 'shelter', 'aerator'];

/** What only some models show: shrimp size, crab claws and meat, crustacean shell. */
export interface SeaTileDetails {
  /** Shrimp: 0..100. */
  size?: number;
  /** Crab: crabs missing a claw. */
  clawless?: number;
  /** Crab: 0..100. */
  meat?: number;
  /** Crustaceans: 0..100. */
  shell?: number;
  /** Crustaceans: the shell is soft after a molt. */
  softShell?: boolean;
  molts?: number;
  moltCount?: number;
}

/** One tile as the grid and the Underwater View show it: both read this, so they always agree. */
export interface SeaTileView {
  index: number;
  x: number;
  y: number;
  built: boolean;
  status: SeaTileStatus;
  species: SeafoodSpecies | null;
  model: Seafood | null;
  batch: SeaBatch | null;
  stage: SeafoodStage | null;
  count: number;
  stocked: number;
  growth: number;
  health: number;
  hunger: number;
  /** Alerts of the tile. */
  hungry: boolean;
  sick: boolean;
  ready: boolean;
  water: SeaWater;
  /** How good the water is for what lives there, 0..100; for an empty tile, the worse of oxygen and cleanliness. */
  score: number;
  equipment: SupplyConfig[];
  sheltered: boolean;
  aerated: boolean;
  /** Feed one feeding takes, its supply and how much of it is in the inventory. */
  feedUnits: number;
  feed: SupplyConfig | null;
  feedOwned: number;
  /** Grade the batch would get now. */
  grade: string | null;
  details: SeaTileDetails;
  allows: Record<SeaTileAction, boolean>;
}

/** A species as the Seed Stock dialog offers it. */
export interface SpeciesOffer {
  species: SeafoodSpecies;
  model: Seafood;
  unlocked: boolean;
  /** Juveniles in the inventory. */
  owned: number;
  packCost: number;
  maxStock: number;
}

export interface SupplyStock {
  supply: SupplyConfig;
  owned: number;
}

export interface TankLotView {
  lot: TankLot;
  species: SeafoodSpecies | null;
  unitPrice: number;
  value: number;
}

export interface TankView {
  level: number;
  capacity: number;
  used: number;
  freshnessLoss: number;
  /** Next level, null at the last. */
  next: { capacity: number; cost: number } | null;
  lots: TankLotView[];
  value: number;
}

/** The weather of the bay as the screens show it. */
export interface SeaWeatherView {
  /** The weather shown: the forced one, else the spell of now. */
  now: SeaWeather;
  /** The forecast, and the time it comes. */
  next: SeaWeather;
  changesAt: number;
  /** Held by the dev tools. */
  forced: boolean;
}

export interface SeaEventBatch {
  id: number;
  events: SeaEvent[];
}

/**
 * The Sea bay farm (RXF-016): tiles of seafood, the inventory of juveniles and supplies, and the holding tank. Wraps the
 * pure domain of `@aquaculture/sea-farm` the way `AquacultureStore` wraps the regions: every action brings the
 * simulation up to now, runs the domain function with the player's coins and level, and only then pays. Time alone never
 * bumps `revision`, the signal the save follows: the simulation replays from the last save.
 */
@Injectable()
export class SeaFarmStore implements OnDestroy {
  public readonly config: SeaFarmConfig = SEA_FARM_CONFIG;
  public readonly factory: SeafoodFactory = SeafoodFactory.default;

  private readonly _state: WritableSignal<SeaFarmState>;
  private readonly _now: WritableSignal<number>;
  private readonly _revision = signal(0);
  private readonly _events = signal<SeaEventBatch>({ id: 0, events: [] });
  private _timer: ReturnType<typeof setInterval> | null = null;

  public readonly now: Signal<number>;
  /** What the simulation did lately (molts, fights, losses, batches ready...). */
  public readonly events = this._events.asReadonly();

  private readonly _tiles = computed(() => this._tileViews());
  public readonly tank = computed(() => this._tankView());
  /** Species of the game for the Seed Stock dialog, in the order of the data. */
  public readonly offers = computed(() => this._offers());
  public readonly supplies = computed(() => this.config.supplies.map((supply) => ({ supply, owned: this._state().inventory[supply.id] ?? 0 })));
  /** Coins the next tile costs. */
  public readonly buildCost = computed(() => tileBuildCost(this.config, this._state()));
  /** The weather; notifies only when what it shows changes, not with every tick. */
  public readonly weather = computed<SeaWeatherView>(
    () => {
      const weather = this._state().weather;
      return { now: seaWeatherOf(weather), next: weather.next, changesAt: weather.changesAt, forced: weather.forced !== null };
    },
    { equal: (a, b) => a.now === b.now && a.next === b.next && a.changesAt === b.changesAt && a.forced === b.forced },
  );
  /** Items in the inventory, for the toolbar badge. */
  public readonly inventoryCount = computed(() => Object.values(this._state().inventory).reduce((sum, n) => sum + n, 0));

  /** Changes with each action that went through (not with time). */
  public revision(): number {
    return this._revision();
  }

  public tiles(): SeaTileView[] {
    return this._tiles();
  }

  public state(): SeaFarmState {
    return this._state();
  }

  constructor(
    private readonly _player: PlayerStore,
    private readonly _zone: NgZone,
    @Inject(AQUA_CLOCK) private readonly _clock: () => number,
    @Inject(AQUA_SEED) private readonly _seed: () => number,
  ) {
    const now = this._clock();
    this._now = signal(now);
    this._state = signal(createSeaFarmState(this.config, now, this._seed()));
    this.now = this._now.asReadonly();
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
  }

  /** Brings the simulation up to the clock. */
  public tick(): void {
    const now = this._clock();
    this._now.set(now);
    const { state, events } = advanceSeaFarm(this._state(), now, this.config, this.factory);
    if (state === this._state()) return;
    this._state.set(state);
    if (events.length > 0) this._events.update((last) => ({ id: last.id + 1, events }));
  }

  public tile(index: number): SeaTileView | null {
    return this.tiles()[index] ?? null;
  }

  // ------------------------------------------------------------ actions

  public buyJuveniles(speciesId: string, packs = 1): SeaResult {
    return this._apply((state, ctx) => runSeaAction(state, { kind: 'buyJuveniles', speciesId, packs }, ctx));
  }

  public buySupply(supplyId: string, packs = 1): SeaResult {
    return this._apply((state, ctx) => runSeaAction(state, { kind: 'buySupply', supplyId, packs }, ctx));
  }

  public build(index: number): SeaResult {
    return this._apply((state, ctx) => runSeaAction(state, { kind: 'build', index }, ctx));
  }

  public stock(index: number, speciesId: string, count: number): SeaResult {
    return this._apply((state, ctx) => runSeaAction(state, { kind: 'stock', index, speciesId, count }, ctx));
  }

  public feed(index: number): SeaResult {
    return this._apply((state, ctx) => runSeaAction(state, { kind: 'feed', index }, ctx));
  }

  public clean(index: number): SeaResult {
    return this._apply((state, ctx) => runSeaAction(state, { kind: 'clean', index }, ctx));
  }

  public treat(index: number): SeaResult {
    return this._apply((state, ctx) => runSeaAction(state, { kind: 'treat', index }, ctx));
  }

  /** Installs the first equipment of an effect (`shelter`, `aerator`) on a tile. */
  public install(index: number, effect: 'shelter' | 'aerator'): SeaResult {
    const gear = gearFor(this.config, effect);
    if (!gear) return { ok: false, error: { code: 'unknownSupply' } };
    return this._apply((state, ctx) => runSeaAction(state, { kind: 'installGear', index, gearId: gear.id }, ctx));
  }

  public harvest(index: number): SeaResult {
    return this._apply((state, ctx) => runSeaAction(state, { kind: 'harvest', index }, ctx));
  }

  public sellLot(lotId: number): SeaResult {
    return this._apply((state, ctx) => runSeaAction(state, { kind: 'sellLot', lotId }, ctx));
  }

  public sellAll(): SeaResult {
    return this._apply((state, ctx) => runSeaAction(state, { kind: 'sellAllLots' }, ctx));
  }

  /** Sells juveniles or supplies of the inventory back to the Aqua Store at `rate` of their price. */
  public sellItem(key: string, quantity: number, rate: number): SeaResult {
    return this._apply((state, ctx) => runSeaAction(state, { kind: 'sellItem', key, quantity, rate }, ctx));
  }

  public upgradeTank(): SeaResult {
    return this._apply((state, ctx) => runSeaAction(state, { kind: 'upgradeTank' }, ctx));
  }

  /** The data of a Sea Bay species; `undefined` for an unknown id. */
  public species(speciesId: string): SeafoodSpecies | undefined {
    return this.factory.species(speciesId);
  }

  /** A supply of the Sea Bay shop (feed, medicine, gear); `undefined` for an unknown id. */
  public supply(supplyId: string): SupplyConfig | undefined {
    return supplyOf(this.config, supplyId);
  }

  /** The Sea Bay species that need a level (RXF-019). */
  public levelUnlocks(): LevelUnlock[] {
    return this.factory.allSpecies().map((species): LevelUnlock => ({ kind: 'seafood', id: species.id, name: species.name, level: species.unlockLevel }));
  }

  /** The state to save: plain JSON. */
  public toSave(): SeaFarmState {
    return this._state();
  }

  /** Puts a save back (repaired, never thrown on) and runs the time that went by since. Returns whether it was a save. */
  public restore(data: unknown): boolean {
    const now = this._clock();
    const repaired = repairSeaFarmState(data, this.config, this.factory, now, this._seed());
    const { state } = advanceSeaFarm(repaired, now, this.config, this.factory);
    this._now.set(now);
    this._state.set(state);
    return typeof data === 'object' && data !== null && (data as { version?: unknown }).version === repaired.version;
  }

  // ------------------------------------------------------------ dev tools (demo farm only)

  /**
   * Dev tools: replaces the state with what `change` makes of it (no cost, no XP) and saves it. Returns whether anything
   * changed.
   */
  public devApply(change: (state: SeaFarmState, now: number) => SeaFarmState): boolean {
    this.tick();
    const next = change(this._state(), this._now());
    if (next === this._state()) return false;
    this._state.set(next);
    this._revision.update((n) => n + 1);
    return true;
  }

  /** Dev tools: runs `ms` of the farm at once, as if that time had gone by; the clock itself does not move. */
  public devSkip(ms: number): void {
    this.tick();
    const { state, events } = advanceSeaFarm(rewindSeaFarm(this._state(), ms), this._now(), this.config, this.factory);
    if (state === this._state()) return;
    this._state.set(state);
    if (events.length > 0) this._events.update((last) => ({ id: last.id + 1, events }));
    this._revision.update((n) => n + 1);
  }

  /** Dev tools: holds a weather in the bay until it is let go (null), and saves it. Returns whether anything changed. */
  public devForceWeather(weather: SeaWeather | null): boolean {
    return this.devApply((state) => {
      const next = forceSeaWeather(state.weather, weather);
      return next === state.weather ? state : { ...state, weather: next };
    });
  }

  /** Dev tools: a new sea farm, as in a new game. */
  public devReset(): void {
    const now = this._clock();
    this._now.set(now);
    this._state.set(createSeaFarmState(this.config, now, this._seed()));
    this._revision.update((n) => n + 1);
  }

  private _context(): SeaContext {
    const wallet = this._player.state();
    return { config: this.config, factory: this.factory, now: this._now(), coins: wallet.silver, level: this._player.unlockLevel() };
  }

  private _apply(action: (state: SeaFarmState, ctx: SeaContext) => SeaResult): SeaResult {
    this.tick();
    const ctx = this._context();
    const result = action(this._state(), ctx);
    if (!result.ok) return result;
    if (result.cost > 0 && !this._player.spend('silver', result.cost)) return { ok: false, error: { code: 'coins', need: result.cost - ctx.coins } };
    if (result.earned > 0) this._player.earn('silver', result.earned);
    this._state.set(result.state);
    if (result.xp > 0) this._player.gainXp(result.xp);
    this._revision.update((n) => n + 1);
    return result;
  }

  // ------------------------------------------------------------ views

  private _tileViews(): SeaTileView[] {
    const state = this._state();
    const now = this._now();
    const ctx = this._context();
    return state.tiles.map((tile, index) => {
      const { x, y } = tileXY(this.config, index);
      const batch = tile.batch;
      const model = this.factory.create(batch?.speciesId) ?? null;
      const water = seaWaterAt(this.config, tile, now);
      const effects = gearEffects(this.config, tile);
      const feed = model?.species.feedType ? (this.config.supplies.find((supply) => supply.id === model.species.feedType) ?? null) : null;
      const allows = {} as Record<SeaTileAction, boolean>;
      for (const action of TILE_ACTIONS) allows[action] = tile.built && tileAllows(state, index, action, ctx);
      return {
        index,
        x,
        y,
        built: tile.built,
        status: seaTileStatus(state, index, ctx),
        species: model?.species ?? null,
        model,
        batch,
        stage: batch && model ? model.stageOf(batch) : null,
        count: batch?.count ?? 0,
        stocked: batch?.stocked ?? 0,
        growth: batch?.growth ?? 0,
        health: batch?.health ?? 0,
        hunger: batch?.hunger ?? 0,
        hungry: !!batch && !!model && batch.growth < 1 && model.isHungry(batch, this.config.tuning),
        sick: !!batch?.sick,
        ready: !!batch && batch.growth >= 1,
        water,
        score: Math.round(batch && model ? model.waterScore(water, this.config.tuning) : Math.min(water.oxygen, water.cleanliness)),
        equipment: tile.equipment.map((id) => this.config.supplies.find((supply) => supply.id === id)).filter((supply): supply is SupplyConfig => !!supply),
        sheltered: effects.has('shelter'),
        aerated: effects.has('aerator'),
        feedUnits: batch && model ? model.feedUnits(batch) : 0,
        feed,
        feedOwned: feed ? (state.inventory[feed.id] ?? 0) : 0,
        grade: batch && model ? model.grade(batch) : null,
        details: batch && model ? this._details(model, batch, now) : {},
        allows,
      };
    });
  }

  private _details(model: Seafood, batch: SeaBatch, now: number): SeaTileDetails {
    const details: SeaTileDetails = {};
    if (model instanceof Crustacean) {
      details.shell = Math.round(model.shellHardness(batch, now));
      details.softShell = model.isSoftShell(batch, now);
      details.molts = batch.molts;
      details.moltCount = model.molt.count;
    }
    if (model instanceof Shrimp) details.size = Math.round(model.size(batch));
    if (model instanceof Crab) {
      details.clawless = model.clawless(batch);
      details.meat = Math.round(model.meat(batch));
    }
    return details;
  }

  private _tankView(): TankView {
    const state = this._state();
    const level = this.config.tank[state.tank.level] ?? this.config.tank[0];
    const next = this.config.tank[state.tank.level + 1] ?? null;
    const lots = state.tank.lots.map((lot) => {
      const unitPrice = lotUnitPrice(this.config, this.factory, lot);
      return { lot, species: this.factory.species(lot.speciesId) ?? null, unitPrice, value: unitPrice * lot.count };
    });
    return {
      level: state.tank.level,
      capacity: tankCapacity(this.config, state),
      used: tankUsed(state),
      freshnessLoss: level.freshnessLoss,
      next: next ? { capacity: next.capacity, cost: next.cost } : null,
      lots,
      value: lots.reduce((sum, lot) => sum + lot.value, 0),
    };
  }

  private _offers(): SpeciesOffer[] {
    const state = this._state();
    const level = this._player.unlockLevel();
    return this.factory.all().map((model) => ({
      species: model.species,
      model,
      unlocked: level >= model.species.unlockLevel,
      owned: state.inventory[juvenileKey(model.id)] ?? 0,
      packCost: model.species.seedCost * model.species.packSize,
      maxStock: model.maxStock(this.config.tuning),
    }));
  }

  /** Supplies of one kind with what the player owns of each. */
  public suppliesOf(kind: SupplyKind): SupplyStock[] {
    return this.supplies().filter((entry) => entry.supply.kind === kind);
  }
}
