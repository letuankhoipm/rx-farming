import {
  AnimalAnimation,
  AnimalCategory,
  AnimalSpecies,
  AnimalStage,
  AnimalState,
  LivestockEvent,
  LivestockTuning,
  LivestockWeather,
} from '../model/livestock.types';

const MINUTE = 60_000;

/** Growth this close to 1 is grown: adding up ticks leaves rounding dust. */
const GROWN_AT = 1 - 1e-9;

/** Where each roll of a step comes from, so they stay apart. */
export const ROLL = { disease: 1 } as const;

/** The pen around an animal, as one tick sees it. */
export interface PenConditions {
  cleanliness: number;
  sheltered: boolean;
}

/** What one tick of one animal gives a model besides the animal. */
export interface AnimalStep {
  t: number;
  minutes: number;
  penId: number;
  pen: PenConditions;
  weather: LivestockWeather;
  tuning: LivestockTuning;
  /** Puts up to `amount` units of a product into the pen's storage; returns how many fitted. */
  store(itemId: string, amount: number): number;
  /** A number in [0, 1), the same for the same tick, pen, animal and salt. */
  roll(salt: number): number;
  events: LivestockEvent[];
}

/** What the map asks to pick the animation of one animal. */
export interface AnimationQuery {
  now: number;
  /** Place of the animal in its pen, so the animals of a pen do not all move at once. */
  index: number;
  sheltered: boolean;
  night: boolean;
  /** Products of this animal wait in the pen's storage. */
  stored: boolean;
}

export function clamp(value: number, min = 0, max = 100): number {
  return Math.min(max, Math.max(min, value));
}

/** Chance that an event of `perMinute` happens at least once in `minutes`. */
export function chanceIn(perMinute: number, minutes: number): number {
  return 1 - Math.pow(1 - clamp(perMinute, 0, 1), minutes);
}

/** How an animal is kept right now; every rule of a tick reads it. */
export interface Conditions {
  hungry: boolean;
  dirty: boolean;
  unhappy: boolean;
  /** Out in a storm, not sheltered. */
  storm: boolean;
  /** Sheltered while there is no storm. */
  cooped: boolean;
}

/**
 * A species brought to life from its data: the rules of one animal of it. Stateless (a flyweight): the animal is plain
 * JSON in the save and the model reads and changes it. `step` is a template; subclasses add their own behaviour through
 * the hooks (`onStep`, `productionSpeed`, `holdsProduct`, `valueFactor`, `isReady`, `dirtyBothers`...).
 */
export abstract class Animal {
  constructor(public readonly species: AnimalSpecies) {}

  public get id(): string {
    return this.species.id;
  }

  public get category(): AnimalCategory {
    return this.species.category;
  }

  // ------------------------------------------------------------ a new animal

  public newAnimal(id: number, now: number): AnimalState {
    const animal: AnimalState = {
      id,
      speciesId: this.species.id,
      growth: 0,
      health: clamp(this.species.health),
      hunger: 0,
      happiness: 80,
      sick: false,
      boughtAt: now,
      fedAt: now,
      product: 0,
      traits: {},
    };
    this.initTraits(animal);
    return animal;
  }

  public stageOf(animal: AnimalState): AnimalStage {
    let stage = this.species.stages[0];
    for (const candidate of this.species.stages) if (animal.growth >= candidate.at) stage = candidate;
    return stage;
  }

  public isGrown(animal: AnimalState): boolean {
    return animal.growth >= 1;
  }

  /** Drawn size now: the size of its stage, eased towards the next one. */
  public sizeOf(animal: AnimalState): number {
    const stages = this.species.stages;
    const index = stages.indexOf(this.stageOf(animal));
    const stage = stages[index];
    const next = stages[index + 1];
    if (!next || next.at <= stage.at) return stage.size;
    const t = clamp((animal.growth - stage.at) / (next.at - stage.at), 0, 1);
    return stage.size + (next.size - stage.size) * t;
  }

  // ------------------------------------------------------------ feeding

  public isHungry(animal: AnimalState, tuning: LivestockTuning): boolean {
    return animal.hunger >= tuning.hungryAt;
  }

  public willEat(animal: AnimalState, tuning: LivestockTuning): boolean {
    return animal.hunger >= tuning.feedFrom;
  }

