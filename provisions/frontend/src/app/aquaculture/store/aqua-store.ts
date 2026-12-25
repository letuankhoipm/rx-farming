import { seedStockSellPrice, speciesOpen, speciesRegions } from '../logic/aquaculture-actions';
import { speciesOf } from '../logic/lookup';
import { AquaConfig, AquaState } from '../model/aquaculture.types';
import { itemSellValue, itemSpeciesId, juvenileKey, lotUnitPrice, supplyOf } from '../sea-farm/logic/sea-farm-actions';
import { SeaFarmConfig, SeaFarmState, SupplyConfig } from '../sea-farm/model/sea-farm.types';
import { SeafoodFactory } from '../sea-farm/seafood/seafood-factory';
import { AquaStoreConfig } from './aqua-store.config';
import { AquaCartLine, AquaCartRow, AquaCheckoutPlan, AquaGood, AquaGoodDetail, AquaSellRow } from './aqua-store.types';

/** The region of the Sea bay farm (RXF-016): its goods live in `SeaFarmState`, the others' in `AquaState`. */
export const SEA_BAY_REGION = 'sea-bay';

const MINUTE = 60_000;

/** Everything the store reads: both farms of the water, the player level and the store's own rules. */
export interface AquaStoreInput {
  aquaConfig: AquaConfig;
  aquaState: AquaState;
  seaConfig: SeaFarmConfig;
  seaState: SeaFarmState;
  factory: SeafoodFactory;
  level: number;
  store: AquaStoreConfig;
}

/** Every good of the store, in the order of the tabs: Sea bay juveniles, then Pond / Offshore seed stock, supplies, tank. */
export function buildGoods(input: AquaStoreInput): AquaGood[] {
  return [...seaJuveniles(input), ...seedStock(input), ...input.seaConfig.supplies.map((supply) => supplyGood(input, supply)), tankGood(input)];
}

function seaJuveniles({ factory, seaState, level, store }: AquaStoreInput): AquaGood[] {
  return factory.catalog.all().map((species) => ({
    key: `sea:${species.id}`,
    kind: 'seaJuvenile',
    tab: 'juveniles',
    refId: species.id,
    name: species.name,
    regions: [SEA_BAY_REGION],
    price: species.seedCost * species.packSize,
    color: species.visual.color,
    speciesId: species.id,
    supplyKind: null,
    owned: seaState.inventory[juvenileKey(species.id)] ?? 0,
    locked: level < species.unlockLevel ? { reason: 'level', level: species.unlockLevel } : null,
    maxQty: store.maxLineQty,
    detail: { kind: 'juvenile', pack: species.packSize, growthMinutes: Math.round(species.growthMs / MINUTE), sellPrice: species.sellPrice },
  }));
}

function seedStock({ aquaConfig, aquaState, store }: AquaStoreInput): AquaGood[] {
  return aquaConfig.species.flatMap((species): AquaGood[] => {
    const regions = speciesRegions(aquaConfig, species.id).map((region) => region.id);
    if (regions.length === 0) return [];
    return [
      {
        key: `seed:${species.id}`,
        kind: 'seedStock',
        tab: 'juveniles',
        refId: species.id,
        name: species.name,
        regions,
        price: species.seedCost,
        color: species.color,
        speciesId: null,
        supplyKind: null,
        owned: aquaState.juveniles[species.id] ?? 0,
        locked: speciesOpen(aquaConfig, aquaState, species.id) ? null : { reason: 'region', regions },
        maxQty: store.maxLineQty,
        detail: { kind: 'seedStock', growthMinutes: Math.round(species.growthMs / MINUTE), sellPrice: species.price },
      },
    ];
  });
}

function supplyGood({ factory, seaState, store }: AquaStoreInput, supply: SupplyConfig): AquaGood {
  const detail = ((): AquaGoodDetail => {
    switch (supply.kind) {
      case 'feed':
        return { kind: 'feed', pack: supply.pack, eatenBy: factory.catalog.all().filter((species) => species.feedType === supply.id).map((species) => species.name) };
      case 'medicine':
        return { kind: 'medicine', pack: supply.pack, heal: supply.heal ?? 0 };
      case 'equipment':
        return { kind: 'equipment', effect: supply.effect ?? 'shelter' };
    }
  })();
  return {
    key: `supply:${supply.id}`,
    kind: 'supply',
    tab: supply.kind,
    refId: supply.id,
    name: supply.name,
    regions: [SEA_BAY_REGION],
    price: supply.price,
    color: supply.color,
    speciesId: null,
    supplyKind: supply.kind,
    owned: seaState.inventory[supply.id] ?? 0,
    locked: null,
    maxQty: store.maxLineQty,
    detail,
  };
}

function tankGood({ seaConfig, seaState, store }: AquaStoreInput): AquaGood {
  const current = seaConfig.tank[seaState.tank.level] ?? seaConfig.tank[0];
  const next = seaConfig.tank[seaState.tank.level + 1];
  return {
    key: 'tank',
    kind: 'tank',
    tab: 'upgrades',
    refId: String(seaState.tank.level + 1),
    name: store.tankName,
    regions: [SEA_BAY_REGION],
    price: next?.cost ?? 0,
    color: '#5aa6d6',
    speciesId: null,
    supplyKind: null,
    owned: 0,
    locked: next ? null : { reason: 'max' },
    // One size at a time: the next one is priced from the size bought.
    maxQty: 1,
    detail: { kind: 'tank', from: current.capacity, to: next?.capacity ?? current.capacity, freshnessLoss: next?.freshnessLoss ?? current.freshnessLoss },
  };
}

