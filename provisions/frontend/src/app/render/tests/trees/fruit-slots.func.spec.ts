import { selectFruitSlots, slotJitter, variantTint } from '@render/trees/fruit-slots.func';

describe('fruit slots', () => {
  it('selects the same slots for the same (seed, x, y)', () => {
    expect(selectFruitSlots(8, 6, 1337, 4, 9)).toEqual(selectFruitSlots(8, 6, 1337, 4, 9));
  });

  it('selects distinct, in-range slots', () => {
    const picked = selectFruitSlots(8, 6, 1, 2, 3);
    expect(new Set(picked).size).toBe(6);
    expect(picked.every((i) => i >= 0 && i < 8)).toBeTrue();
  });

  it('different tiles shuffle differently', () => {
    const orders = new Set<string>();
    for (let x = 0; x < 10; x++) orders.add(selectFruitSlots(8, 8, 1337, x, 0).join());
    expect(orders.size).toBeGreaterThan(1);
  });

  it('growing the count only adds slots', () => {
    const three = selectFruitSlots(8, 3, 5, 1, 1);
    const six = selectFruitSlots(8, 6, 5, 1, 1);
    expect(six.slice(0, 3)).toEqual(three);
  });

  it('clamps the count to the available slots and handles empty / zero', () => {
    expect(selectFruitSlots(4, 10, 1, 0, 0).length).toBe(4);
    expect(selectFruitSlots(0, 3, 1, 0, 0)).toEqual([]);
    expect(selectFruitSlots(4, 0, 1, 0, 0)).toEqual([]);
    expect(selectFruitSlots(4, -2, 1, 0, 0)).toEqual([]);
  });

  it('jitter is stable and stays within the amount', () => {
    for (let i = 0; i < 20; i++) {
      const a = slotJitter(1337, 3, 4, i, 0.04);
      expect(a).toEqual(slotJitter(1337, 3, 4, i, 0.04));
      expect(Math.abs(a.x)).toBeLessThanOrEqual(0.04);
      expect(Math.abs(a.y)).toBeLessThanOrEqual(0.04);
    }
  });

  it('jitter differs between slots and between trees', () => {
    expect(slotJitter(1, 0, 0, 0, 0.04)).not.toEqual(slotJitter(1, 0, 0, 1, 0.04));
    expect(slotJitter(1, 0, 0, 0, 0.04)).not.toEqual(slotJitter(1, 1, 0, 0, 0.04));
  });

  it('variantTint is white without variants and otherwise one of them, stable per tile', () => {
    expect(variantTint([], 1, 0, 0)).toBe(0xffffff);
    const colors = [0x111111, 0x222222, 0x333333];
    for (let x = 0; x < 10; x++) {
      expect(colors).toContain(variantTint(colors, 7, x, 2));
      expect(variantTint(colors, 7, x, 2)).toBe(variantTint(colors, 7, x, 2));
    }
  });
});
