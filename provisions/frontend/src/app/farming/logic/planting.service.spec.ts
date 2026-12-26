import { PlantingConfig } from '../config/planting.config';
import { ActionResult } from '../model/types';
import { createFixture, expectInvariants, plantAt, waterAllAndEndDay } from '../testing/farming-test-kit';

const reasonOf = (r: ActionResult<unknown>) => (r.ok ? null : r.reason);

describe('PlantingService', () => {
  describe('till', () => {
    it('tills an untilled tile, spends energy and emits TileTilled', () => {
      const f = createFixture({ energy: 10 });
      expect(f.planting.till(1, 2).ok).toBeTrue();
      expect(f.grid.get(1, 2)!.state).toBe('tilled');
      expect(f.stats.energy).toBe(10 - PlantingConfig.tillEnergyCost);
      expect(f.events).toEqual([{ type: 'TileTilled', x: 1, y: 2 }]);
    });

    it('rejects non-tillable and already-tilled tiles', () => {
      const f = createFixture({ isTillable: (x) => x !== 3 });
      expect(reasonOf(f.planting.till(3, 0))).toBe('TILE_NOT_TILLABLE');
      f.planting.till(0, 0);
      expect(reasonOf(f.planting.till(0, 0))).toBe('TILE_NOT_TILLABLE');
    });

    it('fails without enough energy and changes nothing', () => {
      const f = createFixture({ energy: 1 });
      expect(reasonOf(f.planting.till(0, 0))).toBe('INSUFFICIENT_ENERGY');
      expect(f.grid.get(0, 0)!.state).toBe('untilled');
      expect(f.stats.energy).toBe(1);
    });

    it('works with energy costs set to 0', () => {
      const f = createFixture({ energy: 0, config: { ...PlantingConfig, tillEnergyCost: 0 } });
      expect(f.planting.till(0, 0).ok).toBeTrue();
    });
  });

  describe('plant', () => {
    it('plants a seed on a tilled tile', () => {
      const f = createFixture({ energy: 10, day: 4 });
      f.inventory.add('carrot_seed', 2);
      f.planting.till(0, 0);
      expect(f.planting.plant(0, 0, 'carrot_seed').ok).toBeTrue();

      const plot = f.grid.get(0, 0)!;
      expect(plot.state).toBe('planted');
      expect(plot.crop).toEqual({
        cropId: 'carrot',
        stageIndex: 0,
        daysInStage: 0,
        consecutiveDryDays: 0,
        withered: false,
        plantedOnDay: 4,
        harvestsDone: 0,
        plantedAtRealTime: 0,
        stageProgress: 0,
      });
      expect(f.inventory.count('carrot_seed')).toBe(1);
      expect(f.stats.energy).toBe(10 - PlantingConfig.tillEnergyCost - PlantingConfig.plantEnergyCost);
      expect(f.events.at(-1)).toEqual({ type: 'CropPlanted', x: 0, y: 0, cropId: 'carrot' });
      expectInvariants(f);
    });

    it('fails on an untilled tile', () => {
      const f = createFixture();
      f.inventory.add('carrot_seed', 1);
      expect(reasonOf(f.planting.plant(0, 0, 'carrot_seed'))).toBe('TILE_NOT_TILLED');
    });

    it('fails on an occupied tile and keeps the seed (edge 1)', () => {
      const f = createFixture();
      plantAt(f, 0, 0, 'carrot');
      f.inventory.add('carrot_seed', 1);
      expect(reasonOf(f.planting.plant(0, 0, 'carrot_seed'))).toBe('TILE_OCCUPIED');
      expect(f.inventory.count('carrot_seed')).toBe(1);
    });

    it('fails without the seed, or with an unknown seed', () => {
      const f = createFixture();
      f.planting.till(0, 0);
      expect(reasonOf(f.planting.plant(0, 0, 'carrot_seed'))).toBe('NO_SEED_IN_INVENTORY');
      f.inventory.add('mystery_seed', 1);
      expect(reasonOf(f.planting.plant(0, 0, 'mystery_seed'))).toBe('UNKNOWN_CROP');
      expect(f.inventory.count('mystery_seed')).toBe(1);
    });

    it('checks level before season, and season before energy', () => {
      const f = createFixture({ level: 1, season: 'spring', energy: 2 });
      f.inventory.add('tomato_seed', 1); // summer crop, level 2
      f.planting.till(0, 0);
      expect(reasonOf(f.planting.plant(0, 0, 'tomato_seed'))).toBe('LEVEL_TOO_LOW');

      f.stats.farmingLevel = 5;
      expect(reasonOf(f.planting.plant(0, 0, 'tomato_seed'))).toBe('WRONG_SEASON');
      expect(f.inventory.count('tomato_seed')).toBe(1);
    });

    it('fails with energy 0 and keeps the seed (edge 2)', () => {
      const f = createFixture({ energy: 2 });
      f.inventory.add('carrot_seed', 1);
      f.planting.till(0, 0); // energy now 0
      expect(reasonOf(f.planting.plant(0, 0, 'carrot_seed'))).toBe('INSUFFICIENT_ENERGY');
      expect(f.inventory.count('carrot_seed')).toBe(1);
      expect(f.grid.get(0, 0)!.state).toBe('tilled');
    });
  });

  describe('plant a flower with several bloom colours', () => {
    const plantTulip = (f: ReturnType<typeof createFixture>, x: number, colorIndex?: number) => {
      f.inventory.add('tulip_bulb', 1);
      f.planting.till(x, 0);
      return f.planting.plant(x, 0, 'tulip_bulb', colorIndex);
    };

    it('keeps the colour asked for', () => {
      const f = createFixture({ season: 'spring' });
      expect(plantTulip(f, 0, 4).ok).toBeTrue();
      expect(f.grid.get(0, 0)!.crop!.colorIndex).toBe(4);
    });

    it('rolls a colour, from the seeded generator, when none or an impossible one is asked for', () => {
      const f = createFixture({ season: 'spring', width: 12 });
      const colors = [undefined, -1, 99, 1.5].map((asked, x) => {
        plantTulip(f, x, asked);
        return f.grid.get(x, 0)!.crop!.colorIndex!;
      });
      colors.forEach((c) => expect(Number.isInteger(c) && c >= 0 && c < 9).toBeTrue());
      const again = createFixture({ season: 'spring', width: 12 });
      expect([undefined, -1, 99, 1.5].map((asked, x) => (plantTulip(again, x, asked), again.grid.get(x, 0)!.crop!.colorIndex))).toEqual(colors);
    });

    it('gives a plant with a single colour none', () => {
      const f = createFixture();
      f.inventory.add('carrot_seed', 1);
      f.planting.till(0, 0);
      f.planting.plant(0, 0, 'carrot_seed', 2);
      expect('colorIndex' in f.grid.get(0, 0)!.crop!).toBeFalse();
    });
  });

  describe('harvest', () => {
    it('fails when there is no crop', () => {
      const f = createFixture();
      expect(reasonOf(f.planting.harvest(0, 0))).toBe('NO_CROP');
      f.planting.till(0, 0);
      expect(reasonOf(f.planting.harvest(0, 0))).toBe('NO_CROP');
    });

    it('fails on an immature crop and changes nothing (edge 4)', () => {
      const f = createFixture();
      plantAt(f, 0, 0, 'carrot');
      const before = JSON.stringify(f.grid.plots());
      expect(reasonOf(f.planting.harvest(0, 0))).toBe('NOT_MATURE');
      expect(JSON.stringify(f.grid.plots())).toBe(before);
    });

    it('does not harvest withered crops', () => {
      const f = createFixture();
      plantAt(f, 0, 0, 'carrot');
      waterAllAndEndDay(f, 4);
      f.grid.get(0, 0)!.crop!.withered = true;
      expect(reasonOf(f.planting.harvest(0, 0))).toBe('NOT_MATURE');
    });

    it('yields items and xp, clears the plot and emits CropHarvested', () => {
      const f = createFixture();
      plantAt(f, 0, 0, 'carrot');
      waterAllAndEndDay(f, 4);

      const result = f.planting.harvest(0, 0);
      expect(result.ok).toBeTrue();
      if (!result.ok) return;
      expect(result.value.quantity).toBeGreaterThanOrEqual(1);
      expect(result.value.quantity).toBeLessThanOrEqual(2);
      expect(result.value).toEqual({ itemId: 'carrot', quantity: result.value.quantity, xp: 5 });
      expect(f.inventory.count('carrot')).toBe(result.value.quantity);
      expect(f.stats.xp).toBe(5);
      expect(f.grid.get(0, 0)!.state).toBe('tilled');
      expect(f.grid.get(0, 0)!.crop).toBeNull();
      expect(f.events.at(-1)).toEqual({
        type: 'CropHarvested',
        x: 0,
        y: 0,
        cropId: 'carrot',
        itemId: 'carrot',
        quantity: result.value.quantity,
        xp: 5,
      });
      expectInvariants(f);
    });

    it('emits CropHarvested after the plot changed so subscribers see the post-harvest state (RXF-004)', () => {
      const f = createFixture();
      const seen: { stageIndex: number | null; harvestsDone: number | null }[] = [];
      f.bus.on('CropHarvested', (e) => {
        const crop = f.grid.get(e.x, e.y)!.crop;
        seen.push({ stageIndex: crop?.stageIndex ?? null, harvestsDone: crop?.harvestsDone ?? null });
      });

      plantAt(f, 0, 0, 'berry');
      waterAllAndEndDay(f, 3);
      f.planting.harvest(0, 0);
      expect(seen[0]).toEqual({ stageIndex: 1, harvestsDone: 1 });

      plantAt(f, 1, 1, 'carrot');
      waterAllAndEndDay(f, 4);
      f.planting.harvest(1, 1);
      expect(seen[1]).toEqual({ stageIndex: null, harvestsDone: null });
    });

    it('does not partially harvest when the inventory is full (edge 5)', () => {
      const f = createFixture({ maxPerItem: 0 });
      plantAt(f, 0, 0, 'carrot');
      waterAllAndEndDay(f, 4);
      const crop = JSON.stringify(f.grid.get(0, 0));
      const xp = f.stats.xp;
      expect(reasonOf(f.planting.harvest(0, 0))).toBe('INVENTORY_FULL');
      expect(JSON.stringify(f.grid.get(0, 0))).toBe(crop);
      expect(f.stats.xp).toBe(xp);
    });

    it('applies yield modifiers after rolling', () => {
      const f = createFixture({ yieldModifiers: [(q) => q + 10] });
      plantAt(f, 0, 0, 'carrot');
      waterAllAndEndDay(f, 4);
      const result = f.planting.harvest(0, 0);
      expect(result.ok && result.value.quantity).toBeGreaterThanOrEqual(11);
    });

    it('resets a regrowing crop and needs exactly daysToRegrow watered days to mature again', () => {
      const f = createFixture();
      plantAt(f, 0, 0, 'berry');
      waterAllAndEndDay(f, 3); // seed 1 + growing 2
      expect(f.planting.harvest(0, 0).ok).toBeTrue();

      const plot = f.grid.get(0, 0)!;
      expect(plot.state).toBe('planted');
      expect(plot.crop).toEqual(jasmine.objectContaining({ stageIndex: 1, daysInStage: 0, harvestsDone: 1, requiredDaysOverride: 2 }));
      expect(f.inventory.count('berry_seed')).toBe(0);

      waterAllAndEndDay(f, 1);
      expect(reasonOf(f.planting.harvest(0, 0))).toBe('NOT_MATURE');
      waterAllAndEndDay(f, 1);
      expect(plot.crop!.stageIndex).toBe(2);
      expect(plot.crop!.requiredDaysOverride).toBeUndefined();
      expect(f.planting.harvest(0, 0).ok).toBeTrue();
    });

    it('clears a regrowing crop once maxHarvests is reached (edge 10)', () => {
      const f = createFixture();
      plantAt(f, 0, 0, 'berry');
      waterAllAndEndDay(f, 3);
      f.planting.harvest(0, 0);
      waterAllAndEndDay(f, 2);
      expect(f.planting.harvest(0, 0).ok).toBeTrue();
      expect(f.grid.get(0, 0)!.state).toBe('tilled');
      expect(f.grid.get(0, 0)!.crop).toBeNull();
      expectInvariants(f);
    });

    it('regrows indefinitely when maxHarvests is not set', () => {
      const crops = [
        {
          id: 'mint',
          displayName: 'crop.mint',
          seedItemId: 'mint_seed',
          harvestItemId: 'mint',
          seasons: ['spring'],
          stages: [
            { name: 'seed', daysRequired: 1, spriteKey: 'a' },
            { name: 'mature', daysRequired: 0, spriteKey: 'b' },
          ],
          yield: { min: 1, max: 1 },
          xpOnHarvest: 1,
          regrow: { daysToRegrow: 1 },
        },
      ];
      const f = createFixture({ crops });
      plantAt(f, 0, 0, 'mint');
      for (let i = 0; i < 4; i++) {
        waterAllAndEndDay(f, 1);
        expect(f.planting.harvest(0, 0).ok).toBeTrue();
      }
      expect(f.grid.get(0, 0)!.state).toBe('planted');
      expect(f.grid.get(0, 0)!.crop!.harvestsDone).toBe(4);
    });
  });

  describe('harvest of a fruit set (banana bunches)', () => {
    const BANANA = 'banana_tree';
    function ripeBanana(options: Parameters<typeof createFixture>[0] = {}) {
      const f = createFixture(options);
      plantAt(f, 0, 0, BANANA);
      const crop = f.grid.get(0, 0)!.crop!;
      crop.stageIndex = f.registry.get(BANANA)!.stages.length - 1;
      return { f, crop };
    }

    it('yields 10 bananas per bunch the tree set', () => {
      for (const bunches of [1, 2, 3, 4]) {
        const { f, crop } = ripeBanana();
        crop.fruitCount = bunches;
        const result = f.planting.harvest(0, 0);
        expect(result.ok && result.value.quantity).toBe(bunches * 10);
        expect(f.inventory.count('banana')).toBe(bunches * 10);
      }
    });

    it('rolls the bunches at harvest when the ripe tree has none yet, still 10 per bunch', () => {
      const { f, crop } = ripeBanana({ growthRolls: false });
      expect(crop.fruitCount).toBeUndefined();
      const result = f.planting.harvest(0, 0);
      const quantity = result.ok ? result.value.quantity : -1;
      expect(quantity % 10).toBe(0);
      expect(quantity).toBeGreaterThanOrEqual(10);
      expect(quantity).toBeLessThanOrEqual(40);
    });

    it('applies yield modifiers after counting the bunches', () => {
      const { f, crop } = ripeBanana({ yieldModifiers: [(q) => q + 1] });
      crop.fruitCount = 2;
      const result = f.planting.harvest(0, 0);
      expect(result.ok && result.value.quantity).toBe(21);
    });

    it('drops the bunches on regrow, so the next ripening rolls again', () => {
      const { f, crop } = ripeBanana();
      crop.fruitCount = 3;
      expect(f.planting.harvest(0, 0).ok).toBeTrue();
      const regrown = f.grid.get(0, 0)!.crop!;
      expect(regrown).toBe(crop);
      expect('fruitCount' in regrown).toBeFalse();
      waterAllAndEndDay(f, 10);
      expect(regrown.fruitCount).toBeGreaterThanOrEqual(1);
    });

    it('keeps the bunches when the inventory is full, so a later harvest gives the same amount', () => {
      const { f, crop } = ripeBanana({ maxPerItem: 15 });
      crop.fruitCount = 2;
      expect(reasonOf(f.planting.harvest(0, 0))).toBe('INVENTORY_FULL');
      expect(crop.fruitCount).toBe(2);
    });
  });

  describe('harvestAll', () => {
    it('harvests every ripe plot and leaves unripe, withered and empty ones', () => {
      const f = createFixture();
      plantAt(f, 0, 0, 'carrot');
      plantAt(f, 3, 1, 'berry');
      plantAt(f, 1, 2, 'carrot');
      waterAllAndEndDay(f, 4);
      f.grid.get(1, 2)!.crop!.withered = true;
      plantAt(f, 2, 2, 'carrot');
      f.planting.till(4, 4);

      const harvested = f.planting.harvestAll();

      expect(harvested.map((h) => h.itemId)).toEqual(['carrot', 'berry']);
      expect(f.inventory.count('carrot')).toBe(harvested[0].quantity);
      expect(f.inventory.count('berry')).toBe(harvested[1].quantity);
      expect(f.grid.get(1, 2)!.crop).not.toBeNull();
      expect(f.grid.get(2, 2)!.crop).not.toBeNull();
      expectInvariants(f);
    });

    it('skips a plot whose yield does not fit and goes on with the others', () => {
      const f = createFixture({ maxPerItem: 1 });
      plantAt(f, 0, 0, 'berry');
      plantAt(f, 1, 0, 'berry');
      plantAt(f, 2, 0, 'carrot');
      f.inventory.add('berry', 1);
      waterAllAndEndDay(f, 4);
      spyOn(f.rng, 'int').and.returnValue(1);

      expect(f.planting.harvestAll().map((h) => h.itemId)).toEqual(['carrot']);
      expect(f.grid.get(0, 0)!.crop!.harvestsDone).toBe(0);
    });

    it('returns nothing when nothing is ripe', () => {
      const f = createFixture();
      plantAt(f, 0, 0, 'carrot');
      expect(f.planting.harvestAll()).toEqual([]);
    });
  });

  describe('clearCrop', () => {
    it('removes a withered crop, spends energy and emits CropCleared', () => {
      const f = createFixture();
      plantAt(f, 0, 0, 'carrot');
      f.grid.get(0, 0)!.crop!.withered = true;
      const energy = f.stats.energy;
      expect(f.planting.clearCrop(0, 0).ok).toBeTrue();
      expect(f.grid.get(0, 0)!.state).toBe('tilled');
      expect(f.grid.get(0, 0)!.crop).toBeNull();
      expect(f.stats.energy).toBe(energy - PlantingConfig.clearEnergyCost);
      expect(f.events.at(-1)).toEqual({ type: 'CropCleared', x: 0, y: 0, cropId: 'carrot' });
    });

    it('reports NO_CROP for empty plots and for healthy crops', () => {
      const f = createFixture();
      expect(reasonOf(f.planting.clearCrop(0, 0))).toBe('NO_CROP');
      plantAt(f, 0, 0, 'carrot');
      expect(reasonOf(f.planting.clearCrop(0, 0))).toBe('NO_CROP');
      expect(f.grid.get(0, 0)!.state).toBe('planted');
    });

    it('fails without enough energy', () => {
      const f = createFixture();
      plantAt(f, 0, 0, 'carrot');
      f.grid.get(0, 0)!.crop!.withered = true;
      f.stats.energy = 0;
      expect(reasonOf(f.planting.clearCrop(0, 0))).toBe('INSUFFICIENT_ENERGY');
      expect(f.grid.get(0, 0)!.crop).not.toBeNull();
    });
  });

  describe('removeCrop', () => {
    for (const state of ['growing', 'ripe', 'withered']) {
      it(`removes a ${state} crop without a harvest, spends energy and emits CropCleared`, () => {
        const f = createFixture();
        plantAt(f, 0, 0, 'carrot');
        const crop = f.grid.get(0, 0)!.crop!;
        if (state === 'ripe') crop.stageIndex = f.registry.get('carrot')!.stages.length - 1;
        crop.withered = state === 'withered';
        const energy = f.stats.energy;
        expect(f.planting.removeCrop(0, 0).ok).toBeTrue();
        expect(f.grid.get(0, 0)!.state).toBe('tilled');
        expect(f.grid.get(0, 0)!.crop).toBeNull();
        expect(f.inventory.count('carrot')).toBe(0);
        expect(f.stats.energy).toBe(energy - PlantingConfig.clearEnergyCost);
        expect(f.events.at(-1)).toEqual({ type: 'CropCleared', x: 0, y: 0, cropId: 'carrot' });
      });
    }

    it('reports NO_CROP for plots without a crop', () => {
      const f = createFixture();
      expect(reasonOf(f.planting.removeCrop(0, 0))).toBe('NO_CROP');
      f.planting.till(0, 0);
      expect(reasonOf(f.planting.removeCrop(0, 0))).toBe('NO_CROP');
    });

    it('keeps the crop without enough energy', () => {
      const f = createFixture();
      plantAt(f, 0, 0, 'carrot');
      f.stats.energy = 0;
      expect(reasonOf(f.planting.removeCrop(0, 0))).toBe('INSUFFICIENT_ENERGY');
      expect(f.grid.get(0, 0)!.crop).not.toBeNull();
    });
  });

  it('returns OUT_OF_BOUNDS for every action on invalid coordinates (edge 14)', () => {
    const f = createFixture({ width: 3, height: 2 });
    const bad: [number, number][] = [[-1, 0], [0, -1], [3, 0], [0, 2], [0.5, 0], [NaN, 0]];
    for (const [x, y] of bad) {
      expect(reasonOf(f.planting.till(x, y))).toBe('OUT_OF_BOUNDS');
      expect(reasonOf(f.planting.plant(x, y, 'carrot_seed'))).toBe('OUT_OF_BOUNDS');
      expect(reasonOf(f.planting.harvest(x, y))).toBe('OUT_OF_BOUNDS');
      expect(reasonOf(f.planting.clearCrop(x, y))).toBe('OUT_OF_BOUNDS');
      expect(reasonOf(f.planting.removeCrop(x, y))).toBe('OUT_OF_BOUNDS');
    }
  });
});
