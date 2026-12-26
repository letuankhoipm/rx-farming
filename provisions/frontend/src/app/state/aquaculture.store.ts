import { computed, Inject, Injectable, InjectionToken, NgZone, OnDestroy, Signal, signal, WritableSignal } from '@angular/core';
import {
  ActionContext,
  advance,
  AQUA_CONFIG,
  AquaConfig,
  AquaEvent,
  AquaResult,
  AquaState,
  buildPlot,
  buySeedStock,
  canFeed,
  createAquaState,
  feedPlot,
  feedRegion,
  harvestPlot,
  harvestRegion,
  maintain,
  maintainRegion,
  maintenanceOf,
  MaintenanceKind,
  PlotKind,
  plotScore,
  PlotStatus,
  plotStatus,
  regionAccess,
  RegionAccess,
  RegionConfig,
  regionLoad,
  RegionLoad,
  regionOf,
  regionSpecies,
  regionStorm,
  reinforcePlot,
  repairAquaState,
  salinityAt,
  salinityGood,
  sellCatch,
  sellRegionCatch,
  sellSeedStock,
  SpeciesConfig,
  speciesOf,
  stockPlot,
  StormPhase,
  unlockRegion,
  WaterState,
} from '@aquaculture/index';
import { PlayerStore } from './player.store';

/** The clock of aquaculture: real time, so growth goes on while the game is closed. Tests put a fake one in. */
export const AQUA_CLOCK = new InjectionToken<() => number>('AQUA_CLOCK', { providedIn: 'root', factory: () => () => Date.now() });

/** Seed of a new game's random rolls; kept in the save. */
export const AQUA_SEED = new InjectionToken<() => number>('AQUA_SEED', {
  providedIn: 'root',
  factory: () => () => Math.floor(Math.random() * 0x7fffffff),
});

/** How often the screens see time go by; the simulation itself moves in ticks of `TICK_MS`. */
const UI_TICK_MS = 1000;

/** One plot as a screen shows it. */
export interface PlotView {
  id: string;
  kind: PlotKind;
  regionId: string;
  status: PlotStatus;
  species: SpeciesConfig | null;
  /** Species that can be stocked here. */
  allowed: SpeciesConfig[];
  /** 0..1. */
  growth: number;
  buildCost: number;
  /** Water score of the plot, 0..100. */
  score: number;
  reinforced: boolean;
  /** Food would be taken now. */
  canFeed: boolean;
  /** Time left before it is hungry; null when it never eats or is empty. */
  fedForMs: number | null;
}

/** One region as the map and its screen show it. */
export interface RegionView {
  config: RegionConfig;
  access: RegionAccess;
  maintenance: MaintenanceKind | null;
  storm: StormPhase;
  /** Time to the next storm during its warning, or to the end of the current one; null otherwise. */
  stormInMs: number | null;
  salinity: number | null;
  salinityGood: boolean;
  water: WaterState | null;
  load: RegionLoad;
  /** Produce of the region waiting to be sold. */
  catch: { species: SpeciesConfig; count: number }[];
  /** Seed stock owned for the species of the region, by species id: stocking uses one before paying. */
  seedStock: Record<string, number>;
}

/** Events of the simulation, numbered so a screen can tell a new batch from the last one. */
export interface AquaEventBatch {
  id: number;
  events: AquaEvent[];
}

/**
 * Aquaculture and the world map: the regions opened, the plots, the water, the storms and the catch. Wraps the pure
 * domain of `@aquaculture`: every action brings the simulation up to now, runs the domain function with the player's
 * coins and level, and only then pays (`PlayerStore`). Time alone never bumps `revision`, the signal the save follows:
 * the simulation replays from the last save, so only actions need writing.
 */
@Injectable()
export class AquacultureStore implements OnDestroy {
  public readonly config: AquaConfig = AQUA_CONFIG;

