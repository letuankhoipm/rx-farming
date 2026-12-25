import { AnimalDataEntry } from '../model/livestock.types';
import { AnimalCatalog } from './animal-catalog';

describe('AnimalCatalog', () => {
  it('reads the five species of the game, each layered over its prototype', () => {
    const catalog = new AnimalCatalog();
    expect(catalog.problems).toEqual([]);
    expect(catalog.all().map((species) => species.id)).toEqual(['chicken', 'duck', 'cow', 'pig', 'sheep']);
    const duck = catalog.get('duck')!;
    // From the poultry prototype, with what the duck changes.
    expect(duck.category).toBe('poultry');
    expect(duck.model).toBe('poultry');
    expect(duck.feedType).toBe('feed:grain');
    expect(duck.growthMinutes).toBe(18);
    expect(duck.growthMs).toBe(18 * 60_000);
    expect(duck.stages.map((stage) => stage.id)).toEqual(['chick', 'pullet', 'adult']);
    expect(catalog.get('pig')!.product).toBeNull();
    expect(catalog.forPen('cow_barn').map((species) => species.id)).toEqual(['cow']);
  });

  it('reports a bad entry, an unknown prototype or a duplicate id, and leaves it out', () => {
    const good: AnimalDataEntry = {
      id: 'goat',
      prototype: 'cattle',
      name: { en: 'Goat', vi: 'Dê' },
      pen: 'sheep_pen',
      cost: 120,
      sellPrice: 200,
      visual: { color: '#ddd', accent: '#333' },
    };
    const catalog = new AnimalCatalog([
      good,
      { ...good, id: 'bad_cost', cost: -1 },
      { ...good, id: 'ghost', prototype: 'dragon' },
      { ...good },
      { id: 'no_name', prototype: 'poultry', pen: 'chicken_coop', cost: 1, sellPrice: 1, visual: { color: '#fff', accent: '#000' } },
    ]);
    expect(catalog.all().map((species) => species.id)).toEqual(['goat']);
    // The unknown prototype is reported twice: the missing layer, then the fields it would have given.
    expect(catalog.problems.length).toBe(5);
    expect(catalog.problems.some((p) => p.startsWith('bad_cost') && p.includes('bad cost'))).toBeTrue();
    expect(catalog.problems.some((p) => p.startsWith('ghost') && p.includes('unknown prototype'))).toBeTrue();
    expect(catalog.problems.some((p) => p.includes('duplicate id'))).toBeTrue();
    expect(catalog.problems.some((p) => p.startsWith('no_name') && p.includes('bad name'))).toBeTrue();
  });
});