  /** Units of feed one feeding of this animal takes. */
  public feedUnits(): number {
    return Math.max(1, Math.ceil(this.species.feedPerHead));
  }

  /** Hunger gained per minute: a feeding interval brings a fed animal to `hungryAt`. */
  public hungerPerMinute(tuning: LivestockTuning, weather: LivestockWeather): number {
    const base = (tuning.hungryAt / (this.species.feedIntervalMs / MINUTE)) * this.species.hungerRate;
    return weather === 'snowy' ? base * tuning.snowHunger : base;
  }

  public feed(animal: AnimalState, now: number): void {
    animal.hunger = 0;
    animal.fedAt = now;
  }

  // ------------------------------------------------------------ condition

  /** Does a dirty pen spoil its mood? Pigs like their mud. */
  protected dirtyBothers(): boolean {
    return true;
  }

  public conditions(animal: AnimalState, pen: PenConditions, weather: LivestockWeather, tuning: LivestockTuning): Conditions {
    return {
      hungry: this.isHungry(animal, tuning),
      dirty: pen.cleanliness < tuning.dirtyBelow,
      unhappy: animal.happiness < tuning.unhappyBelow,
      storm: weather === 'stormy' && !pen.sheltered,
      cooped: pen.sheltered && weather !== 'stormy',
    };
  }

  /** Speed of growth and production now, 1 at full speed; a sick animal does neither. */
  public speed(animal: AnimalState, conditions: Conditions, tuning: LivestockTuning): number {
    if (animal.sick) return 0;
    let speed = 1;
    if (conditions.hungry) speed *= tuning.hungrySpeed;
    if (conditions.dirty) speed *= tuning.dirtySpeed;
    if (conditions.unhappy) speed *= tuning.unhappySpeed;
    return speed;
  }

  /** Chance per minute of falling sick. */
  public diseaseChance(_animal: AnimalState, conditions: Conditions, tuning: LivestockTuning): number {
    let chance = tuning.sickBase;
    if (conditions.hungry) chance += tuning.sickHungry;
    if (conditions.dirty) chance += tuning.sickDirty;
    if (conditions.storm) chance += tuning.sickStorm;
    return chance * (1 - this.species.diseaseResistance);
  }

  // ------------------------------------------------------------ one tick

  /** Runs one tick on the animal, in place. Returns false when it died. */
  public step(animal: AnimalState, step: AnimalStep): boolean {
    const { minutes, tuning } = step;
    const wasHungry = this.isHungry(animal, tuning);
    animal.hunger = clamp(animal.hunger + this.hungerPerMinute(tuning, step.weather) * minutes);
    const conditions = this.conditions(animal, step.pen, step.weather, tuning);
    if (conditions.hungry && !wasHungry) step.events.push({ type: 'hungry', penId: step.penId, animalId: animal.id, speciesId: this.id });

    animal.health = clamp(animal.health + this.healthChange(animal, conditions, tuning) * minutes);
    animal.happiness = clamp(animal.happiness + this.happinessChange(animal, conditions, tuning) * minutes);

    if (!animal.sick && step.roll(ROLL.disease) < chanceIn(this.diseaseChance(animal, conditions, tuning), minutes)) {
      animal.sick = true;
      step.events.push({ type: 'fellSick', penId: step.penId, animalId: animal.id, speciesId: this.id });
    }

    const speed = this.speed(animal, conditions, tuning);
    if (speed > 0 && animal.growth < 1) {
      const to = animal.growth + ((minutes * MINUTE) / this.species.growthMs) * speed;
      animal.growth = to >= GROWN_AT ? 1 : to;
      if (animal.growth >= 1) step.events.push({ type: 'grown', penId: step.penId, animalId: animal.id, speciesId: this.id });
    }
    this.produce(animal, this.productionSpeed(animal, conditions, speed, tuning), step);
    this.onStep(animal, conditions, speed, step);
    return animal.health > 0;
  }

