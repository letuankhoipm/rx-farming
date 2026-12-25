import { growthFactor } from '../../logic/water';
import {
  GearEffect,
  SeaBatch,
  SeaEvent,
  SeafoodAnimation,
  SeafoodCategory,
  SeafoodMotion,
  SeafoodSpecies,
  SeafoodStage,
  SeaTuning,
  SeaWater,
} from '../model/sea-farm.types';

const MINUTE = 60_000;

/** Growth this close to 1 is ready: adding up ticks leaves rounding dust. */
const READY_AT = 1 - 1e-9;

/** Where each roll of a step comes from, so they stay apart. */
export const ROLL = { disease: 1, death: 2, fight: 10, fightKill: 11 } as const;

/** What one tick of one tile gives a model besides its batch. */
export interface SeafoodStep {
  t: number;
  minutes: number;
  tile: number;
  water: SeaWater;
  tuning: SeaTuning;
  /** Effects of the equipment installed on the tile. */
  gear: ReadonlySet<GearEffect>;
  /** A number in [0, 1), the same for the same tick, tile and salt. */
  roll(salt: number): number;
  events: SeaEvent[];
}

/** What the Underwater View asks to pick the animation of one animal. */
export interface AnimationQuery {
  now: number;
  /** Place of the animal in the batch. */
  index: number;
  /** Food is in the water. */
  fed: boolean;
}

export function clamp(value: number, min = 0, max = 100): number {
  return Math.min(max, Math.max(min, value));
}

/** How far `value` is outside `[low, high]`. */
export function outside(value: number, [low, high]: [number, number]): number {
  return value < low ? low - value : value > high ? value - high : 0;
}

/** Chance that an event of `perMinute` happens at least once in `minutes`. */
export function chanceIn(perMinute: number, minutes: number): number {
  return 1 - Math.pow(1 - clamp(perMinute, 0, 1), minutes);
}

/**
 * A species brought to life from its data: the rules of one batch of it. Stateless (a flyweight): the batch is plain
 * JSON in the save and the model reads and changes it. `step` is a template; subclasses add their own behaviour through
 * the hooks (`onStep`, `onGrowth`, `extraHealth`, `diseaseChance`, `grade`, `animationOf`).
 */
export abstract class Seafood {
  constructor(public readonly species: SeafoodSpecies) {}

  public get id(): string {
    return this.species.id;
  }

  public get category(): SeafoodCategory {
    return this.species.category;
  }

  public get motion(): SeafoodMotion {
    return this.species.visual.motion;
  }

  // ------------------------------------------------------------ stocking

  /** Most animals one tile takes (a little over the density, at the cost of crowding). */
  public maxStock(tuning: SeaTuning): number {
    return Math.max(1, Math.floor(this.species.maxDensity * tuning.overstock));
  }

  public newBatch(count: number, now: number): SeaBatch {
    const batch: SeaBatch = {
      speciesId: this.species.id,
      count,
      stocked: count,
      growth: 0,
      health: clamp(this.species.health),
      hunger: 0,
      sick: false,
      stockedAt: now,
      fedAt: now,
      molts: 0,
      softUntil: 0,
      traits: { quality: 80 },
    };
    this.initTraits(batch);
    return batch;
  }

  /** Animals per tile over the density they like: above 1 the tile is crowded. */
  public crowding(batch: SeaBatch): number {
    return batch.count / this.species.maxDensity;
  }

  /** Weight of the batch on the water of its tile: full density of grown animals is 1. */
  public load(batch: SeaBatch): number {
    return this.crowding(batch) * (0.3 + 0.7 * batch.growth);
  }

  public stageOf(batch: SeaBatch): SeafoodStage {
    const stages = this.species.stages;
    let stage = stages[0];
    for (const candidate of stages) if (batch.growth >= candidate.at) stage = candidate;
    return stage;
  }

  // ------------------------------------------------------------ feeding

  public needsFeed(): boolean {
    return this.species.feedIntervalMs !== null && this.species.feedType !== null;
  }

  /** Units of feed one feeding of the batch takes. */
  public feedUnits(batch: SeaBatch): number {
    return this.needsFeed() ? Math.max(1, Math.ceil(batch.count * this.species.feedPerHead)) : 0;
  }

  public isHungry(batch: SeaBatch, tuning: SeaTuning): boolean {
    return this.needsFeed() && batch.hunger >= tuning.hungryAt;
  }

  public canFeed(batch: SeaBatch, tuning: SeaTuning): boolean {
    return this.needsFeed() && batch.hunger >= tuning.feedFrom;
  }

  /** Hunger gained per minute: a feeding interval brings a fed batch to `hungryAt`. */
  public hungerPerMinute(tuning: SeaTuning): number {
    const interval = this.species.feedIntervalMs;
    return interval === null ? 0 : (tuning.hungryAt / (interval / MINUTE)) * this.species.hungerRate;
  }

  // ------------------------------------------------------------ water

  /** Oxygen as this species feels it. */
  public effectiveOxygen(water: SeaWater): number {
    return water.oxygen;
  }

  /** How good the water is for the species, 0..100: the worse of oxygen and cleanliness, less salinity and heat outside its bands. */
  public waterScore(water: SeaWater, tuning: SeaTuning): number {
    const base = Math.min(this.effectiveOxygen(water), water.cleanliness);
    const penalty =
      outside(water.salinity, this.species.idealSalinity) * tuning.salinityPenalty + outside(water.temperature, this.species.idealTemperature) * tuning.temperaturePenalty;
    return clamp(base - Math.min(tuning.maxPenalty, penalty));
  }

  /** Speed of growth now, 1 at full speed. */
  public growthRate(batch: SeaBatch, score: number, _step: SeafoodStep): number {
    const crowding = this.crowding(batch);
    return growthFactor(score) * (crowding > 1 ? 1 / crowding : 1);
  }