  private readonly _state: WritableSignal<AquaState>;
  private readonly _now: WritableSignal<number>;
  private readonly _revision = signal(0);
  private readonly _events = signal<AquaEventBatch>({ id: 0, events: [] });
  private readonly _regions = new Map<string, Signal<RegionView | null>>();
  private readonly _plots = new Map<string, Signal<PlotView[]>>();
  private _timer: ReturnType<typeof setInterval> | null = null;

  public readonly state: Signal<AquaState>;
  public readonly now: Signal<number>;
  /** Changes with each action that went through (not with time). */
  public readonly revision = this._revision.asReadonly();
  /** What the simulation did lately (storms, losses, plots ready or sick). */
  public readonly events = this._events.asReadonly();
  /** Every region of the map, in order. */
  public readonly regions = computed(() => this.config.regions.map((region) => this.region(region.id)()).filter((view): view is RegionView => view !== null));

  constructor(
    private readonly _player: PlayerStore,
    private readonly _zone: NgZone,
    @Inject(AQUA_CLOCK) private readonly _clock: () => number,
    @Inject(AQUA_SEED) private readonly _seed: () => number,
  ) {
    const now = this._clock();
    this._now = signal(now);
    this._state = signal(createAquaState(this.config, now, this._seed()));
    this.state = this._state.asReadonly();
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
    const { state, events } = advance(this._state(), now, this.config);
    if (state === this._state()) return;
    this._state.set(state);
    if (events.length > 0) this._events.update((last) => ({ id: last.id + 1, events }));
  }

  public region(regionId: string): Signal<RegionView | null> {
    let view = this._regions.get(regionId);
    if (!view) {
      view = computed(() => this._regionView(regionId));
      this._regions.set(regionId, view);
    }
    return view;
  }

  public plots(regionId: string): Signal<PlotView[]> {
    let views = this._plots.get(regionId);
    if (!views) {
      views = computed(() => this._plotViews(regionId));
      this._plots.set(regionId, views);
    }
    return views;
  }

  public isOpen(regionId: string): boolean {
    return this.region(regionId)()?.access.open ?? false;
  }

  public unlock(regionId: string): AquaResult {
    return this._apply((state, ctx) => unlockRegion(state, regionId, ctx));
  }

  public build(plotId: string): AquaResult {
    return this._apply((state, ctx) => buildPlot(state, plotId, ctx));
  }

  public stock(plotId: string, speciesId: string): AquaResult {
    return this._apply((state, ctx) => stockPlot(state, plotId, speciesId, ctx));
  }

  public feed(plotId: string): AquaResult {
    return this._apply((state, ctx) => feedPlot(state, plotId, ctx));
  }

  public feedAll(regionId: string): AquaResult {
    return this._apply((state, ctx) => feedRegion(state, regionId, ctx));
  }

  /** Aerates the pond, or cleans one sea plot. */
  public maintain(regionId: string, plotId: string | null): AquaResult {
    return this._apply((state, ctx) => maintain(state, regionId, plotId, ctx));
  }

  public maintainAll(regionId: string): AquaResult {
    return this._apply((state, ctx) => maintainRegion(state, regionId, ctx));
  }

  public harvest(plotId: string): AquaResult {
    return this._apply((state, ctx) => harvestPlot(state, plotId, ctx));
  }

  public harvestAll(regionId: string): AquaResult {
    return this._apply((state, ctx) => harvestRegion(state, regionId, ctx));
  }

  public reinforce(plotId: string): AquaResult {
    return this._apply((state, ctx) => reinforcePlot(state, plotId, ctx));
  }

  public sell(speciesId: string, quantity: number): AquaResult {
    return this._apply((state, ctx) => sellCatch(state, speciesId, quantity, ctx));
  }

  public sellAll(regionId: string): AquaResult {
    return this._apply((state, ctx) => sellRegionCatch(state, regionId, ctx));
  }

  /** Buys seed stock in the Aqua Store. */
  public buySeedStock(speciesId: string, quantity: number): AquaResult {
    return this._apply((state, ctx) => buySeedStock(state, speciesId, quantity, ctx));
  }

