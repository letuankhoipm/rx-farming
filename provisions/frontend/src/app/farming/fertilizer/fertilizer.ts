import { CropInstance, FertilizerEffect } from '../model/types';

/** A usable effect: a known kind, a rate above 0 and at least one whole day. Data from outside is checked with it. */
export function isFertilizerEffect(effect: Partial<FertilizerEffect> | null | undefined): effect is FertilizerEffect {
  return (
    !!effect &&
    (effect.kind === 'growth' || effect.kind === 'yield') &&
    typeof effect.rate === 'number' &&
    Number.isFinite(effect.rate) &&
    effect.rate > 0 &&
    Number.isInteger(effect.days) &&
    (effect.days as number) >= 1
  );
}

/** Factor of a day's growth from the fertilizer on the crop: `1 + rate` while a growth fertilizer works, else 1. */
export function fertilizerGrowthRate(crop: CropInstance): number {
  const fertilizer = crop.fertilizer;
  return fertilizer?.kind === 'growth' && fertilizer.daysLeft > 0 ? 1 + fertilizer.rate : 1;
}

/** A harvest of `quantity` with the yield fertilizer on the crop, rounded to whole units; unchanged without one. */
export function fertilizedYield(quantity: number, crop: CropInstance): number {
  const fertilizer = crop.fertilizer;
  return fertilizer?.kind === 'yield' && fertilizer.daysLeft > 0 ? Math.round(quantity * (1 + fertilizer.rate)) : quantity;
}