  /** Chance per minute of falling sick. */
  public diseaseChance(batch: SeaBatch, score: number, step: SeafoodStep): number {
    const { sickBelow, sickPerMinute } = step.tuning;
    if (score >= sickBelow) return 0;
    return sickPerMinute * (1 - score / sickBelow) * (1 - this.species.diseaseResistance);
  }

  // ------------------------------------------------------------ one tick

  /** Runs one tick on the batch, in place. Returns false when the whole batch died. A ready batch waits for the harvest. */
  public step(batch: SeaBatch, step: SeafoodStep): boolean {
    if (batch.growth >= 1) return true;
    const { minutes, tuning } = step;
    const wasHungry = this.isHungry(batch, tuning);
    batch.hunger = clamp(batch.hunger + this.hungerPerMinute(tuning) * minutes);
    const hungry = this.isHungry(batch, tuning);
    if (hungry && !wasHungry) step.events.push({ type: 'hungry', tile: step.tile, speciesId: this.id });

    const score = this.waterScore(step.water, tuning);
    batch.health = clamp(batch.health + this.healthChange(batch, score, hungry, step) * minutes);

    if (!batch.sick && step.roll(ROLL.disease) < chanceIn(this.diseaseChance(batch, score, step), minutes)) {
      batch.sick = true;
      step.events.push({ type: 'fellSick', tile: step.tile, speciesId: this.id });
    }

    if (!hungry && !batch.sick) {
      const from = batch.growth;
      const to = Math.min(1, from + ((minutes * MINUTE) / this.species.growthMs) * this.growthRate(batch, score, step));
      batch.growth = to >= READY_AT ? 1 : to;
      this.onGrowth(batch, from, batch.growth, step);
      if (batch.growth >= 1) step.events.push({ type: 'ready', tile: step.tile, speciesId: this.id });
      this.followQuality(batch, score, hungry, step);
    }

    this.onStep(batch, hungry, step);
    return this.mortality(batch, step);
  }

  /** Health gained (or lost, below 0) per minute. */
  protected healthChange(batch: SeaBatch, score: number, hungry: boolean, step: SeafoodStep): number {
    const t = step.tuning;
    let change = 0;
    if (batch.hunger >= 100) change -= t.starveDamage;
    if (batch.sick) change -= t.sickDamage;
    if (score < 30) change -= t.poorWaterDamage;
    if (!batch.sick && !hungry && score >= 60) change += t.healthRecover;
    return change + this.extraHealth(batch, step);
  }

  /** More health change, for a species with needs of its own. */
  protected extraHealth(_batch: SeaBatch, _step: SeafoodStep): number {
    return 0;
  }

  /** Quality, the base of the grade, follows how well the batch is kept while it grows. */
  private followQuality(batch: SeaBatch, score: number, hungry: boolean, step: SeafoodStep): void {
    const crowding = this.crowding(batch);
    const target = clamp(score * (batch.health / 100) * (crowding > 1 ? 1 / crowding : 1) * (hungry ? 0.5 : 1));
    const quality = batch.traits['quality'] ?? 80;
    batch.traits['quality'] = quality + (target - quality) * Math.min(1, step.minutes / step.tuning.qualityMinutes);
  }

  /** Weak animals die off; at no health or no animal the batch is lost. */
  private mortality(batch: SeaBatch, step: SeafoodStep): boolean {
    const { dieBelow, diePerMinute } = step.tuning;
    if (batch.health > 0 && batch.health < dieBelow) {
      const expected = batch.count * diePerMinute * (1 - batch.health / dieBelow) * step.minutes;
      const deaths = Math.min(batch.count, Math.floor(expected) + (step.roll(ROLL.death) < expected % 1 ? 1 : 0));
      if (deaths > 0) {
        batch.count -= deaths;
        step.events.push({ type: 'died', tile: step.tile, speciesId: this.id, count: deaths });
      }
    }
    return batch.health > 0 && batch.count > 0;
  }

  // ------------------------------------------------------------ hooks

  /** Sets the traits a new batch of this model starts with. */
  protected initTraits(_batch: SeaBatch): void {}

  /** Called after growth moved from `from` to `to`. */
  protected onGrowth(_batch: SeaBatch, _from: number, _to: number, _step: SeafoodStep): void {}

  /** Called at the end of every tick, before the deaths are counted. */
  protected onStep(_batch: SeaBatch, _hungry: boolean, _step: SeafoodStep): void {}

  // ------------------------------------------------------------ harvest

  /** Grade id of the harvest (`SeaFarmConfig.grades`): A, B or C by quality. */
  public grade(batch: SeaBatch): string {
    const quality = batch.traits['quality'] ?? 0;
    return quality >= 75 ? 'A' : quality >= 45 ? 'B' : 'C';
  }

  /** Units of produce the whole batch gives: every tile is harvested as one batch. */
  public harvestUnits(batch: SeaBatch): number {
    return Math.max(1, Math.round(batch.count * this.species.yield));
  }

  // ------------------------------------------------------------ animation

  /** What one animal of the batch is doing now: sick, eating, else moving or resting in turns. */
  public animationOf(batch: SeaBatch, query: AnimationQuery): SeafoodAnimation {
    if ((batch.sick || batch.health < 35) && query.index % 3 !== 2) return 'sick';
    if (query.fed && this.needsFeed()) return 'eating';
    if (this.motion === 'sessile') return 'idle';
    const turn = Math.floor(query.now / 3000) + query.index * 7;
    return turn % 5 < this.movingShare() * 5 ? 'moving' : 'idle';
  }

  /** Share of the time an animal moves. */
  protected movingShare(): number {
    return 0.6;
  }
}
