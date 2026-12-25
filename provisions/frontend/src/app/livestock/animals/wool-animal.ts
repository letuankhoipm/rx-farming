import { AnimalState, LivestockTuning } from '../model/livestock.types';
import { Animal, Conditions } from './animal';

/**
 * Sheep: grow a fleece while grown and keep it on until the pen is collected (sheared), so a sheep holds one fleece at a
 * time and the pen's storage is not used. The fleece still grows, at half speed, while the sheep is hungry.
 */
export class WoolAnimal extends Animal {
  public override holdsProduct(): boolean {
    return true;
  }

  /** How full the fleece is, 0..1: what the map draws. */
  public fleece(animal: AnimalState): number {
    return this.isGrown(animal) ? animal.product : 0;
  }

  protected override productionSpeed(animal: AnimalState, conditions: Conditions, speed: number, tuning: LivestockTuning): number {
    if (!this.isGrown(animal) || animal.sick) return 0;
    // The fleece minds hunger less than milk or eggs do: half speed instead of `hungrySpeed`.
    return conditions.hungry ? (speed / tuning.hungrySpeed) * 0.5 : speed;
  }
}
