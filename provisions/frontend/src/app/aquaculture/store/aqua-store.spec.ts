import { AQUA_CONFIG } from '../config/aquaculture.config';
import { AquaState } from '../model/aquaculture.types';
import { SEA_FARM_CONFIG } from '../sea-farm/config/sea-farm.config';
import { juvenileKey } from '../sea-farm/logic/sea-farm-actions';
import { SeaFarmState } from '../sea-farm/model/sea-farm.types';
import { FACTORY, newSea } from '../sea-farm/testing/sea-test-kit';
import { newState } from '../testing/aqua-test-kit';
import { AquaStoreInput, buildGoods, buildSellRows, planCheckout, resolveCart, SEA_BAY_REGION, sellValue } from './aqua-store';
import { AQUA_STORE_CONFIG } from './aqua-store.config';
import { AquaGood } from './aqua-store.types';

function input(changes: { aqua?: Partial<AquaState>; sea?: Partial<SeaFarmState>; level?: number } = {}): AquaStoreInput {
  return {
    aquaConfig: AQUA_CONFIG,
    aquaState: { ...newState(), ...changes.aqua },
    seaConfig: SEA_FARM_CONFIG,
    seaState: { ...newSea(), ...changes.sea },
    factory: FACTORY,
    level: changes.level ?? 1,
    store: AQUA_STORE_CONFIG,
  };
}

function good(goods: AquaGood[], key: string): AquaGood {
  const found = goods.find((entry) => entry.key === key);
  if (!found) throw new Error(`no good ${key}`);
  return found;
}

describe('Aqua Store goods', () => {
  it('sells the juveniles of every water region: Sea bay species and Pond / Offshore seed stock', () => {
    const goods = buildGoods(input());
    const juveniles = goods.filter((entry) => entry.tab === 'juveniles');
    expect(juveniles.filter((entry) => entry.kind === 'seaJuvenile').length).toBe(FACTORY.catalog.all().length);
    expect(juveniles.filter((entry) => entry.kind === 'seedStock').map((entry) => entry.refId)).toEqual(['tilapia', 'shrimp', 'cobia', 'pearl_oyster']);
    expect(good(goods, 'seed:tilapia').regions).toEqual(['pond']);
    expect(good(goods, 'sea:mud_crab').regions).toEqual([SEA_BAY_REGION]);
  });

  it('prices a Sea bay juvenile by the pack and a seed stock by the plot', () => {
    const goods = buildGoods(input());
    const shrimp = FACTORY.catalog.get('whiteleg_shrimp')!;
    expect(good(goods, 'sea:whiteleg_shrimp').price).toBe(shrimp.seedCost * shrimp.packSize);
    expect(good(goods, 'seed:tilapia').price).toBe(40);
  });

  it('puts the supplies on their tabs and the holding tank under upgrades', () => {
    const goods = buildGoods(input());
    expect(good(goods, 'supply:feed:shrimp_pellet').tab).toBe('feed');
    expect(good(goods, 'supply:med:probiotic').tab).toBe('medicine');
    expect(good(goods, 'supply:gear:aerator').tab).toBe('equipment');
    expect(good(goods, 'tank').tab).toBe('upgrades');
    expect(good(goods, 'tank').detail).toEqual({ kind: 'tank', from: 40, to: 90, freshnessLoss: 0.4 });
    expect(good(goods, 'supply:feed:shrimp_pellet').owned).toBe(20);
  });

  it('locks a juvenile above the player level, seed stock of a locked region, and the tank at its largest', () => {
    expect(good(buildGoods(input()), 'sea:reef_squid').locked).toEqual({ reason: 'level', level: 7 });
    expect(good(buildGoods(input({ level: 7 })), 'sea:reef_squid').locked).toBeNull();
    expect(good(buildGoods(input()), 'seed:cobia').locked).toEqual({ reason: 'region', regions: ['offshore'] });
    expect(good(buildGoods(input({ aqua: { unlocked: ['offshore'] } })), 'seed:cobia').locked).toBeNull();
    const largest = newSea();
    expect(good(buildGoods(input({ sea: { tank: { ...largest.tank, level: 3 } } })), 'tank').locked).toEqual({ reason: 'max' });
  });

  it('lets one size of tank into the cart at a time', () => {
    expect(good(buildGoods(input()), 'tank').maxQty).toBe(1);
  });
});

