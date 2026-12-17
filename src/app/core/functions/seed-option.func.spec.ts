import { CropRegistry, DEFAULT_CROPS, InMemoryInventory } from '@farming/index';
import { buildSeedOptions, seedLabel } from './seed-option.func';

describe('seed-option.func', () => {
  const registry = new CropRegistry([...DEFAULT_CROPS]);

  it('humanizes i18n-style display names', () => {
    expect(seedLabel('crop.apple_tree')).toBe('Apple Tree');
    expect(seedLabel('carrot')).toBe('Carrot');
  });

  it('returns nothing when the warehouse has no seeds', () => {
    expect(buildSeedOptions(registry, new InMemoryInventory())).toEqual([]);
  });

  it('tells how many bloom colours a flower seed gives, and nothing for the others', () => {
    const inventory = new InMemoryInventory();
    ['tulip_bulb', registry.all()[0].seedItemId].forEach((seed) => inventory.add(seed, 1));

    const [other, tulip] = buildSeedOptions(registry, inventory).sort((a, b) => Number(a.cropId === 'tulip') - Number(b.cropId === 'tulip'));

    expect(tulip.colors).toBe(9);
    expect('colors' in other).toBeFalse();
  });

  it('lists only seeds with a positive count, with their counts', () => {
    const inventory = new InMemoryInventory();
    const [first, , third] = registry.all();
    inventory.add(first.seedItemId, 3);
    inventory.add(third.seedItemId, 1);
    inventory.add('not_a_seed', 9);

    const options = buildSeedOptions(registry, inventory);

    expect(options.map((o) => [o.cropId, o.count])).toEqual([
      [first.id, 3],
      [third.id, 1],
    ]);
  });

  it('drops a seed once its count reaches zero', () => {
    const inventory = new InMemoryInventory();
    const seedItemId = registry.all()[0].seedItemId;
    inventory.add(seedItemId, 1);
    inventory.remove(seedItemId, 1);

    expect(buildSeedOptions(registry, inventory)).toEqual([]);
  });
});
