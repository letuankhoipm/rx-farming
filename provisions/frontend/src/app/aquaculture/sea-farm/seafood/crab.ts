import { SeaBatch } from '../model/sea-farm.types';
import { Crustacean } from './crustacean';
import { chanceIn, clamp, ROLL, SeafoodStep } from './seafood';

/**
 * Crabs walk the seabed and are stocked sparsely. Crowded or hungry, they fight: a fight kills a crab (soft-shelled ones
 * die more easily without a shelter) or tears off a claw, which grows back at the next molt. A molt also leaves the crab
 * empty of meat for a while. They are graded by weight and meat fullness.
 */
export class Crab extends Crustacean {
  private behavior(key: string, fallback: number): number {
    return this.species.behavior?.[key] ?? fallback;
  }

  /** Crabs of the batch missing a claw. */
  public clawless(batch: SeaBatch): number {
    return Math.min(batch.count, batch.traits['clawless'] ?? 0);
  }

  /** Meat fullness, 0..100. */
  public meat(batch: SeaBatch): number {
    return clamp(batch.traits['meat'] ?? 0);
  }

  /** Weight score, 0..100: quality, less for missing claws. */
  public weight(batch: SeaBatch): number {
    const quality = batch.traits['quality'] ?? 0;
    return clamp(quality * (1 - (0.3 * this.clawless(batch)) / Math.max(1, batch.count)));
  }

  /** Chance per minute of a fight: crowding counts double, hunger once; a shelter halves it. */
  public fightChance(batch: SeaBatch, hungry: boolean, step: SeafoodStep): number {
    if (batch.count < 2) return 0;
    const pressure = Math.max(0, this.crowding(batch) - 1) * 2 + (hungry ? 1 : 0);
    return this.behavior('aggression', 0) * pressure * (step.gear.has('shelter') ? 0.5 : 1);
  }

  protected override initTraits(batch: SeaBatch): void {
    batch.traits['clawless'] = 0;
    batch.traits['meat'] = this.behavior('meatStart', 60);
  }

  protected override onStep(batch: SeaBatch, hungry: boolean, step: SeafoodStep): void {
    if (!hungry && !batch.sick) batch.traits['meat'] = clamp(this.meat(batch) + this.behavior('meatPerMinute', 0) * step.minutes);
    if (step.roll(ROLL.fight) >= chanceIn(this.fightChance(batch, hungry, step), step.minutes)) return;
    const soft = this.isSoftShell(batch, step.t) && !step.gear.has('shelter');
    const killed = step.roll(ROLL.fightKill) < this.behavior('killChance', 0) * (soft ? 2 : 1);
    if (killed) {
      batch.count -= 1;
      batch.traits['clawless'] = this.clawless(batch);
    } else {
      batch.traits['clawless'] = Math.min(batch.count, this.clawless(batch) + 1);
    }
    step.events.push({ type: 'fight', tile: step.tile, speciesId: this.id, killed });
  }

  /** A new shell: lost claws grow back, and the crab is empty of meat until it fills its new shell. */
  protected override onMolt(batch: SeaBatch): void {
    batch.traits['clawless'] = 0;
    batch.traits['meat'] = this.behavior('meatAfterMolt', 25);
  }

  public override grade(batch: SeaBatch): string {
    const meat = this.meat(batch);
    if (meat >= 80 && this.weight(batch) >= 65) return 'premium';
    return meat >= 50 ? 'standard' : 'watery';
  }

  protected override movingShare(): number {
    return 0.4;
  }
}
