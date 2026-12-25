import { AnimalState, LivestockTuning } from '../model/livestock.types';
import { Animal, Conditions } from './animal';

/** Cows: give milk while grown, and none at all while hungry. */
export class Cattle extends Animal {
  protected override productionSpeed(animal: AnimalState, conditions: Conditions, speed: number, tuning: LivestockTuning): number {
    return conditions.hungry ? 0 : super.productionSpeed(animal, conditions, speed, tuning);
  }
}
