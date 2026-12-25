import { AnimalState } from '../model/livestock.types';
import { Animal, AnimalStep, Conditions, clamp } from './animal';

const MINUTE = 60_000;

/**
 * Pigs: make no product. They put on weight while fed and well (`behavior.weightGain` over the growth time, from
 * `startWeight` up to `maxWeight`), lose it while starving, and sell for their price times their weight once grown. They
 * like their mud: a dirty pen does not spoil their mood (`behavior.mudLover`), though it still makes them ill.
 */
export class Swine extends Animal {
  private _behavior(key: string, fallback: number): number {
    return this.species.behavior?.[key] ?? fallback;
  }

  public weight(animal: AnimalState): number {
    return animal.traits['weight'] ?? this._behavior('startWeight', 1);
  }

  protected override initTraits(animal: AnimalState): void {
    animal.traits['weight'] = this._behavior('startWeight', 1);
  }

  protected override dirtyBothers(): boolean {
    return this._behavior('mudLover', 0) === 0;
  }

  protected override onStep(animal: AnimalState, _conditions: Conditions, speed: number, step: AnimalStep): void {
    const min = this._behavior('minWeight', 0.5);
    const max = this._behavior('maxWeight', 1.3);
    const perMinute = this._behavior('weightGain', 1) / (this.species.growthMs / MINUTE);
    const change = animal.hunger >= 100 ? -perMinute : perMinute * speed;
    animal.traits['weight'] = clamp(this.weight(animal) + change * step.minutes, min, max);
  }

  protected override valueFactor(animal: AnimalState): number {
    return this.weight(animal);
  }
}
