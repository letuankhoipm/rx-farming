import {
  AquaConfig,
  AquaErrorCode,
  AquaResult,
  AquaState,
  AquaSuccess,
  PlotConfig,
  PlotState,
  PlotStatus,
  RegionConfig,
  SpeciesConfig,
} from '../model/aquaculture.types';
import { emptyPlot } from './aquaculture-sim';
import { maintenanceOf, plotOf, regionOf, speciesOf } from './lookup';
import { stormPhase, StormPhase } from './water';

/** What an action needs besides the state: the rules, the time and the player's wallet and level. */
export interface ActionContext {
  config: AquaConfig;
  now: number;
  coins: number;
  level: number;
}

/** A sea plot this dirty (or sick) is cleaned by "clean all". */
const CLEAN_ALL_BELOW = 90;

function fail(code: AquaErrorCode, need?: number): AquaResult {
  return { ok: false, error: need === undefined ? { code } : { code, need } };
}

function done(state: AquaState, changes: Partial<Omit<AquaSuccess, 'ok' | 'state'>> = {}): AquaSuccess {
  return { ok: true, state, cost: 0, earned: 0, xp: 0, gained: {}, ...changes };
}

function afford(ctx: ActionContext, cost: number): AquaResult | null {
  return cost > ctx.coins ? fail('coins', cost - ctx.coins) : null;
}

// ---------------------------------------------------------------- regions

export function isRegionOpen(config: AquaConfig, state: AquaState, regionId: string): boolean {
  const region = regionOf(config, regionId);
  return !!region && (region.unlock === null || state.unlocked.includes(region.id));
}

export interface RegionAccess {
  open: boolean;
  /** What opening it takes, and whether the player has it; null for a region open from the start. */
  unlock: { level: number; cost: number; levelOk: boolean; coinsOk: boolean } | null;
}

export function regionAccess(config: AquaConfig, state: AquaState, regionId: string, level: number, coins: number): RegionAccess {
  const region = regionOf(config, regionId);
  if (!region) return { open: false, unlock: null };
  const unlock = region.unlock ? { ...region.unlock, levelOk: level >= region.unlock.level, coinsOk: coins >= region.unlock.cost } : null;
  return { open: isRegionOpen(config, state, regionId), unlock };
}

/** Opens a region that is for sale: checks level, then coins. */
function unlockRegion(state: AquaState, regionId: string, ctx: ActionContext): AquaResult {
  const region = regionOf(ctx.config, regionId);
  if (!region) return fail('unknownRegion');
  if (!region.unlock || state.unlocked.includes(region.id)) return fail('alreadyUnlocked');
  if (ctx.level < region.unlock.level) return fail('level', region.unlock.level);
  const short = afford(ctx, region.unlock.cost);
  if (short) return short;
  return done({ ...state, unlocked: [...state.unlocked, region.id] }, { cost: region.unlock.cost });
}

export function regionStorm(config: AquaConfig, state: AquaState, regionId: string, now: number): StormPhase {
  return stormPhase(regionOf(config, regionId)?.storm, state.storms[regionId], now);
}

// ---------------------------------------------------------------- plots

export function needsFeed(species: SpeciesConfig | undefined): boolean {
  return !!species && species.feedLastsMs !== null;
}

export function isHungry(species: SpeciesConfig | undefined, plot: PlotState, now: number): boolean {
  return needsFeed(species) && now > plot.fedUntil;
}

/** Feeding is taken once half of the last feeding is used. */
export function canFeed(species: SpeciesConfig | undefined, plot: PlotState, now: number): boolean {
  if (!species || species.feedLastsMs === null || plot.growth >= 1) return false;
  return plot.fedUntil - now <= species.feedLastsMs / 2;
}

export function plotStatus(config: AquaConfig, state: AquaState, plotId: string, now: number): PlotStatus {
  const plot = state.plots[plotId];
  if (!plot?.built) return 'locked';
  const species = speciesOf(config, plot.speciesId);
  if (!species) return 'empty';
  if (plot.growth >= 1) return 'ready';
  if (plot.sick) return 'sick';
  return isHungry(species, plot, now) ? 'hungry' : 'growing';
}

interface PlotTarget {
  region: RegionConfig;
  config: PlotConfig;
  plot: PlotState;
}

