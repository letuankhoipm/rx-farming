import { FruitSlot } from '@farming/index';
import { createSeededRandom, hash, hashUnit } from '@core/graphics/seeded-random.func';

/**
 * Indices of the slots to fill for `count` apples: the first `count` of a seeded shuffle, so the choice is stable
 * per tree (and growing `count` only adds slots, never moves existing ones).
 */
export function selectFruitSlots(slotCount: number, count: number, seed: number, x: number, y: number): number[] {
  const order = Array.from({ length: slotCount }, (_, i) => i);
  const rand = createSeededRandom(hash(seed, x, y));
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order.slice(0, Math.max(0, Math.min(count, slotCount)));
}

/** Stable per-slot offset within `±amount` tile units, derived from `(seed, x, y, slotIndex)`. */
export function slotJitter(seed: number, x: number, y: number, slotIndex: number, amount: number): FruitSlot {
  const unit = (salt: number) => (hashUnit(seed, x, y, salt) - 0.5) * 2 * amount;
  return { x: unit(slotIndex * 2 + 1), y: unit(slotIndex * 2 + 2) };
}

/** Per-tree canopy tint from the data's variant colours; white when none are given. */
export function variantTint(variantColors: readonly number[], seed: number, x: number, y: number): number {
  const NO_TINT = 0xffffff;
  return variantColors.length === 0 ? NO_TINT : variantColors[hash(seed, x, y) % variantColors.length];
}