  /** Health gained (or lost, below 0) per minute. */
  protected healthChange(animal: AnimalState, conditions: Conditions, tuning: LivestockTuning): number {
    let change = 0;
    if (animal.hunger >= 100) change -= tuning.starveDamage;
    if (animal.sick) change -= tuning.sickDamage;
    if (conditions.storm) change -= tuning.stormDamage;
    if (change === 0 && !conditions.hungry && !conditions.dirty) change = tuning.healthRecover;
    return change;
  }

  /** Happiness gained (or lost) per minute. */
  protected happinessChange(animal: AnimalState, conditions: Conditions, tuning: LivestockTuning): number {
    let change = 0;
    if (conditions.hungry) change -= tuning.hungryUnhappy;
    if (conditions.dirty && this.dirtyBothers()) change -= tuning.dirtyUnhappy;
    if (animal.sick) change -= tuning.sickUnhappy;
    if (conditions.storm) change -= tuning.stormUnhappy;
    if (conditions.cooped) change -= tuning.coopedUnhappy;
    return change === 0 ? tuning.happyRecover : change;
  }

  // ------------------------------------------------------------ products

  public makesProduct(): boolean {
    return this.species.product !== null;
  }

  /** Speed of production now; only a grown animal makes anything. */
  protected productionSpeed(animal: AnimalState, _conditions: Conditions, speed: number, _tuning: LivestockTuning): number {
    return this.isGrown(animal) && this.makesProduct() ? speed : 0;
  }

  /**
   * Does the animal keep its product on itself until it is collected (a fleece) instead of putting it in the pen's
   * storage (an egg)?
   */
  public holdsProduct(): boolean {
    return false;
  }

  /** Moves product progress on; a finished product goes to the storage, or waits at 1 while it is full. */
  private produce(animal: AnimalState, speed: number, step: AnimalStep): void {
    const product = this.species.product;
    if (!product || speed <= 0) return;
    animal.product = Math.min(1, animal.product + (step.minutes / product.minutes) * speed);
    if (animal.product < 1 || this.holdsProduct()) return;
    if (step.store(product.itemId, product.amount) > 0) animal.product = 0;
  }

  /** Units the animal gives when its pen is collected (only one that holds its product). Resets it. */
  public takeHeld(animal: AnimalState): number {
    const product = this.species.product;
    if (!product || !this.holdsProduct() || animal.product < 1) return 0;
    animal.product = 0;
    return product.amount;
  }

  /** Is there something to collect from this animal, or is it ready for sale (an animal sold for its meat)? */
  public isReady(animal: AnimalState, stored: boolean): boolean {
    if (!this.makesProduct()) return this.isGrown(animal);
    return this.holdsProduct() ? animal.product >= 1 : stored && this.isGrown(animal);
  }

  // ------------------------------------------------------------ sale

  /** Multiplies the sell price: what the model makes of the animal's build. */
  protected valueFactor(_animal: AnimalState): number {
    return 1;
  }

  /** Coins the animal sells for now: its price, less while young, poorly or unhappy. */
  public sellValue(animal: AnimalState, tuning: LivestockTuning): number {
    const age = tuning.youngSellShare + (1 - tuning.youngSellShare) * clamp(animal.growth, 0, 1);
    const condition = 0.6 + 0.4 * ((animal.health + animal.happiness) / 200);
    return Math.max(1, Math.round(this.species.sellPrice * age * condition * this.valueFactor(animal)));
  }

  // ------------------------------------------------------------ hooks

  /** Sets the traits a new animal of this model starts with. */
  protected initTraits(_animal: AnimalState): void {}

  /** Called at the end of every tick. */
  protected onStep(_animal: AnimalState, _conditions: Conditions, _speed: number, _step: AnimalStep): void {}

  // ------------------------------------------------------------ animation

  /** What the animal is doing now: sick, asleep, eating, showing its product, else walking or standing in turns. */
  public animationOf(animal: AnimalState, query: AnimationQuery, tuning: LivestockTuning): AnimalAnimation {
    if (animal.sick || animal.health < 30) return 'sick';
    if (query.sheltered || query.night) return 'sleep';
    if (query.now - animal.fedAt < tuning.eatingMs) return 'eat';
    const turn = Math.floor(query.now / 2500) + query.index * 7;
    if (this.isReady(animal, query.stored) && turn % 4 === 0) return 'ready';
    return turn % 5 < 3 ? 'walk' : 'idle';
  }
}