/** The plot, in an open region; built unless `built` is false. */
function target(state: AquaState, plotId: string, ctx: ActionContext, built = true): PlotTarget | AquaResult {
  const ref = plotOf(ctx.config, plotId);
  const plot = state.plots[plotId];
  if (!ref || !plot) return fail('unknownPlot');
  if (!isRegionOpen(ctx.config, state, ref.region.id)) return fail('locked');
  if (built && !plot.built) return fail('notBuilt');
  return { region: ref.region, config: ref.plot, plot };
}

function isTarget(value: PlotTarget | AquaResult): value is PlotTarget {
  return 'plot' in value;
}

function withPlot(state: AquaState, plotId: string, plot: PlotState): AquaState {
  return { ...state, plots: { ...state.plots, [plotId]: plot } };
}

/** Builds a plot that is for sale (the upgrade of a region). */
function buildPlot(state: AquaState, plotId: string, ctx: ActionContext): AquaResult {
  const found = target(state, plotId, ctx, false);
  if (!isTarget(found)) return found;
  if (found.plot.built) return fail('alreadyBuilt');
  const short = afford(ctx, found.config.buildCost);
  if (short) return short;
  return done(withPlot(state, plotId, { ...found.plot, built: true }), { cost: found.config.buildCost });
}

/** Puts seed stock in an empty plot, one bought in the Aqua Store if there is one, else bought now; it comes fed. */
function stockPlot(state: AquaState, plotId: string, speciesId: string, ctx: ActionContext): AquaResult {
  const found = target(state, plotId, ctx);
  if (!isTarget(found)) return found;
  const species = speciesOf(ctx.config, speciesId);
  if (!species) return fail('unknownSpecies');
  if (found.plot.speciesId !== null) return fail('occupied');
  if (!found.config.species.includes(species.id)) return fail('speciesNotAllowed');
  if (regionStorm(ctx.config, state, found.region.id, ctx.now) === 'storm') return fail('storm');
  const owned = state.juveniles[species.id] ?? 0;
  const cost = owned > 0 ? 0 : species.seedCost;
  const short = afford(ctx, cost);
  if (short) return short;
  const plot: PlotState = { ...found.plot, speciesId: species.id, growth: 0, sick: false, fedUntil: ctx.now + (species.feedLastsMs ?? 0) };
  const next = withPlot(state, plotId, plot);
  return done(owned > 0 ? withJuveniles(next, species.id, -1) : next, { cost });
}

function withJuveniles(state: AquaState, speciesId: string, change: number): AquaState {
  const juveniles = { ...state.juveniles, [speciesId]: (state.juveniles[speciesId] ?? 0) + change };
  if (juveniles[speciesId] <= 0) delete juveniles[speciesId];
  return { ...state, juveniles };
}

/** Regions whose plots keep a species, in the order of the map. */
export function speciesRegions(config: AquaConfig, speciesId: string): RegionConfig[] {
  return config.regions.filter((region) => region.plots.some((plot) => plot.species.includes(speciesId)));
}

/** Whether a species can be kept now: at least one region that keeps it is open. */
export function speciesOpen(config: AquaConfig, state: AquaState, speciesId: string): boolean {
  return speciesRegions(config, speciesId).some((region) => isRegionOpen(config, state, region.id));
}

/** Buys seed stock in the Aqua Store, to stock plots later; refused while every region that keeps it is locked. */
function buySeedStock(state: AquaState, speciesId: string, quantity: number, ctx: ActionContext): AquaResult {
  const species = speciesOf(ctx.config, speciesId);
  if (!species) return fail('unknownSpecies');
  if (!Number.isInteger(quantity) || quantity < 1) return fail('quantity');
  if (!speciesOpen(ctx.config, state, species.id)) return fail('locked');
  const cost = species.seedCost * quantity;
  const short = afford(ctx, cost);
  if (short) return short;
  return done(withJuveniles(state, species.id, quantity), { cost });
}

/** Coins one seed stock sells back for, at `rate` of its price. */
export function seedStockSellPrice(species: SpeciesConfig, rate: number): number {
  return Math.floor(species.seedCost * rate);
}

