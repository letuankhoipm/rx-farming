import { SHOP_CATALOG, ShopCatalog } from '@modules/shop/shop-catalog.func';
import { buildSupplyGroups, fertilizerEffect, SUPPLY_TABS, supplyTotal } from './inventory-item.func';

describe('inventory items', () => {
  const stock = (counts: Record<string, number>) => (itemId: string) => counts[itemId] ?? 0;

  it('always lists both tabs, fertilizer then pesticide, as the shop does', () => {
    expect(SUPPLY_TABS).toEqual(['fertilizer', 'pesticide']);
    expect(buildSupplyGroups(stock({})).map((group) => group.id)).toEqual(['fertilizer', 'pesticide']);
    expect(buildSupplyGroups(stock({})).every((group) => group.items.length === 0)).toBeTrue();
  });

  it('keeps only what is in stock, in catalogue order, with the units and the details of the catalogue', () => {
    const [fertilizer, pesticide] = buildSupplyGroups(stock({ fertilizer_phosphate: 1, fertilizer_organic: 4, pesticide_sulphur: 2, apple: 9 }));
    expect(fertilizer.items.map((item) => [item.itemId, item.count])).toEqual([
      ['fertilizer_organic', 4],
      ['fertilizer_phosphate', 1],
    ]);
    const organic = SHOP_CATALOG.fertilizers.find((entry) => entry.id === 'organic')!;
    expect(fertilizer.items[0]).toEqual({
      itemId: 'fertilizer_organic',
      tab: 'fertilizer',
      name: organic.name,
      count: 4,
      image: organic.image,
      color: organic.color,
      effect: organic.effect,
      durationDays: organic.durationDays,
    });
    expect(pesticide.items.map((item) => [item.itemId, item.tab, item.count])).toEqual([['pesticide_sulphur', 'pesticide', 2]]);
  });

  it('follows the catalogue: a new supply needs no code change', () => {
    const catalog: ShopCatalog = {
      ...SHOP_CATALOG,
      pesticides: [{ id: 'neem', name: { en: 'Neem oil', vi: 'Dầu neem' }, effect: { en: 'x', vi: 'x' }, price: 10, color: '#0a0' }],
    };
    const [, pesticide] = buildSupplyGroups(stock({ pesticide_neem: 5, pesticide_sulphur: 2 }), catalog);
    expect(pesticide.items.map((item) => [item.itemId, item.count, item.image])).toEqual([['pesticide_neem', 5, undefined]]);
  });

  describe('fertilizerEffect', () => {
    it('reads what each fertilizer of the shop does from its description', () => {
      expect(fertilizerEffect('fertilizer_organic')).toEqual({ kind: 'growth', rate: 0.1, days: 5 });
      expect(fertilizerEffect('fertilizer_compost')).toEqual({ kind: 'growth', rate: 0.1, days: 10 });
      expect(fertilizerEffect('fertilizer_npk')).toEqual({ kind: 'yield', rate: 0.2, days: 7 });
      expect(fertilizerEffect('fertilizer_phosphate')).toEqual({ kind: 'growth', rate: 0.2, days: 5 });
    });

    it('matches the numbers the shop shows in each effect text', () => {
      for (const entry of SHOP_CATALOG.fertilizers) {
        const effect = fertilizerEffect(`fertilizer_${entry.id}`)!;
        expect(entry.effect.en).toContain(`+${Math.round(effect.rate * 100)}%`);
      }
    });

    it('is null for a pesticide, an unknown item, and an entry without a usable rate or duration', () => {
      expect(fertilizerEffect('pesticide_sulphur')).toBeNull();
      expect(fertilizerEffect('fertilizer_gold')).toBeNull();
      const [organic] = SHOP_CATALOG.fertilizers;
      const broken = (changes: object): ShopCatalog => ({ ...SHOP_CATALOG, fertilizers: [{ ...organic, ...changes }] });
      expect(fertilizerEffect('fertilizer_organic', broken({ rate: undefined }))).toBeNull();
      expect(fertilizerEffect('fertilizer_organic', broken({ durationDays: undefined }))).toBeNull();
      expect(fertilizerEffect('fertilizer_organic', broken({ kind: 'soil' }))).toBeNull();
    });

    it('follows the catalogue: a new fertilizer needs no code change', () => {
      const catalog: ShopCatalog = {
        ...SHOP_CATALOG,
        fertilizers: [{ id: 'guano', name: { en: 'Guano', vi: 'Phân dơi' }, kind: 'yield', rate: 0.5, effect: { en: 'x', vi: 'x' }, durationDays: 3, price: 10, color: '#000' }],
      };
      expect(fertilizerEffect('fertilizer_guano', catalog)).toEqual({ kind: 'yield', rate: 0.5, days: 3 });
    });
  });

  it('adds up every unit of every tab', () => {
    expect(supplyTotal(buildSupplyGroups(stock({ fertilizer_npk: 3, fertilizer_compost: 1, pesticide_sulphur: 2 })))).toBe(6);
    expect(supplyTotal(buildSupplyGroups(stock({})))).toBe(0);
  });
});
