import { AQUA_CONFIG } from '../../config/aquaculture.config';
import { SeaFarmConfig } from '../model/sea-farm.types';

const MINUTE = 60_000;

/** The salinity of the Sea bay region of the world map, held still: one sea, one salinity, no tide. */
const BAY_SALINITY = AQUA_CONFIG.regions.find((region) => region.id === 'sea-bay')?.salinity?.base ?? 28;

/**
 * Every rule number of the Sea bay farm (RXF-016) besides the species, which are data (`data/seafood.json`). Adding a
 * supply, a tank level or a grade needs no code change.
 */
export const SEA_FARM_CONFIG: SeaFarmConfig = {
  grid: {
    cols: 6,
    rows: 4,
    starter: [
      [1, 1],
      [2, 1],
      [3, 1],
      [1, 2],
      [2, 2],
      [3, 2],
    ],
    buildCost: 200,
    buildStep: 100,
  },
  // Spells of a few minutes of play, like the days of the farm: mostly clear, rain often, a storm now and then.
  weather: {
    start: 'clear',
    spellMinutes: {
      clear: { min: 6, max: 12 },
      rain: { min: 4, max: 8 },
      storm: { min: 3, max: 6 },
    },
    follows: {
      clear: { clear: 0.55, rain: 0.35, storm: 0.1 },
      rain: { clear: 0.45, rain: 0.3, storm: 0.25 },
      storm: { clear: 0.3, rain: 0.6, storm: 0.1 },
    },
  },
  salinity: BAY_SALINITY,
  temperature: { base: 28, amplitude: 4, periodMs: 50 * MINUTE, good: [26, 31] },
  supplies: [
    { id: 'feed:shrimp_pellet', kind: 'feed', name: { en: 'Shrimp pellets', vi: 'Cám tôm' }, price: 10, pack: 20, color: '#c9a35a' },
    { id: 'feed:fish_pellet', kind: 'feed', name: { en: 'Fish pellets', vi: 'Cám cá' }, price: 10, pack: 20, color: '#a8794a' },
    { id: 'feed:trash_fish', kind: 'feed', name: { en: 'Trash fish', vi: 'Cá tạp' }, price: 15, pack: 10, color: '#8fa3ad' },
    { id: 'med:probiotic', kind: 'medicine', name: { en: 'Probiotic cure', vi: 'Thuốc vi sinh' }, price: 30, pack: 1, heal: 20, color: '#6fbf73' },
    { id: 'gear:shelter', kind: 'equipment', name: { en: 'Shelter pipes', vi: 'Ống trú ẩn' }, price: 60, pack: 1, effect: 'shelter', color: '#c27a4a' },
    { id: 'gear:aerator', kind: 'equipment', name: { en: 'Aerator', vi: 'Máy sục khí' }, price: 120, pack: 1, effect: 'aerator', color: '#5aa6d6' },
  ],
  tank: [
    { capacity: 40, cost: 0, freshnessLoss: 0.5 },
    { capacity: 90, cost: 400, freshnessLoss: 0.4 },
    { capacity: 180, cost: 1200, freshnessLoss: 0.3 },
    { capacity: 320, cost: 3000, freshnessLoss: 0.2 },
  ],
  grades: {
    L: { name: { en: 'Large', vi: 'Cỡ lớn' }, price: 1.3 },
    M: { name: { en: 'Medium', vi: 'Cỡ vừa' }, price: 1 },
    S: { name: { en: 'Small', vi: 'Cỡ nhỏ' }, price: 0.7 },
    premium: { name: { en: 'Full of meat', vi: 'Chắc thịt' }, price: 1.5 },
    standard: { name: { en: 'Standard', vi: 'Tiêu chuẩn' }, price: 1 },
    watery: { name: { en: 'Watery', vi: 'Ốp' }, price: 0.6 },
    A: { name: { en: 'Grade A', vi: 'Loại A' }, price: 1.2 },
    B: { name: { en: 'Grade B', vi: 'Loại B' }, price: 1 },
    C: { name: { en: 'Grade C', vi: 'Loại C' }, price: 0.75 },
  },
  starterInventory: { 'feed:shrimp_pellet': 20, 'feed:trash_fish': 10 },
  tuning: {
    oxygenRecover: 3,
    aeratorBonus: 4,
    oxygenPerLoad: 4,
    foulBase: 0.4,
    foulPerLoad: 1.2,
    emptyRecover: 3,
    feedDirt: 2,
    hungryAt: 50,
    feedFrom: 25,
    salinityPenalty: 4,
    temperaturePenalty: 6,
    maxPenalty: 60,
    oxygenLow: 45,
    sickBelow: 45,
    sickPerMinute: 0.12,
    healthRecover: 1.5,
    starveDamage: 1,
    sickDamage: 2,
    poorWaterDamage: 1.5,
    oxygenDamage: 3,
    dieBelow: 30,
    diePerMinute: 0.05,
    qualityMinutes: 20,
    overstock: 1.5,
    cleanCost: 8,
  },
};
