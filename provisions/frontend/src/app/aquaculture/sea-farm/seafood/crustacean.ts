import { SeaBatch, SeafoodAnimation, SeafoodMolt, SeaWater } from '../model/sea-farm.types';
import { AnimationQuery, clamp, Seafood, SeafoodStep } from './seafood';

const MINUTE = 60_000;

/** Share of the soft-shell time spent backing out of the old shell (the molting animation). */
const SHEDDING_SHARE = 0.4;

/**
 * Animals with a shell they outgrow: they molt a set number of times as they grow, each molt leaves the shell soft for
 * a while (more disease, and an easy victim, unless the tile has a shelter), and they feel low oxygen more than others.
 */
export class Crustacean extends Seafood {
  public get molt(): SeafoodMolt {
    return this.species.molt ?? { count: 0, softShellMinutes: 1, softRisk: 1 };
  }

  public get oxygenSensitivity(): number {
    return clamp(this.species.oxygenSensitivity ?? 0, 0, 1);
  }

  public get softShellMs(): number {
    return this.molt.softShellMinutes * MINUTE;
  }

  /** Growth (0..1) of each molt, spread evenly between stocking and harvest. */
  public moltPoints(): number[] {
    const count = this.molt.count;
    return Array.from({ length: count }, (_, i) => (i + 1) / (count + 1));
  }

  public isSoftShell(batch: SeaBatch, now: number): boolean {
    return batch.softUntil > now;
  }

  /** Hardness of the shell, 0..100: back to the species' value over the soft-shell time. */
  public shellHardness(batch: SeaBatch, now: number): number {
    const full = clamp(this.species.shellHardness ?? 50);
    if (!this.isSoftShell(batch, now)) return full;
    return full * (1 - (batch.softUntil - now) / this.softShellMs);
  }

  /** Low oxygen counts for more: a sensitivity of 1 feels twice the shortfall. */
  public override effectiveOxygen(water: SeaWater): number {
    return clamp(100 - (100 - water.oxygen) * (1 + this.oxygenSensitivity));
  }

  public override diseaseChance(batch: SeaBatch, score: number, step: SeafoodStep): number {
    const base = super.diseaseChance(batch, score, step);
    if (!this.isSoftShell(batch, step.t)) return base;
    const risk = step.gear.has('shelter') ? 1 + (this.molt.softRisk - 1) / 2 : this.molt.softRisk;
    return base * risk;
  }

  protected override extraHealth(_batch: SeaBatch, step: SeafoodStep): number {
    const { oxygenLow, oxygenDamage } = step.tuning;
    const oxygen = step.water.oxygen;
    return oxygen < oxygenLow ? -oxygenDamage * this.oxygenSensitivity * (1 - oxygen / oxygenLow) : 0;
  }

  /** Molts at every molt point the growth went past. */
  protected override onGrowth(batch: SeaBatch, from: number, to: number, step: SeafoodStep): void {
    this.moltPoints().forEach((point, index) => {
      if (from < point && to >= point && batch.molts <= index) this.shed(batch, step);
    });
  }

  private shed(batch: SeaBatch, step: SeafoodStep): void {
    batch.molts += 1;
    batch.softUntil = step.t + this.softShellMs;
    step.events.push({ type: 'molted', tile: step.tile, speciesId: this.id });
    this.onMolt(batch, step);
  }

  /** Called right after each molt. */
  protected onMolt(_batch: SeaBatch, _step: SeafoodStep): void {}

  /** Right after a molt some animals are still shedding; the rest behave as usual. */
  public override animationOf(batch: SeaBatch, query: AnimationQuery): SeafoodAnimation {
    if (this.isSoftShell(batch, query.now)) {
      const since = query.now - (batch.softUntil - this.softShellMs);
      if (since < this.softShellMs * SHEDDING_SHARE && query.index % 3 === 0) return 'molting';
    }
    return super.animationOf(batch, query);
  }
}
