import { RawCropDefinition } from '../model/types';

/** Plain field crops (no visual) that left the game data; kept as spec fixtures for the growth, planting and render rules. */
export const FIELD_CROPS: RawCropDefinition[] = [
  {
    id: 'carrot',
    displayName: 'crop.carrot',
    seedItemId: 'carrot_seed',
    harvestItemId: 'carrot',
    seasons: [
      'spring'
    ],
    stages: [
      {
        name: 'seed',
        daysRequired: 1,
        spriteKey: 'carrot_seed'
      },
      {
        name: 'sprout',
        daysRequired: 1,
        spriteKey: 'carrot_sprout'
      },
      {
        name: 'growing',
        daysRequired: 2,
        spriteKey: 'carrot_growing'
      },
      {
        name: 'mature',
        daysRequired: 0,
        spriteKey: 'carrot_mature'
      }
    ],
    yield: {
      min: 1,
      max: 2
    },
    xpOnHarvest: 5,
    requiredFarmingLevel: 1
  },
  {
    id: 'potato',
    displayName: 'crop.potato',
    // Not `potato_seed`: that seed belongs to the game's `potato_plant`, and seed ids must be unique.
    seedItemId: 'field_potato_seed',
    harvestItemId: 'potato',
    seasons: [
      'spring',
      'autumn'
    ],
    stages: [
      {
        name: 'seed',
        daysRequired: 1,
        spriteKey: 'potato_seed'
      },
      {
        name: 'sprout',
        daysRequired: 2,
        spriteKey: 'potato_sprout'
      },
      {
        name: 'growing',
        daysRequired: 2,
        spriteKey: 'potato_growing'
      },
      {
        name: 'mature',
        daysRequired: 0,
        spriteKey: 'potato_mature'
      }
    ],
    yield: {
      min: 1,
      max: 3
    },
    xpOnHarvest: 6,
    requiredFarmingLevel: 1
  },
  {
    id: 'tomato',
    displayName: 'crop.tomato',
    seedItemId: 'tomato_seed',
    harvestItemId: 'tomato',
    seasons: [
      'summer'
    ],
    stages: [
      {
        name: 'seed',
        daysRequired: 1,
        spriteKey: 'tomato_seed'
      },
      {
        name: 'sprout',
        daysRequired: 2,
        spriteKey: 'tomato_sprout'
      },
      {
        name: 'growing',
        daysRequired: 3,
        spriteKey: 'tomato_growing'
      },
      {
        name: 'mature',
        daysRequired: 0,
        spriteKey: 'tomato_mature'
      }
    ],
    yield: {
      min: 2,
      max: 4
    },
    xpOnHarvest: 9,
    requiredFarmingLevel: 2
  },
  {
    id: 'cabbage',
    displayName: 'crop.cabbage',
    seedItemId: 'cabbage_seed',
    harvestItemId: 'cabbage',
    seasons: [
      'spring',
      'autumn'
    ],
    stages: [
      {
        name: 'seed',
        daysRequired: 1,
        spriteKey: 'cabbage_seed'
      },
      {
        name: 'sprout',
        daysRequired: 2,
        spriteKey: 'cabbage_sprout'
      },
      {
        name: 'growing',
        daysRequired: 3,
        spriteKey: 'cabbage_growing'
      },
      {
        name: 'mature',
        daysRequired: 0,
        spriteKey: 'cabbage_mature'
      }
    ],
    yield: {
      min: 1,
      max: 2
    },
    xpOnHarvest: 8,
    requiredFarmingLevel: 2
  }
];
