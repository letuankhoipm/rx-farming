import { CropRegistry, DEFAULT_CROPS } from '@farming/index';
import { buildShopItems, cartTotals, LAND_KEY, matchesSearch, resolveCart, SHOP_CATALOG, ShopCatalog } from './shop-catalog.func';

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

  it('puts one block of land on the land tab, at 10,000 denarius, with no soil types', () => {
    const land = buildShopItems(registry, 1).filter((i) => i.tab === 'land');
    expect(land.length).toBe(1);
    expect(land[0]).toEqual(jasmine.objectContaining({ key: LAND_KEY, price: 10000, currency: 'silver', itemId: null, locked: false }));
    expect(land[0].name.en).toBe('Land block');
  });

  it('takes the price of land from the catalogue', () => {
    const catalog: ShopCatalog = { ...SHOP_CATALOG, land: { ...SHOP_CATALOG.land, price: 250 } };
    expect(buildShopItems(registry, 1, catalog).find((i) => i.key === LAND_KEY)?.price).toBe(250);
  });

  it('lists no soil a seed prefers, since land has no soil types', () => {
    expect(buildShopItems(registry, 99).some((i) => 'soils' in i)).toBeFalse();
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
    expect(lines.length).toBe(1);
    expect(cartTotals(lines)).toEqual({ silver: 120, gold: 0 });
    expect(cartTotals(resolveCart([{ key: LAND_KEY, qty: 2 }, { key: 'pesticide:sulphur', qty: 1 }], items)).gold).toBe(0);
  });
});
