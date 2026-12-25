import { SeaBatch } from '../model/sea-farm.types';
import { Crustacean } from './crustacean';
import { SeafoodStep } from './seafood';

/** Density at or below which shrimp grow a size bigger. */
const ROOMY = 0.8;
const ROOMY_BONUS = 8;

/**
 * Shrimp swim in schools and are stocked densely; they grow fast but catch disease easily, more so when crowded. The
 * tile is harvested as one batch and graded by size: L, M or S.
 */
export class Shrimp extends Crustacean {
  /** Extra disease per minute for each full density over the limit. */
  public get crowdRisk(): number {
    return this.species.behavior?.['crowdRisk'] ?? 0;
  }

  public override diseaseChance(batch: SeaBatch, score: number, step: SeafoodStep): number {
    const crowded = Math.max(0, this.crowding(batch) - 1);
    return super.diseaseChance(batch, score, step) + this.crowdRisk * crowded * (1 - this.species.diseaseResistance);
  }

  /** Size of the shrimp, 0..100: the quality they were kept in, a bit more with room to grow. */
  public size(batch: SeaBatch): number {
    const quality = batch.traits['quality'] ?? 0;
    return Math.min(100, quality + (this.crowding(batch) <= ROOMY ? ROOMY_BONUS : 0));
  }

  public override grade(batch: SeaBatch): string {
    const size = this.size(batch);
    return size >= 75 ? 'L' : size >= 50 ? 'M' : 'S';
  }

  protected override movingShare(): number {
    return 0.8;
  }
}