describe('Aqua Store checkout', () => {
  const goods = buildGoods(input());

  it('totals a cart of goods of both farms and leaves out unknown goods', () => {
    const rows = resolveCart(goods, [
      { key: 'sea:whiteleg_shrimp', qty: 2 },
      { key: 'seed:tilapia', qty: 3 },
      { key: 'nope', qty: 1 },
    ]);
    expect(rows.map((row) => row.total)).toEqual([100, 120]);
  });

  it('refuses an empty cart', () => {
    expect(planCheckout(goods, [], 1000)).toEqual({ ok: false, error: { code: 'empty' } });
  });

  it('refuses a cart with a locked good, naming it', () => {
    const plan = planCheckout(goods, [{ key: 'seed:cobia', qty: 1 }, { key: 'seed:tilapia', qty: 1 }], 10_000);
    expect(plan).toEqual({ ok: false, error: { code: 'locked', names: [AQUA_CONFIG.species.find((species) => species.id === 'cobia')!.name] } });
  });

  it('refuses a cart the coins do not cover, saying how many more are needed', () => {
    expect(planCheckout(goods, [{ key: 'seed:tilapia', qty: 3 }], 100)).toEqual({ ok: false, error: { code: 'coins', need: 20 } });
  });

  it('refuses more than one tank size in one go', () => {
    expect(planCheckout(goods, [{ key: 'tank', qty: 2 }], 10_000)).toEqual({ ok: false, error: { code: 'quantity' } });
  });

  it('plans a cart within the coins', () => {
    const plan = planCheckout(goods, [{ key: 'seed:tilapia', qty: 3 }, { key: 'supply:feed:fish_pellet', qty: 1 }], 130);
    expect(plan.ok && plan.total).toBe(130);
    expect(plan.ok && plan.count).toBe(4);
  });
});

describe('Aqua Store selling', () => {
  const lot = { id: 4, speciesId: 'whiteleg_shrimp', count: 10, grade: 'M', harvestedAt: 0, freshness: 50 };

  it('lists the seafood first, then the goods not used', () => {
    const rows = buildSellRows(
      input({
        sea: { tank: { level: 0, lots: [lot], nextLotId: 5 }, inventory: { [juvenileKey('mud_crab')]: 6, 'feed:trash_fish': 10 } },
        aqua: { catch: { tilapia: 3 }, juveniles: { shrimp: 2 } },
      }),
    );
    expect(rows.map((row) => row.key)).toEqual(['lot:4', 'catch:tilapia', 'item:juvenile:mud_crab', 'item:feed:trash_fish', 'seed:shrimp']);
    expect(rows.map((row) => row.produce)).toEqual([true, true, false, false, false]);
    expect(rows.map((row) => row.regionId)).toEqual(['sea-bay', 'pond', 'sea-bay', 'sea-bay', 'pond']);
    expect(rows[0].whole).toBeTrue();
  });

  it('values a lot whole by grade and freshness, the catch by its price, and goods not used at the sell-back rate', () => {
    const data = input({
      sea: { tank: { level: 0, lots: [lot], nextLotId: 5 }, inventory: { [juvenileKey('mud_crab')]: 6 } },
      aqua: { catch: { tilapia: 3 }, juveniles: { shrimp: 2 } },
    });
    const [lotRow, catchRow, crabRow, seedRow] = buildSellRows(data);
    // 6 coins a shrimp fresh, 4 at half freshness; the whole lot whatever the quantity.
    expect(sellValue(data, lotRow, 1)).toBe(40);
    expect(sellValue(data, catchRow, 2)).toBe(36);
    const crab = FACTORY.catalog.get('mud_crab')!;
    expect(sellValue(data, crabRow, 6)).toBe(Math.floor(crab.seedCost * 6 * 0.5));
    expect(sellValue(data, seedRow, 2)).toBe(60);
  });
});