  /** Sells seed stock back to the Aqua Store at `rate` of its price. */
  public sellSeedStock(speciesId: string, quantity: number, rate: number): AquaResult {
    return this._apply((state, ctx) => sellSeedStock(state, speciesId, quantity, rate, ctx));
  }

  /** The state to save: plain JSON. */
  public toSave(): AquaState {
    return this._state();
  }

  /** Puts a save back (repaired, never thrown on) and runs the time that went by since. Returns whether it was a save. */
  public restore(data: unknown): boolean {
    const now = this._clock();
    const repaired = repairAquaState(data, this.config, now, this._seed());
    const { state } = advance(repaired, now, this.config);
    this._now.set(now);
    this._state.set(state);
    return typeof data === 'object' && data !== null && (data as { version?: unknown }).version === repaired.version;
  }

  private _apply(action: (state: AquaState, ctx: ActionContext) => AquaResult): AquaResult {
    this.tick();
    const wallet = this._player.state();
    const result = action(this._state(), { config: this.config, now: this._now(), coins: wallet.silver, level: this._player.unlockLevel() });
    if (!result.ok) return result;
    if (result.cost > 0 && !this._player.spend('silver', result.cost)) return { ok: false, error: { code: 'coins', need: result.cost - wallet.silver } };
    if (result.earned > 0) this._player.earn('silver', result.earned);
    this._state.set(result.state);
    if (result.xp > 0) this._player.gainXp(result.xp);
    this._revision.update((n) => n + 1);
    return result;
  }

  private _regionView(regionId: string): RegionView | null {
    const region = regionOf(this.config, regionId);
    if (!region) return null;
    const state = this._state();
    const now = this._now();
    const wallet = this._player.state();
    const storm = regionStorm(this.config, state, regionId, now);
    const stormState = state.storms[regionId];
    const stormInMs = !stormState || storm === 'calm' ? null : Math.max(0, (storm === 'storm' ? (stormState.endsAt ?? now) : stormState.nextAt) - now);
    return {
      config: region,
      access: regionAccess(this.config, state, regionId, this._player.unlockLevel(), wallet.silver),
      maintenance: maintenanceOf(region),
      storm,
      stormInMs,
      salinity: region.salinity ? salinityAt(region.salinity, now) : null,
      salinityGood: region.salinity ? salinityGood(region.salinity, now) : true,
      water: state.water[regionId] ?? null,
      load: regionLoad(this.config, state, region),
      catch: regionSpecies(this.config, regionId)
        .map((species) => ({ species, count: state.catch[species.id] ?? 0 }))
        .filter((entry) => entry.count > 0),
      seedStock: Object.fromEntries(regionSpecies(this.config, regionId).map((species) => [species.id, state.juveniles[species.id] ?? 0])),
    };
  }

  private _plotViews(regionId: string): PlotView[] {
    const region = regionOf(this.config, regionId);
    if (!region) return [];
    const state = this._state();
    const now = this._now();
    return region.plots.map((plot) => {
      const saved = state.plots[plot.id];
      const species = speciesOf(this.config, saved?.speciesId ?? null) ?? null;
      const feeds = !!species && species.feedLastsMs !== null;
      return {
        id: plot.id,
        kind: plot.kind,
        regionId,
        status: plotStatus(this.config, state, plot.id, now),
        species,
        allowed: plot.species.map((id) => speciesOf(this.config, id)).filter((entry): entry is SpeciesConfig => !!entry),
        growth: saved?.growth ?? 0,
        buildCost: plot.buildCost,
        score: Math.round(plotScore(this.config, state, region, plot.id, now)),
        reinforced: saved?.reinforced ?? false,
        canFeed: !!saved && canFeed(species ?? undefined, saved, now),
        fedForMs: feeds && saved ? Math.max(0, saved.fedUntil - now) : null,
      };
    });
  }
}
