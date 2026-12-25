import { AquaConfig, SpeciesConfig } from '../model/aquaculture.types';

const MINUTE = 60_000;

/** One tick of the simulation, on the clock: ticks fall on multiples of it, so a replay meets the same ticks. */
export const TICK_MS = 5_000;

/** Longest time brought up to date on load; a game closed for longer skips the rest. */
export const MAX_CATCH_UP_MS = 7 * 24 * 60 * MINUTE;

/** XP one level takes in all. */
export function xpToNextLevel(level: number): number {
  return level * 100;
}

const SPECIES: SpeciesConfig[] = [
  {
    id: 'tilapia',
    name: { en: 'Tilapia', vi: 'Cá rô phi' },
    look: 'fish',
    color: '#9fb4c4',
    seedCost: 40,
    growthMs: 20 * MINUTE,
    feedCost: 5,
    feedLastsMs: 8 * MINUTE,
    yield: 6,
    price: 18,
    xp: 15,
    load: 1,
  },
  {
    id: 'shrimp',
    name: { en: 'Freshwater shrimp', vi: 'Tôm càng' },
    look: 'shrimp',
    color: '#f39a8c',
    seedCost: 60,
    growthMs: 16 * MINUTE,
    feedCost: 6,
    feedLastsMs: 6 * MINUTE,
    yield: 10,
    price: 12,
    xp: 18,
    load: 0.8,
  },
  {
    id: 'cobia',
    name: { en: 'Cobia', vi: 'Cá bớp' },
    look: 'fish',
    color: '#6c7a89',
    seedCost: 300,
    growthMs: 45 * MINUTE,
    feedCost: 20,
    feedLastsMs: 15 * MINUTE,
    yield: 6,
    price: 150,
    xp: 70,
    load: 1.2,
  },
  {
    id: 'pearl_oyster',
    name: { en: 'Pearl oyster', vi: 'Trai ngọc' },
    look: 'pearl',
    color: '#d8d2e8',
    seedCost: 400,
    growthMs: 60 * MINUTE,
    feedCost: 0,
    feedLastsMs: null,
    yield: 3,
    price: 400,
    xp: 90,
    load: -0.4,
  },
];

/** Regions of the world map, in the order they are shown, with their plots and the species they keep. */
export const AQUA_CONFIG: AquaConfig = {
  species: SPECIES,
  regions: [
    {
      id: 'farm',
      kind: 'land',
      name: { en: 'Farming land', vi: 'Vùng trồng trọt' },
      content: { en: 'Rice, vegetables, fruit trees', vi: 'Lúa, rau, cây ăn quả' },
      unlock: null,
      capacity: 0,
      maintenanceCost: 0,
      plots: [],
    },
    {
      id: 'pond',
      kind: 'freshwater',
      name: { en: 'Pond / Lake', vi: 'Ao / Hồ' },
      content: { en: 'Tilapia, shrimp', vi: 'Cá rô phi, tôm' },
      unlock: null,
      capacity: 2.5,
      maintenanceCost: 15,
      plots: [
        { id: 'pond-1', kind: 'enclosure', species: ['tilapia', 'shrimp'], buildCost: 0 },
        { id: 'pond-2', kind: 'enclosure', species: ['tilapia', 'shrimp'], buildCost: 0 },
        { id: 'pond-3', kind: 'enclosure', species: ['tilapia', 'shrimp'], buildCost: 300 },
        { id: 'pond-4', kind: 'enclosure', species: ['tilapia', 'shrimp'], buildCost: 600 },
      ],
    },
    {
      id: 'sea-bay',
      kind: 'sea',
      name: { en: 'Sea bay', vi: 'Vịnh biển' },
      content: { en: 'Shrimp, crabs, fish, squid, shellfish', vi: 'Tôm, cua, cá, mực, nhuyễn thể' },
      unlock: null,
      capacity: 0,
      maintenanceCost: 0,
      // The bay is held at one salinity, no tide: 28‰ is inside the band of every species of its tile farm (RXF-016),
      // which lives in `sea-farm/`, so the region has no plots here.
      salinity: { base: 28, amplitude: 0, periodMs: 40 * MINUTE, good: [25, 35] },
      plots: [],
    },
    {
      id: 'offshore',
      kind: 'sea',
      name: { en: 'Offshore', vi: 'Khơi xa' },
      content: { en: 'Cobia, pearl oysters, storms', vi: 'Cá bớp, ngọc trai, mùa bão' },
      unlock: { level: 10, cost: 5000 },
      capacity: 2.5,
      maintenanceCost: 25,
      salinity: { base: 34, amplitude: 1, periodMs: 60 * MINUTE, good: [32, 36] },
      storm: {
        warnMs: 10 * MINUTE,
        durationMs: 3 * MINUTE,
        intervalMs: [40 * MINUTE, 90 * MINUTE],
        lossRate: 0.5,
        reinforceCost: 150,
        earlyHarvestMin: 0.5,
      },
      plots: [
        { id: 'off-cage-1', kind: 'cage', species: ['cobia'], buildCost: 0 },
        { id: 'off-rack-1', kind: 'rack', species: ['pearl_oyster'], buildCost: 0 },
        { id: 'off-cage-2', kind: 'cage', species: ['cobia'], buildCost: 1500 },
        { id: 'off-rack-2', kind: 'rack', species: ['pearl_oyster'], buildCost: 1200 },
      ],
    },
  ],
  water: {
    pondOxygenRecover: 1,
    pondOxygenPerLoad: 1.2,
    pondCleanRecover: 0.5,
    pondCleanPerLoad: 0.6,
    crowdRate: 4,
    feedDirt: 3,
    aerateClean: 30,
    seaFoulBase: 0.6,
    seaFoulPerLoad: 0.6,
    seaFilterClean: 0.8,
    seaEmptyRecover: 2,
    sickBelow: 40,
    sickPerMinute: 0.15,
    salinityPenalty: 20,
  },
};
