import { LivestockConfig } from '../model/livestock.types';

/** One tick of the simulation: ticks fall on multiples of it, so a game left open and a replayed save meet the same ticks. */
export const LIVESTOCK_TICK_MS = 10_000;

/** Longest time brought up to date on load; a game closed for longer skips the rest. */
export const LIVESTOCK_MAX_CATCH_UP_MS = 7 * 24 * 60 * 60_000;

export const LIVESTOCK_VERSION = 1;

/**
 * Every number of livestock farming (RXF-018): the pen types, the supplies and feed recipes, and the rates of the
 * simulation. Species are data in `data/animals.json`.
 */
export const LIVESTOCK_CONFIG: LivestockConfig = {
  pens: [
    {
      id: 'chicken_coop',
      name: { en: 'Chicken coop', vi: 'Chuồng gà' },
      cols: 3,
      rows: 3,
      buildCost: 250,
      unlockLevel: 1,
      ground: 'straw',
      look: { wall: '#c98d4f', roof: '#b5452f', trim: '#f2e3c2' },
      levels: [
        { capacity: 4, storage: 12, cost: 0 },
        { capacity: 6, storage: 20, cost: 300 },
        { capacity: 9, storage: 32, cost: 650 },
      ],
    },
    {
      id: 'pig_pen',
      name: { en: 'Pig pen', vi: 'Chuồng heo' },
      cols: 3,
      rows: 3,
      buildCost: 400,
      unlockLevel: 2,
      ground: 'mud',
      look: { wall: '#9a6a43', roof: '#6f7a3a', trim: '#e7d2a7' },
      levels: [
        { capacity: 3, storage: 0, cost: 0 },
        { capacity: 5, storage: 0, cost: 450 },
        { capacity: 7, storage: 0, cost: 900 },
      ],
    },
    {
      id: 'duck_pond',
      name: { en: 'Duck pond', vi: 'Ao vịt' },
      cols: 3,
      rows: 3,
      buildCost: 450,
      unlockLevel: 3,
      ground: 'water',
      look: { wall: '#b07a46', roof: '#3f7f8f', trim: '#efe3c4' },
      levels: [
        { capacity: 4, storage: 12, cost: 0 },
        { capacity: 6, storage: 20, cost: 450 },
        { capacity: 8, storage: 30, cost: 900 },
      ],
    },
    {
      id: 'sheep_pen',
      name: { en: 'Sheep pen', vi: 'Chuồng cừu' },
      cols: 4,
      rows: 3,
      buildCost: 650,
      unlockLevel: 4,
      ground: 'grass',
      look: { wall: '#d8c39b', roof: '#5b6f8c', trim: '#f6efdc' },
      levels: [
        { capacity: 3, storage: 12, cost: 0 },
        { capacity: 5, storage: 20, cost: 600 },
        { capacity: 7, storage: 30, cost: 1200 },
      ],
    },
    {
      id: 'cow_barn',
      name: { en: 'Cow barn', vi: 'Chuồng bò' },
      cols: 4,
      rows: 3,
      buildCost: 900,
      unlockLevel: 5,
      ground: 'straw',
      look: { wall: '#b2392f', roof: '#5a3b2b', trim: '#f4ead2' },
      levels: [
        { capacity: 2, storage: 8, cost: 0 },
        { capacity: 4, storage: 14, cost: 900 },
        { capacity: 6, storage: 22, cost: 1800 },
      ],
    },
  ],
  supplies: [
    { id: 'feed:grain', kind: 'feed', name: { en: 'Grain feed', vi: 'Cám ngũ cốc' }, price: 20, pack: 10, color: '#e3b54a' },
    { id: 'feed:hay', kind: 'feed', name: { en: 'Hay', vi: 'Cỏ khô' }, price: 30, pack: 10, color: '#c9b25a' },
    { id: 'feed:slop', kind: 'feed', name: { en: 'Pig slop', vi: 'Cám heo' }, price: 25, pack: 10, color: '#a7794a' },
    { id: 'med:vet', kind: 'medicine', name: { en: 'Vet kit', vi: 'Hộp thuốc thú y' }, price: 40, pack: 1, color: '#d4262c', heal: 40 },
  ],
  recipes: [
    {
      id: 'grain',
      feedId: 'feed:grain',
      output: 6,
      inputs: [
        { itemId: 'rice', count: 2 },
        { itemId: 'pumpkin', count: 1 },
        { itemId: 'winged_bean', count: 3 },
      ],
    },
    {
      id: 'hay',
      feedId: 'feed:hay',
      output: 6,
      inputs: [
        { itemId: 'sugarcane', count: 2 },
        { itemId: 'rice', count: 3 },
        { itemId: 'yardlong_bean', count: 3 },
      ],
    },
    {
      id: 'slop',
      feedId: 'feed:slop',
      output: 6,
      inputs: [
        { itemId: 'potato', count: 2 },
        { itemId: 'carrot', count: 2 },
        { itemId: 'white_radish', count: 2 },
        { itemId: 'banana', count: 2 },
        { itemId: 'winter_melon', count: 1 },
      ],
    },
  ],
  starterInventory: { 'feed:grain': 20, 'feed:hay': 10, 'feed:slop': 10, 'med:vet': 1 },
  tuning: {
    hungryAt: 50,
    feedFrom: 20,
    dirtyBelow: 40,
    hungrySpeed: 0.3,
    dirtySpeed: 0.6,
    unhappySpeed: 0.75,
    unhappyBelow: 40,
    sickBase: 0.0005,
    sickHungry: 0.006,
    sickDirty: 0.01,
    sickStorm: 0.02,
    starveDamage: 4,
    sickDamage: 2,
    stormDamage: 6,
    healthRecover: 2,
    happyRecover: 3,
    hungryUnhappy: 4,
    dirtyUnhappy: 3,
    sickUnhappy: 3,
    stormUnhappy: 8,
    coopedUnhappy: 1.5,
    rainDirt: 1.6,
    snowHunger: 1.3,
    cleanCost: 10,
    youngSellShare: 0.5,
    eatingMs: 20_000,
  },
};
