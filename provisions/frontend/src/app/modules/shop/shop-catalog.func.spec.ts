import { CropRegistry, DEFAULT_CROPS } from '@farming/index';
import { buildShopItems, cartTotals, matchesSearch, resolveCart } from './shop-catalog.func';

describe('shop catalogue', () => {
  const registry = new CropRegistry([...DEFAULT_CROPS]);

  it('puts every registry crop on sale, with a price, a Latin name or a default', () => {
    const seeds = buildShopItems(registry, 99).filter((i) => i.tab === 'seeds');
    expect(seeds.length).toBe(registry.all().length);
    expect(seeds.every((s) => s.price > 0 && s.growDays! >= 0 && !s.locked)).toBeTrue();
    expect(seeds.find((s) => s.id === 'olive_tree')?.latin).toBe('Olea europaea');
  });

  it('locks seeds above the player level', () => {
    expect(buildShopItems(registry, 1).some((i) => i.locked)).toBeTrue();
    expect(buildShopItems(registry, 99).some((i) => i.locked)).toBeFalse();
  });

  it('gives each of the four soils a price in aureus and the land tab four entries', () => {
    const soils = buildShopItems(registry, 1).filter((i) => i.tab === 'soil');
    expect(soils.map((s) => s.id)).toEqual(['latium', 'tiber', 'limestone', 'sand']);
    expect(soils.every((s) => s.currency === 'gold' && s.price === 10 && s.itemId === null)).toBeTrue();
  });

  it('finds a seed by Latin name, Vietnamese name without accents, or English name', () => {
    const olive = buildShopItems(registry, 99).find((i) => i.id === 'olive_tree')!;
    expect(matchesSearch(olive, 'olea')).toBeTrue();
    expect(matchesSearch(olive, 'o liu')).toBeTrue();
    expect(matchesSearch(olive, 'ô liu')).toBeTrue();
    expect(matchesSearch(olive, 'OLIVE')).toBeTrue();
    expect(matchesSearch(olive, 'tomato')).toBeFalse();
    expect(matchesSearch(olive, '  ')).toBeTrue();
  });

  it('drops cart lines whose item is gone and totals each currency apart', () => {
    const items = buildShopItems(registry, 99);
    const lines = resolveCart([{ key: 'seeds:olive_tree', qty: 2 }, { key: 'soil:sand', qty: 1 }, { key: 'x:y', qty: 1 }], items);
    expect(lines.length).toBe(2);
    expect(cartTotals(lines)).toEqual({ silver: 120, gold: 10 });
  });
});