/** Sells seed stock that is not needed back to the Aqua Store, at `rate` of its price. */
function sellSeedStock(state: AquaState, speciesId: string, quantity: number, rate: number, ctx: ActionContext): AquaResult {
  const species = speciesOf(ctx.config, speciesId);
  if (!species) return fail('unknownSpecies');
  const have = state.juveniles[species.id] ?? 0;
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > have) return fail('quantity');
  return done(withJuveniles(state, species.id, -quantity), { earned: seedStockSellPrice(species, rate) * quantity });
}

/** Feeds one plot; the food dirties the water. */
function feedPlot(state: AquaState, plotId: string, ctx: ActionContext): AquaResult {
  const found = target(state, plotId, ctx);
  if (!isTarget(found)) return found;
  const species = speciesOf(ctx.config, found.plot.speciesId);
  if (!species) return fail('empty');
  if (!needsFeed(species)) return fail('noFeed');
  if (!canFeed(species, found.plot, ctx.now)) return fail(found.plot.growth >= 1 ? 'notReady' : 'notHungry');
  if (regionStorm(ctx.config, state, found.region.id, ctx.now) === 'storm') return fail('storm');
  const short = afford(ctx, species.feedCost);
  if (short) return short;
  const dirt = ctx.config.water.feedDirt;
  const plot: PlotState = { ...found.plot, fedUntil: ctx.now + (species.feedLastsMs ?? 0) };
  let next = withPlot(state, plotId, found.region.kind === 'sea' ? { ...plot, cleanliness: Math.max(0, plot.cleanliness - dirt) } : plot);
  const water = next.water[found.region.id];
  if (water) next = { ...next, water: { ...next.water, [found.region.id]: { ...water, cleanliness: Math.max(0, water.cleanliness - dirt) } } };
  return done(next, { cost: species.feedCost });
}

/** Aerates a pond (oxygen full, cleaner water, its sick plots cured) or cleans one sea plot (clean and cured). */
function maintain(state: AquaState, regionId: string, plotId: string | null, ctx: ActionContext): AquaResult {
  const region = regionOf(ctx.config, regionId);
  if (!region) return fail('unknownRegion');
  if (!isRegionOpen(ctx.config, state, regionId)) return fail('locked');
  const kind = maintenanceOf(region);
  if (kind === 'aerate') {
    const water = state.water[region.id];
    const sick = region.plots.filter((plot) => state.plots[plot.id]?.sick);
    if (!water || (water.oxygen >= 100 && water.cleanliness >= 100 && sick.length === 0)) return fail('notNeeded');
    const short = afford(ctx, region.maintenanceCost);
    if (short) return short;
    const plots = { ...state.plots };
    for (const plot of sick) plots[plot.id] = { ...plots[plot.id], sick: false };
    const aerated = { oxygen: 100, cleanliness: Math.min(100, water.cleanliness + ctx.config.water.aerateClean) };
    return done({ ...state, plots, water: { ...state.water, [region.id]: aerated } }, { cost: region.maintenanceCost });
  }
  if (kind !== 'clean' || plotId === null) return fail('notNeeded');
  const found = target(state, plotId, ctx);
  if (!isTarget(found)) return found;
  if (found.region.id !== region.id) return fail('unknownPlot');
  if (found.plot.cleanliness >= 100 && !found.plot.sick) return fail('notNeeded');
  const short = afford(ctx, region.maintenanceCost);
  if (short) return short;
  return done(withPlot(state, plotId, { ...found.plot, cleanliness: 100, sick: false }), { cost: region.maintenanceCost });
}

/** Harvests a ready plot, or one at least half grown while a storm is coming (yield in proportion). */
function harvestPlot(state: AquaState, plotId: string, ctx: ActionContext): AquaResult {
  const found = target(state, plotId, ctx);
  if (!isTarget(found)) return found;
  const species = speciesOf(ctx.config, found.plot.speciesId);
  if (!species) return fail('empty');
  const growth = found.plot.growth;
  const storm = found.region.storm;
  const early = growth < 1 && !!storm && regionStorm(ctx.config, state, found.region.id, ctx.now) !== 'calm' && growth >= storm.earlyHarvestMin;
  if (growth < 1 && !early) return fail('notReady');
  const count = early ? Math.max(1, Math.floor(species.yield * growth)) : species.yield;
  const xp = early ? Math.floor(species.xp * growth) : species.xp;
  const next = withPlot(state, plotId, { ...emptyPlot(true), cleanliness: found.plot.cleanliness });
  return done({ ...next, catch: { ...next.catch, [species.id]: (next.catch[species.id] ?? 0) + count } }, { xp, gained: { [species.id]: count } });
}

