import { AnimalState, LivestockTuning } from '../model/livestock.types';
import { Animal, Conditions } from './animal';

/** Happiness from which a bird lays faster. */
const HAPPY_AT = 80;

/** Chickens and ducks: lay eggs while grown, faster while happy (`behavior.happyLayBonus`). */
export class Poultry extends Animal {
  /** How much faster a happy bird lays. */
  public get happyLayBonus(): number {
    return this.species.behavior?.['happyLayBonus'] ?? 0;
  }

  protected override productionSpeed(animal: AnimalState, conditions: Conditions, speed: number, tuning: LivestockTuning): number {
    const base = super.productionSpeed(animal, conditions, speed, tuning);
    return animal.happiness >= HAPPY_AT ? base * (1 + this.happyLayBonus) : base;
  }
}