/** The cart against the goods: unknown goods and empty lines are left out. */
export function resolveCart(goods: readonly AquaGood[], lines: readonly AquaCartLine[]): AquaCartRow[] {
  const byKey = new Map(goods.map((good) => [good.key, good]));
  return lines.flatMap((line) => {
    const good = byKey.get(line.key);
    return good && line.qty > 0 ? [{ good, qty: line.qty, total: good.price * line.qty }] : [];
  });
}

/** Checks a whole cart before anything is bought: something in it, nothing locked, within the limits and the coins. */
export function planCheckout(goods: readonly AquaGood[], lines: readonly AquaCartLine[], coins: number): AquaCheckoutPlan {
  const rows = resolveCart(goods, lines);
  if (rows.length === 0) return { ok: false, error: { code: 'empty' } };
  const locked = rows.filter((row) => row.good.locked !== null);
  if (locked.length > 0) return { ok: false, error: { code: 'locked', names: locked.map((row) => row.good.name) } };
  if (rows.some((row) => !Number.isInteger(row.qty) || row.qty > row.good.maxQty)) return { ok: false, error: { code: 'quantity' } };
  const total = rows.reduce((sum, row) => sum + row.total, 0);
  if (total > coins) return { ok: false, error: { code: 'coins', need: total - coins } };
  return { ok: true, rows, total, count: rows.reduce((sum, row) => sum + row.qty, 0) };
}

/** What can be sold: the lots of the holding tank and the regions' catch first, then goods bought and not used. */
export function buildSellRows(input: AquaStoreInput): AquaSellRow[] {
  const { aquaConfig, aquaState, seaConfig, seaState, factory } = input;
  const rows: AquaSellRow[] = [];
  for (const lot of seaState.tank.lots) {
    const species = factory.catalog.get(lot.speciesId);
    if (!species) continue;
    rows.push({
      key: `lot:${lot.id}`,
      kind: 'lot',
      refId: String(lot.id),
      name: species.name,
      regionId: SEA_BAY_REGION,
      count: lot.count,
      produce: true,
      whole: true,
      grade: seaConfig.grades[lot.grade]?.name ?? null,
      freshness: lot.freshness,
      color: species.visual.color,
      speciesId: species.id,
    });
  }
  for (const [id, count] of Object.entries(aquaState.catch)) {
    const species = speciesOf(aquaConfig, id);
    if (!species || count < 1) continue;
    rows.push({ ...plainRow(`catch:${id}`, 'catch', id, count, true), name: species.name, color: species.color, regionId: speciesRegions(aquaConfig, id)[0]?.id ?? '' });
  }
  for (const [key, count] of Object.entries(seaState.inventory)) {
    const speciesId = itemSpeciesId(key);
    const species = factory.catalog.get(speciesId);
    const supply = supplyOf(seaConfig, key);
    const name = species?.name ?? supply?.name;
    if (!name || count < 1) continue;
    rows.push({ ...plainRow(`item:${key}`, 'seaItem', key, count, false), name, color: species?.visual.color ?? supply?.color ?? '#888888', speciesId: species?.id ?? null, regionId: SEA_BAY_REGION });
  }
  for (const [id, count] of Object.entries(aquaState.juveniles)) {
    const species = speciesOf(aquaConfig, id);
    if (!species || count < 1) continue;
    rows.push({ ...plainRow(`seed:${id}`, 'seedStock', id, count, false), name: species.name, color: species.color, regionId: speciesRegions(aquaConfig, id)[0]?.id ?? '' });
  }
  return rows;
}

function plainRow(key: string, kind: AquaSellRow['kind'], refId: string, count: number, produce: boolean): AquaSellRow {
  return { key, kind, refId, name: { en: '', vi: '' }, regionId: '', count, produce, whole: false, grade: null, freshness: null, color: '', speciesId: null };
}

/** Coins `qty` of a row sells for now; a lot sells whole, whatever `qty` says. */
export function sellValue(input: AquaStoreInput, row: AquaSellRow, qty: number): number {
  const { aquaConfig, seaConfig, seaState, factory, store } = input;
  switch (row.kind) {
    case 'lot': {
      const lot = seaState.tank.lots.find((entry) => String(entry.id) === row.refId);
      return lot ? lotUnitPrice(seaConfig, factory, lot) * lot.count : 0;
    }
    case 'catch':
      return (speciesOf(aquaConfig, row.refId)?.price ?? 0) * qty;
    case 'seaItem':
      return itemSellValue({ config: seaConfig, factory }, row.refId, qty, store.sellBackRate);
    case 'seedStock': {
      const species = speciesOf(aquaConfig, row.refId);
      return species ? seedStockSellPrice(species, store.sellBackRate) * qty : 0;
    }
  }
}