/** Ties down a stocked plot of a stormy region: it survives the next storm. */
function reinforcePlot(state: AquaState, plotId: string, ctx: ActionContext): AquaResult {
  const found = target(state, plotId, ctx);
  if (!isTarget(found)) return found;
  const storm = found.region.storm;
  if (!storm) return fail('noStorm');
  if (found.plot.speciesId === null) return fail('empty');
  if (found.plot.reinforced) return fail('reinforced');
  if (regionStorm(ctx.config, state, found.region.id, ctx.now) === 'storm') return fail('storm');
  const short = afford(ctx, storm.reinforceCost);
  if (short) return short;
  return done(withPlot(state, plotId, { ...found.plot, reinforced: true }), { cost: storm.reinforceCost });
}

/** Sells `quantity` units of the catch of one species. */
function sellCatch(state: AquaState, speciesId: string, quantity: number, ctx: ActionContext): AquaResult {
  const species = speciesOf(ctx.config, speciesId);
  if (!species) return fail('unknownSpecies');
  const have = state.catch[species.id] ?? 0;
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > have) return fail('nothing');
  const left = { ...state.catch, [species.id]: have - quantity };
  if (left[species.id] === 0) delete left[species.id];
  return done({ ...state, catch: left }, { earned: quantity * species.price });
}

// ---------------------------------------------------------------- a whole region at once

/** Species a region keeps, in the order of its plots. */
export function regionSpecies(config: AquaConfig, regionId: string): SpeciesConfig[] {
  const ids = new Set((regionOf(config, regionId)?.plots ?? []).flatMap((plot) => plot.species));
  return config.species.filter((species) => ids.has(species.id));
}

/**
 * Runs one plot action on each of `plotIds` in turn, or none: the total cost is checked first, so a wallet that runs
 * out half way changes nothing.
 */
function runAll(state: AquaState, plotIds: string[], ctx: ActionContext, action: (state: AquaState, plotId: string, ctx: ActionContext) => AquaResult, cost: (plotId: string) => number): AquaResult {
  if (plotIds.length === 0) return fail('nothing');
  const total = plotIds.reduce((sum, id) => sum + cost(id), 0);
  const short = afford(ctx, total);
  if (short) return short;
  let result = done(state);
  for (const plotId of plotIds) {
    const step = action(result.state, plotId, { ...ctx, coins: ctx.coins - result.cost });
    if (!step.ok) return step;
    const gained = { ...result.gained };
    for (const [id, n] of Object.entries(step.gained)) gained[id] = (gained[id] ?? 0) + n;
    result = { ok: true, state: step.state, cost: result.cost + step.cost, earned: result.earned + step.earned, xp: result.xp + step.xp, gained };
  }
  return result;
}

function openRegion(state: AquaState, regionId: string, ctx: ActionContext): RegionConfig | AquaResult {
  const region = regionOf(ctx.config, regionId);
  if (!region) return fail('unknownRegion');
  return isRegionOpen(ctx.config, state, regionId) ? region : fail('locked');
}

function isRegion(value: RegionConfig | AquaResult): value is RegionConfig {
  return 'plots' in value;
}

/** Feeds every plot of the region that takes food now. */
function feedRegion(state: AquaState, regionId: string, ctx: ActionContext): AquaResult {
  const region = openRegion(state, regionId, ctx);
  if (!isRegion(region)) return region;
  if (regionStorm(ctx.config, state, regionId, ctx.now) === 'storm') return fail('storm');
  const ids = region.plots.filter((plot) => canFeed(speciesOf(ctx.config, state.plots[plot.id]?.speciesId ?? null), state.plots[plot.id], ctx.now)).map((plot) => plot.id);
  return runAll(state, ids, ctx, feedPlot, (id) => speciesOf(ctx.config, state.plots[id].speciesId)?.feedCost ?? 0);
}

