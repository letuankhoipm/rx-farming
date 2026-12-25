import { SeafoodDataEntry } from '../model/sea-farm.types';
import { SeafoodCatalog } from './seafood-catalog';

const MINUTE = 60_000;

describe('SeafoodCatalog', () => {
  const catalog = new SeafoodCatalog();

  it('reads every species of the game data with no problem', () => {
    expect(catalog.problems).toEqual([]);
    expect(catalog.all().length).toBeGreaterThanOrEqual(10);
  });

  it('has species of every category: fish, crustaceans, cephalopods and shellfish', () => {
    expect(catalog.byCategory('fish').map((s) => s.id)).toContain('sea_bass');
    expect(catalog.byCategory('crustacean').map((s) => s.id)).toEqual(jasmine.arrayContaining(['whiteleg_shrimp', 'mud_crab']));
    expect(catalog.byCategory('cephalopod').map((s) => s.id)).toEqual(['reef_squid']);
    expect(catalog.byCategory('shellfish').map((s) => s.id)).toEqual(['hard_clam', 'oyster', 'babylon_snail']);
  });

  it('layers a species over its prototype chain: objects merge, values of the species win, times turn into ms', () => {
    const shrimp = catalog.get('whiteleg_shrimp')!;
    expect(shrimp.category).toBe('crustacean');
    expect(shrimp.model).toBe('shrimp');
    expect(shrimp.feedType).toBe('feed:shrimp_pellet');
    expect(shrimp.growthMs).toBe(18 * MINUTE);
    expect(shrimp.feedIntervalMs).toBe(4 * MINUTE);
    expect(shrimp.molt).toEqual({ count: 3, softShellMinutes: 2, softRisk: 2.5 });
    expect(shrimp.visual).toEqual({ painter: 'shrimp', motion: 'school', color: '#f3c2ac', accent: '#e8694f', markings: 'plain', drawnSize: 0.6 });
    expect(shrimp.stages.map((stage) => stage.id)).toEqual(['postlarva', 'juvenile', 'adult']);
  });

  it('gives filter feeders no feed and no feeding interval', () => {
    const clam = catalog.get('hard_clam')!;
    expect(clam.feedType).toBeNull();
    expect(clam.feedIntervalMs).toBeNull();
    expect(clam.model).toBe('shellfish');
  });

  it('reports a bad entry, an unknown prototype or a duplicate id, and leaves it out', () => {
    const good: SeafoodDataEntry = { id: 'lobster', prototype: 'crab', name: { en: 'Lobster', vi: 'Tôm hùm' }, seedCost: 20, sellPrice: 80, growthMinutes: 40, visual: { color: '#8a4b3a', accent: '#f0d27a' } };
    const custom = new SeafoodCatalog([good, { ...good }, { id: 'ghost', prototype: 'nope' }, { id: 'broken', prototype: 'fish', name: { en: 'x', vi: 'x' }, seedCost: -1 }]);
    expect(custom.all().map((species) => species.id)).toEqual(['lobster']);
    expect(custom.problems.some((problem) => problem.startsWith('lobster: duplicate id'))).toBeTrue();
    expect(custom.problems.some((problem) => problem.includes('unknown prototype "nope"'))).toBeTrue();
    expect(custom.problems.some((problem) => problem.startsWith('broken:') && problem.includes('bad seedCost'))).toBeTrue();
    expect(custom.get('ghost')).toBeUndefined();
    expect(custom.get(null)).toBeUndefined();
  });

  it('reads a drawn size from the data (mud crab 0.6), and reports one that is not a positive number', () => {
    expect(new SeafoodCatalog().get('mud_crab')!.visual.drawnSize).toBe(0.6);
    expect(new SeafoodCatalog().get('blue_crab')!.visual.drawnSize).toBeUndefined();
    const entry: SeafoodDataEntry = { id: 'tiny', prototype: 'crab', name: { en: 'Tiny', vi: 'Nhỏ' }, seedCost: 2, sellPrice: 8, growthMinutes: 20, visual: { color: '#8a4b3a', accent: '#f0d27a', drawnSize: 0 } };
    const custom = new SeafoodCatalog([entry]);
    expect(custom.get('tiny')).toBeUndefined();
    expect(custom.problems.some((problem) => problem.startsWith('tiny:') && problem.includes('bad visual.drawnSize'))).toBeTrue();
  });
});