/** Harvests every ready plot of the region. */
function harvestRegion(state: AquaState, regionId: string, ctx: ActionContext): AquaResult {
  const region = openRegion(state, regionId, ctx);
  if (!isRegion(region)) return region;
  const ids = region.plots.filter((plot) => plotStatus(ctx.config, state, plot.id, ctx.now) === 'ready').map((plot) => plot.id);
  return runAll(state, ids, ctx, harvestPlot, () => 0);
}

/** Aerates the pond, or cleans every stocked sea plot that is dirty or sick. */
function maintainRegion(state: AquaState, regionId: string, ctx: ActionContext): AquaResult {
  const region = openRegion(state, regionId, ctx);
  if (!isRegion(region)) return region;
  if (maintenanceOf(region) === 'aerate') return maintain(state, regionId, null, ctx);
  const ids = region.plots
    .filter((plot) => {
      const ref = state.plots[plot.id];
      return ref?.built && ref.speciesId !== null && (ref.sick || ref.cleanliness < CLEAN_ALL_BELOW);
    })
    .map((plot) => plot.id);
  return runAll(state, ids, ctx, (s, id, c) => maintain(s, regionId, id, c), () => region.maintenanceCost);
}

/** Sells all the catch of the species the region keeps. */
function sellRegionCatch(state: AquaState, regionId: string, ctx: ActionContext): AquaResult {
  const species = regionSpecies(ctx.config, regionId).filter((entry) => (state.catch[entry.id] ?? 0) > 0);
  if (species.length === 0) return fail('nothing');
  let result = done(state);
  for (const entry of species) {
    const step = sellCatch(result.state, entry.id, result.state.catch[entry.id], ctx);
    if (!step.ok) return step;
    result = { ...result, state: step.state, earned: result.earned + step.earned };
  }
  return result;
}

/** A player action on the water farms: what to do, and to which region, plot or species. */
export type AquaCommand =
  | { kind: 'unlockRegion'; regionId: string }
  | { kind: 'build'; plotId: string }
  | { kind: 'stock'; plotId: string; speciesId: string }
  | { kind: 'buySeedStock'; speciesId: string; quantity: number }
  | { kind: 'sellSeedStock'; speciesId: string; quantity: number; rate: number }
  | { kind: 'feed'; plotId: string }
  | { kind: 'maintain'; regionId: string; plotId: string | null }
  | { kind: 'harvest'; plotId: string }
  | { kind: 'reinforce'; plotId: string }
  | { kind: 'sellCatch'; speciesId: string; quantity: number }
  | { kind: 'feedRegion'; regionId: string }
  | { kind: 'harvestRegion'; regionId: string }
  | { kind: 'maintainRegion'; regionId: string }
  | { kind: 'sellRegionCatch'; regionId: string };

/** Runs one player action on a copy of the state; a refused one changes nothing. */
export function runAquaAction(state: AquaState, command: AquaCommand, ctx: ActionContext): AquaResult {
  switch (command.kind) {
    case 'unlockRegion':
      return unlockRegion(state, command.regionId, ctx);
    case 'build':
      return buildPlot(state, command.plotId, ctx);
    case 'stock':
      return stockPlot(state, command.plotId, command.speciesId, ctx);
    case 'buySeedStock':
      return buySeedStock(state, command.speciesId, command.quantity, ctx);
    case 'sellSeedStock':
      return sellSeedStock(state, command.speciesId, command.quantity, command.rate, ctx);
    case 'feed':
      return feedPlot(state, command.plotId, ctx);
    case 'maintain':
      return maintain(state, command.regionId, command.plotId, ctx);
    case 'harvest':
      return harvestPlot(state, command.plotId, ctx);
    case 'reinforce':
      return reinforcePlot(state, command.plotId, ctx);
    case 'sellCatch':
      return sellCatch(state, command.speciesId, command.quantity, ctx);
    case 'feedRegion':
      return feedRegion(state, command.regionId, ctx);
    case 'harvestRegion':
      return harvestRegion(state, command.regionId, ctx);
    case 'maintainRegion':
      return maintainRegion(state, command.regionId, ctx);
    case 'sellRegionCatch':
      return sellRegionCatch(state, command.regionId, ctx);
  }
}
