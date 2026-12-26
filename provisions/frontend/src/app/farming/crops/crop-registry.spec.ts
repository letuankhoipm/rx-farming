import { RawCropDefinition } from '../model/types';
import { BERRY, DEFAULT_CROP_DATA } from '../testing/farming-test-kit';
import { CropDefinitionError, CropRegistry } from './crop-registry';

describe('CropRegistry', () => {
  const valid = (): RawCropDefinition => JSON.parse(JSON.stringify(BERRY));
  const problemsFor = (mutate: (c: RawCropDefinition) => void): string[] => {
    const crop = valid();
    mutate(crop);
    try {
      new CropRegistry([crop]);
    } catch (e) {
      return (e as CropDefinitionError).problems;
    }
    return [];
  };

  it('loads the default crops', () => {
    const registry = new CropRegistry(DEFAULT_CROP_DATA);
    expect(registry.all().map((c) => c.id)).toEqual(['carrot', 'potato', 'tomato', 'cabbage', 'apple_tree', 'orange_tree', 'pear_tree', 'durian_tree', 'avocado_tree', 'mango_tree', 'guava_tree', 'tamarind_tree', 'rambutan_tree', 'longan_tree', 'banana_tree', 'coconut_tree', 'rice_plant', 'sugarcane_plant', 'tomato_plant', 'dragon_fruit_plant', 'passion_fruit_vine', 'pumpkin_vine', 'winter_melon_vine', 'winged_bean_vine', 'yardlong_bean_vine', 'cucumber_vine', 'bottle_gourd_vine', 'luffa_vine', 'purple_grape_vine', 'green_grape_vine', 'watermelon', 'cantaloupe_vine', 'tulip', 'white_radish', 'potato_plant', 'dracaena_tree', 'cypress_tree', 'olive_tree']);
  });

  describe('fruitSet', () => {
    const withSet = (fruitSet: unknown) => problemsFor((c) => (c.fruitSet = fruitSet as RawCropDefinition['fruitSet']));
    const ok = { min: 1, max: 4, perFruit: 10, season: { summer: 1, winter: -1 }, weather: { rainy: 1, snowy: -1 } };

    it('accepts a valid fruit set and keeps it on the definition', () => {
      expect(withSet(ok)).toEqual([]);
      const crop = valid();
      crop.fruitSet = ok;
      expect(new CropRegistry([crop]).get('berry')!.fruitSet).toEqual(ok);
    });

    it('gives the banana 1 to 4 bunches of 10 bananas', () => {
      const banana = new CropRegistry(DEFAULT_CROP_DATA).get('banana_tree')!;
      expect(banana.fruitSet).toEqual(jasmine.objectContaining({ min: 1, max: 4, perFruit: 10 }));
      expect(banana.fruitSet!.max).toBeLessThanOrEqual(banana.visual!.fruit!.maxVisible);
    });

    it('rejects a min below 1, a non-integer count and min > max', () => {
      expect(withSet({ ...ok, min: 0 }).join()).toContain('fruitSet min/max must be integers >= 1');
      expect(withSet({ ...ok, max: 2.5 }).join()).toContain('fruitSet min/max must be integers >= 1');
      expect(withSet({ ...ok, min: 3, max: 2 }).join()).toContain('fruitSet.min must be <= fruitSet.max');
    });

    it('rejects a perFruit that is not an integer >= 1', () => {
      expect(withSet({ ...ok, perFruit: 0 }).join()).toContain('fruitSet.perFruit must be an integer >= 1');
      expect(withSet({ ...ok, perFruit: undefined }).join()).toContain('perFruit');
    });

    it('rejects more clusters than the tree can show', () => {
      const banana = JSON.parse(JSON.stringify(DEFAULT_CROP_DATA.find((c) => c.id === 'banana_tree'))) as RawCropDefinition;
      banana.fruitSet = { ...ok, max: 5 };
      expect(() => new CropRegistry([banana])).toThrowError(/fruitSet.max must be <= visual.fruit.maxVisible \(4\)/);
    });

    it('rejects unknown seasons and weathers, and shifts outside -3..3 or not whole', () => {
      expect(withSet({ ...ok, season: { monsoon: 1 } }).join()).toContain('unknown season "monsoon" in fruitSet.season');
      expect(withSet({ ...ok, weather: { foggy: 1 } }).join()).toContain('unknown weather "foggy" in fruitSet.weather');
      expect(withSet({ ...ok, season: { summer: 4 } }).join()).toContain('fruitSet.season.summer must be an integer between -3 and 3');
      expect(withSet({ ...ok, weather: { rainy: 0.5 } }).join()).toContain('fruitSet.weather.rainy must be an integer');
      expect(withSet({ ...ok, weather: [1] }).join()).toContain('fruitSet.weather must map a weather to a shift');
    });
  });

  it('looks crops up by id and by seed item', () => {
    const registry = new CropRegistry(DEFAULT_CROP_DATA);
    expect(registry.get('carrot')?.seedItemId).toBe('carrot_seed');
    expect(registry.has('carrot')).toBeTrue();
    expect(registry.has('nope')).toBeFalse();
    expect(registry.findBySeed('tomato_seed')?.id).toBe('tomato');
    expect(registry.findBySeed('nope')).toBeUndefined();
  });

  it('applies defaults for requiredFarmingLevel and maxWitherDays', () => {
    const crop = new CropRegistry([valid()]).get('berry')!;
    expect(crop.requiredFarmingLevel).toBe(1);
    expect(crop.maxWitherDays).toBe(3);
    expect(new CropRegistry([valid()], 5).get('berry')!.maxWitherDays).toBe(5);
  });

  it('keeps explicit requiredFarmingLevel and maxWitherDays', () => {
    const crop = new CropRegistry([{ ...valid(), requiredFarmingLevel: 4, maxWitherDays: 1 }]).get('berry')!;
    expect(crop.requiredFarmingLevel).toBe(4);
    expect(crop.maxWitherDays).toBe(1);
  });

  it('rejects fewer than 2 stages', () => {
    expect(problemsFor((c) => (c.stages = [c.stages[0]]))[0]).toContain('at least 2 stages');
  });

  it('rejects a twisted trunk or a sparse crown flag that is not a boolean', () => {
    const olive = new CropRegistry(DEFAULT_CROP_DATA).get('olive_tree')!;
    const problems = (mutate: (v: NonNullable<RawCropDefinition['visual']>) => void): string[] => {
      const crop = JSON.parse(JSON.stringify(olive)) as RawCropDefinition;
      mutate(crop.visual!);
      try {
        new CropRegistry([crop]);
        return [];
      } catch (e) {
        return (e as CropDefinitionError).problems;
      }
    };
    expect(problems(() => undefined)).toEqual([]);
    expect(problems((v) => (v.trunk.twisted = 'yes' as unknown as boolean)).join()).toContain('trunk.twisted must be true or false');
    expect(problems((v) => (v.canopy.sparse = 1 as unknown as boolean)).join()).toContain('canopy.sparse must be true or false');
  });

  it('keeps a long-leaf crown flag when it is a boolean, leaves it out when absent, and rejects anything else', () => {
    const registry = new CropRegistry(DEFAULT_CROP_DATA);
    expect(registry.get('mango_tree')!.visual!.canopy.longLeaves).toBeTrue();
    expect('longLeaves' in registry.get('apple_tree')!.visual!.canopy).toBeFalse();
    const crop = JSON.parse(JSON.stringify(DEFAULT_CROP_DATA.find((c) => c.id === 'apple_tree'))) as RawCropDefinition;
    crop.visual = { ...crop.visual!, canopy: { ...crop.visual!.canopy, longLeaves: 'yes' as unknown as boolean } };
    expect(() => new CropRegistry([crop])).toThrowError(/canopy\.longLeaves must be true or false/);
  });

  it('keeps the feathery crown and straight trunk flags of the tamarind, leaves them out when absent, and rejects anything else', () => {
    const registry = new CropRegistry(DEFAULT_CROP_DATA);
    expect(registry.get('tamarind_tree')!.visual!.canopy.pinnateLeaves).toBeTrue();
    expect(registry.get('tamarind_tree')!.visual!.trunk.straight).toBeTrue();
    expect('pinnateLeaves' in registry.get('apple_tree')!.visual!.canopy).toBeFalse();
    expect('straight' in registry.get('apple_tree')!.visual!.trunk).toBeFalse();
    const apple = () => JSON.parse(JSON.stringify(DEFAULT_CROP_DATA.find((c) => c.id === 'apple_tree'))) as RawCropDefinition;
    const withCanopy = (canopy: Record<string, unknown>) => {
      const crop = apple();
      crop.visual = { ...crop.visual!, canopy: { ...crop.visual!.canopy, ...canopy } };
      return crop;
    };
    const crooked = apple();
    crooked.visual = { ...crooked.visual!, trunk: { ...crooked.visual!.trunk!, straight: 1 as unknown as boolean } };
    expect(() => new CropRegistry([crooked])).toThrowError(/trunk\.straight must be true or false/);
    expect(() => new CropRegistry([withCanopy({ pinnateLeaves: 'yes' })])).toThrowError(/canopy\.pinnateLeaves must be true or false/);
    expect(() => new CropRegistry([withCanopy({ pinnateLeaves: true, longLeaves: true })])).toThrowError(/pinnateLeaves and canopy\.longLeaves cannot both be true/);
  });

  it('keeps the twig crown flag of the apple and pear, leaves it out when absent, and rejects anything else or a mix with other leaf forms', () => {
    const registry = new CropRegistry(DEFAULT_CROP_DATA);
    expect(registry.get('apple_tree')!.visual!.canopy.twigLeaves).toBeTrue();
    expect(registry.get('pear_tree')!.visual!.canopy.twigLeaves).toBeTrue();
    expect('twigLeaves' in registry.get('durian_tree')!.visual!.canopy).toBeFalse();
    const withCanopy = (canopy: Record<string, unknown>) => {
      const crop = JSON.parse(JSON.stringify(DEFAULT_CROP_DATA.find((c) => c.id === 'apple_tree'))) as RawCropDefinition;
      crop.visual = { ...crop.visual!, canopy: { ...crop.visual!.canopy, ...canopy } };
      return crop;
    };
    expect(() => new CropRegistry([withCanopy({ twigLeaves: 'yes' })])).toThrowError(/canopy\.twigLeaves must be true or false/);
    expect(() => new CropRegistry([withCanopy({ longLeaves: true })])).toThrowError(/twigLeaves cannot be combined/);
    expect(() => new CropRegistry([withCanopy({ pinnateLeaves: true })])).toThrowError(/twigLeaves cannot be combined/);
  });

  it('keeps the teardrop crown taper of the pear, leaves it out when absent, and rejects anything but a number from 0 to 1', () => {
    const registry = new CropRegistry(DEFAULT_CROP_DATA);
    expect(registry.get('pear_tree')!.visual!.canopy.taper).toBe(0.6);
    expect('taper' in registry.get('apple_tree')!.visual!.canopy).toBeFalse();
    const withTaper = (taper: unknown) => {
      const crop = JSON.parse(JSON.stringify(DEFAULT_CROP_DATA.find((c) => c.id === 'pear_tree'))) as RawCropDefinition;
      crop.visual = { ...crop.visual!, canopy: { ...crop.visual!.canopy, taper: taper as number } };
      return crop;
    };
    expect(() => new CropRegistry([withTaper(0)])).not.toThrow();
    expect(() => new CropRegistry([withTaper(1)])).not.toThrow();
    [-0.1, 1.5, 'steep', Number.NaN].forEach((bad) => expect(() => new CropRegistry([withTaper(bad)])).withContext(String(bad)).toThrowError(/canopy\.taper must be a number from 0 to 1/));
  });

  it('keeps the broad-leaf crown and low-branching trunk flags of the guava, leaves them out when absent, and rejects anything else', () => {
    const registry = new CropRegistry(DEFAULT_CROP_DATA);
    expect(registry.get('guava_tree')!.visual!.canopy.broadLeaves).toBeTrue();
    expect(registry.get('guava_tree')!.visual!.trunk.lowBranches).toBeTrue();
    expect('broadLeaves' in registry.get('apple_tree')!.visual!.canopy).toBeFalse();
    expect('lowBranches' in registry.get('apple_tree')!.visual!.trunk).toBeFalse();
    const crop = JSON.parse(JSON.stringify(DEFAULT_CROP_DATA.find((c) => c.id === 'apple_tree'))) as RawCropDefinition;
    crop.visual = { ...crop.visual!, canopy: { ...crop.visual!.canopy, broadLeaves: 'yes' as unknown as boolean }, trunk: { ...crop.visual!.trunk, lowBranches: 1 as unknown as boolean } };
    expect(() => new CropRegistry([crop])).toThrowError(/canopy\.broadLeaves must be true or false/);
    expect(() => new CropRegistry([crop])).toThrowError(/trunk\.lowBranches must be true or false/);
  });

  it('lets an ornamental have its mature stage alone', () => {
    expect(problemsFor((c) => ((c.ornamental = true), (c.stages = [c.stages[c.stages.length - 1]])))).toEqual([]);
  });

  it('rejects an ornamental flag that is not a boolean', () => {
    expect(problemsFor((c) => (c.ornamental = 'yes' as unknown as boolean))[0]).toContain('ornamental must be true or false');
  });

  it('rejects an ornamental with no stage', () => {
    expect(problemsFor((c) => ((c.ornamental = true), (c.stages = [])))[0]).toContain('at least 1 stage');
  });

  it('rejects yield.min > yield.max', () => {
    expect(problemsFor((c) => (c.yield = { min: 3, max: 1 }))[0]).toContain('yield.min must be <= yield.max');
  });

  it('rejects empty seasons', () => {
    expect(problemsFor((c) => (c.seasons = []))[0]).toContain('seasons must not be empty');
  });

  it('rejects unknown seasons', () => {
    expect(problemsFor((c) => (c.seasons = ['spring', 'monsoon']))[0]).toContain('unknown season');
  });

  it('rejects negative numbers', () => {
    expect(problemsFor((c) => (c.stages[0].daysRequired = -1))[0]).toContain('daysRequired');
    expect(problemsFor((c) => (c.yield = { min: -1, max: 2 }))[0]).toContain('yield min/max');
    expect(problemsFor((c) => (c.xpOnHarvest = -5))[0]).toContain('xpOnHarvest');
    expect(problemsFor((c) => (c.requiredFarmingLevel = -1))[0]).toContain('requiredFarmingLevel');
    expect(problemsFor((c) => (c.maxWitherDays = -1))[0]).toContain('maxWitherDays');
  });

  it('rejects invalid regrow settings', () => {
    expect(problemsFor((c) => (c.regrow = { daysToRegrow: 0 }))[0]).toContain('daysToRegrow');
    expect(problemsFor((c) => (c.regrow = { daysToRegrow: 2, maxHarvests: 0 }))[0]).toContain('maxHarvests');
  });

  it('rejects missing ids', () => {
    const problems = problemsFor((c) => {
      c.id = '';
      c.seedItemId = '';
      c.harvestItemId = '';
    });
    expect(problems.length).toBe(3);
  });

  it('rejects duplicate crop ids and duplicate seed items', () => {
    expect(() => new CropRegistry([valid(), valid()])).toThrowError(CropDefinitionError, /duplicate crop id/);
    expect(() => new CropRegistry([valid(), { ...valid(), id: 'other' }])).toThrowError(/seedItemId/);
  });

  it('reports every problem at once', () => {
    const bad = { ...valid(), id: 'bad', seasons: [], xpOnHarvest: -1 };
    try {
      new CropRegistry([bad]);
      fail('expected CropDefinitionError');
    } catch (e) {
      expect((e as CropDefinitionError).problems.length).toBe(2);
      expect((e as Error).message).toContain('Invalid crop definitions');
    }
  });

  describe('tree visual (RXF-004)', () => {
    const apple = (): RawCropDefinition => JSON.parse(JSON.stringify(DEFAULT_CROP_DATA.find((c) => c.id === 'apple_tree')));
    const visualProblems = (mutate: (c: RawCropDefinition) => void): string[] => {
      const crop = apple();
      mutate(crop);
      try {
        new CropRegistry([crop]);
      } catch (e) {
        return (e as CropDefinitionError).problems;
      }
      return [];
    };

    it('normalises colours to numbers and applies defaults', () => {
      const visual = new CropRegistry([apple()]).get('apple_tree')!.visual!;
      expect(visual.trunk.color).toBe(0x7a4a21);
      expect(visual.canopy.offset).toEqual({ x: 0, y: 0 });
      expect(visual.fruit!.ripeness.ripe).toBe(0xd63a2f);
      expect(visual.seasonal!.autumn!.tint).toBe(0xffffff);
      expect(visual.seasonal!.autumn!.leafColor).toBe(0xdda02c);
    });

    it('defaults keyPrefix to tree_<cropId> and fruit.maxVisible to 6', () => {
      const visual = new CropRegistry([
        (() => {
          const crop = apple();
          delete crop.visual!.keyPrefix;
          delete crop.visual!.fruit!.maxVisible;
          return crop;
        })(),
      ]).get('apple_tree')!.visual!;
      expect(visual.keyPrefix).toBe('tree_apple_tree');
      expect(visual.fruit!.maxVisible).toBe(6);
    });

    it('defaults fruit.scale to 1 and rejects a scale that is not a positive number', () => {
      const crop = apple();
      delete crop.visual!.fruit!.scale;
      expect(new CropRegistry([crop]).get('apple_tree')!.visual!.fruit!.scale).toBe(1);
      expect(visualProblems((c) => (c.visual!.fruit!.scale = 0)).join()).toContain('fruit.scale');
    });

    it('defaults canopy.hangingBoughs to false and rejects a value that is not true or false', () => {
      const crop = apple();
      delete crop.visual!.canopy.hangingBoughs;
      expect(new CropRegistry([crop]).get('apple_tree')!.visual!.canopy.hangingBoughs).toBeFalse();
      expect(visualProblems((c) => ((c.visual!.canopy as { hangingBoughs?: unknown }).hangingBoughs = 'yes')).join()).toContain('canopy.hangingBoughs');
    });

    it('leaves crops without a visual untouched', () => {
      expect(new CropRegistry(DEFAULT_CROP_DATA).get('carrot')!.visual).toBeUndefined();
    });

    it('rejects stageStates whose length differs from the stages', () => {
      expect(visualProblems((c) => c.visual!.stageStates.pop()).join()).toContain('stageStates length');
    });

    it('rejects a last stageStates entry that is not mature', () => {
      expect(visualProblems((c) => (c.visual!.stageStates[2] = 'young')).join()).toContain('must be "mature"');
    });

    it('rejects unknown stageStates entries and unknown kinds', () => {
      expect(visualProblems((c) => (c.visual!.stageStates[0] = 'fruiting')).join()).toContain('stageStates entries');
      expect(visualProblems((c) => (c.visual!.kind = 'bush')).join()).toContain('unknown kind');
    });

    it('rejects non-empty slots with fewer entries than maxVisible, but accepts empty slots', () => {
      expect(visualProblems((c) => c.visual!.fruit!.slots!.splice(3)).join()).toContain('fewer than maxVisible');
      expect(visualProblems((c) => (c.visual!.fruit!.slots = [])).length).toBe(0);
    });

    it('rejects bad sizes, colours, shapes, slots and seasons', () => {
      expect(visualProblems((c) => (c.visual!.trunk.width = 0)).join()).toContain('trunk width/height');
      expect(visualProblems((c) => delete c.visual!.canopy.sizeByState['young']).join()).toContain('sizeByState.young');
      expect(visualProblems((c) => (c.visual!.canopy.baseColor = 'green')).join()).toContain('canopy.baseColor');
      expect(visualProblems((c) => (c.visual!.canopy.shape = 'square')).join()).toContain('canopy.shape');
      expect(visualProblems((c) => (c.visual!.fruit!.slots![0].x = 3)).join()).toContain('between -2 and 2');
      expect(visualProblems((c) => (c.visual!.seasonal!['monsoon'] = {})).join()).toContain('unknown season');
      expect(visualProblems((c) => (c.visual!.fruit!.maxVisible = 0)).join()).toContain('maxVisible');
      expect(visualProblems((c) => (c.visual!.fruit!.fruitId = '')).join()).toContain('fruitId');
    });

    it('rejects unknown trunk styles, fruit shapes and bad frond settings', () => {
      expect(visualProblems((c) => (c.visual!.trunk.style = 'metal')).join()).toContain('trunk.style');
      expect(visualProblems((c) => (c.visual!.fruit!.shape = 'cube')).join()).toContain('fruit.shape');
      expect(visualProblems((c) => (c.visual!.canopy.fronds = { count: 0 })).join()).toContain('fronds.count');
      expect(visualProblems((c) => (c.visual!.canopy.fronds = { droop: 2 })).join()).toContain('fronds.droop');
      expect(visualProblems((c) => (c.visual!.canopy.fronds = { drape: 0.95 })).join()).toContain('fronds.drape must be between 0 and 0.9');
      expect(visualProblems((c) => (c.visual!.canopy.fronds = { drape: 0.6 }))).toEqual([]);
      expect(visualProblems((c) => (c.visual!.canopy.fronds = { leaflets: 'yes' as never })).join()).toContain('fronds.leaflets must be true or false');
      expect(visualProblems((c) => (c.visual!.canopy.fronds = { leaflets: true }))).toEqual([]);
    });

    it('accepts a tuft spread over a patch of ground and keeps fronds.spread absent unless authored', () => {
      expect(visualProblems((c) => (c.visual!.canopy.fronds = { spread: 0.7 }))).toEqual([]);
      expect(visualProblems((c) => (c.visual!.canopy.fronds = { spread: 0 })).join()).toContain('canopy.fronds.spread must be above 0 and at most 0.9');
      expect(visualProblems((c) => (c.visual!.canopy.fronds = { spread: 1 })).join()).toContain('canopy.fronds.spread');
      expect('spread' in new CropRegistry(DEFAULT_CROP_DATA).get('sugarcane_plant')!.visual!.canopy.fronds).toBeFalse();
    });

    it('accepts the cane trunk and narrow, whole fronds, and keeps blade/torn absent unless authored', () => {
      expect(visualProblems((c) => (c.visual!.trunk.style = 'cane'))).toEqual([]);
      expect(visualProblems((c) => (c.visual!.canopy.fronds = { blade: 0.35, torn: false }))).toEqual([]);
      const plain = new CropRegistry([JSON.parse(JSON.stringify(DEFAULT_CROP_DATA.find((c) => c.id === 'banana_tree')))]).get('banana_tree')!;
      expect('blade' in plain.visual!.canopy.fronds).toBeFalse();
      expect('torn' in plain.visual!.canopy.fronds).toBeFalse();
    });

    it('rejects a frond blade outside 0.2..2 and a torn flag that is not a boolean', () => {
      expect(visualProblems((c) => (c.visual!.canopy.fronds = { blade: 0.1 })).join()).toContain('canopy.fronds.blade must be between 0.2 and 2');
      expect(visualProblems((c) => (c.visual!.canopy.fronds = { blade: 3 })).join()).toContain('canopy.fronds.blade');
      expect(visualProblems((c) => (c.visual!.canopy.fronds = { torn: 'no' as never })).join()).toContain('canopy.fronds.torn must be true or false');
    });

    it('keeps visual.flooded absent unless authored and rejects a value that is not true or false', () => {
      const registry = new CropRegistry(DEFAULT_CROP_DATA);
      expect('flooded' in registry.get('banana_tree')!.visual!).toBeFalse();
      expect(registry.all().filter((crop) => crop.visual?.flooded).map((crop) => crop.id)).toEqual(['rice_plant']);
      expect(visualProblems((c) => ((c.visual as { flooded?: unknown }).flooded = 'yes')).join()).toContain('flooded');
    });

    it('keeps trunk.smooth absent unless authored and rejects a value that is not true or false', () => {
      const registry = new CropRegistry(DEFAULT_CROP_DATA);
      expect('smooth' in registry.get('apple_tree')!.visual!.trunk).toBeFalse();
      expect(registry.get('orange_tree')!.visual!.trunk.smooth).toBeTrue();
      expect(visualProblems((c) => ((c.visual!.trunk as { smooth?: unknown }).smooth = 'yes')).join()).toContain('trunk.smooth');
    });

    it('accepts the bush canopy trait', () => {
      expect(visualProblems((c) => (c.visual!.canopy.shape = 'bush'))).toEqual([]);
      expect(visualProblems((c) => (c.visual!.canopy.shape = 'cone'))).toEqual([]);
    });

    describe('climbing plants', () => {
      type Visual = NonNullable<RawCropDefinition['visual']>;

      const climber = (change: (visual: Visual) => void = () => {}) =>
        visualProblems((c) => {
          const visual = c.visual!;
          visual.trunk.style = 'vine';
          visual.canopy.shape = 'vines';
          visual.canopy.hangingBoughs = false;
          visual.support = { height: 3.2, width: 0.2, color: '#b08d4f' };
          change(visual);
        });

      it('accepts a vine on a support and fills in every other trait', () => {
        expect(climber()).toEqual([]);
      });

      it('rejects a vine, its leaves or its fruit without a support to climb', () => {
        const problems = climber((v) => {
          delete v.support;
          v.fruit!.shape = 'melon';
        }).join();
        expect(problems).toContain('trunk.style "vine" needs a support');
        expect(problems).toContain('canopy.shape "vines" needs a support');
        expect(problems).toContain('fruit.shape "melon" needs a support');
      });

      it('keeps vine.woody and autumnColor absent unless authored, and rejects values that are not true or false', () => {
        const registry = new CropRegistry(DEFAULT_CROP_DATA);
        expect('woody' in registry.get('tomato_plant')!.visual!.vine!).toBeFalse();
        expect('autumnColor' in registry.get('tomato_plant')!.visual!).toBeFalse();
        const problems = climber((v) => {
          v.vine = { woody: 'yes' as never };
          v.autumnColor = 1 as never;
        }).join();
        expect(problems).toContain('vine.woody');
        expect(problems).toContain('autumnColor');
      });

      it('rejects autumnColor on a plant that does not climb', () => {
        expect(visualProblems((c) => (c.visual!.autumnColor = true)).join()).toContain('autumnColor needs a support');
      });

      it('rejects a support for a plant that does not climb', () => {
        expect(climber((v) => (v.trunk.style = 'woody')).join()).toContain('a support needs trunk.style "vine" and canopy.shape "vines"');
      });

      it('rejects a support lower than 0.9 times the mature plant', () => {
        expect(climber((v) => (v.support!.height = 2.7)).join()).toContain('support.height must be at least 0.9 times the mature canopy height');
      });

      const bad: [string, (v: Visual) => void][] = [
        ['support.kind', (v) => (v.support!.kind = 'ladder')],
        ['support.material', (v) => (v.support!.material = 'glass')],
        ['support.height', (v) => (v.support!.height = 0)],
        ['support.width', (v) => (v.support!.width = undefined)],
        ['support.color', (v) => (v.support!.color = 'brown')],
        ['support.crossbars', (v) => (v.support!.crossbars = 9)],
        ['support.ties', (v) => (v.support!.ties = -1)],
        ['support.net', (v) => (v.support!.net = 'yes' as never)],
        ['support.ring.radius', (v) => (v.support!.ring = { radius: 0 })],
        ['support.ring.color', (v) => (v.support!.ring = { color: 'grey' })],
        ['vine.coils', (v) => (v.vine = { coils: 2.5 })],
        ['vine.coilDirection', (v) => (v.vine = { coilDirection: 'left' })],
        ['vine.thickness', (v) => (v.vine = { thickness: 0 })],
        ['vine.tendrils', (v) => (v.vine = { tendrils: 99 })],
        ['vine.tendrilColor', (v) => (v.vine = { tendrilColor: 'green' })],
        ['vine.climb.young', (v) => (v.vine = { climb: { young: 1.5 } })],
        ['leaf.shape', (v) => (v.leaf = { shape: 'needle' })],
        ['leaf.size', (v) => (v.leaf = { size: 2 })],
        ['leaf.count', (v) => (v.leaf = { count: 0 })],
        ['leaf.lobes', (v) => (v.leaf = { lobes: 20 })],
        ['leaf.serrated', (v) => (v.leaf = { serrated: 1 as never })],
        ['leaf.color', (v) => (v.leaf = { color: 'green' })],
        ['leaf.frontRatio', (v) => (v.leaf = { frontRatio: 0.5 })],
        ['flower.shape', (v) => (v.flower = { shape: 'rose', color: '#ffffff' })],
        ['flower.color', (v) => (v.flower = { shape: 'star' })],
        ['flower.size', (v) => (v.flower = { color: '#ffffff', size: 3 })],
        ['fruit.hang', (v) => (v.fruit!.hang = 'up')],
        ['fruit.stalk', (v) => (v.fruit!.stalk = 1.5)],
        ['fruit.pattern', (v) => (v.fruit!.pattern = 'dots')],
        ['fruit.sling', (v) => (v.fruit!.sling = 'rope')],
        ['fruit.winged', (v) => (v.fruit!.winged = 'yes' as never)],
        ['fruit.length', (v) => (v.fruit!.length = 0)],
      ];
      bad.forEach(([field, change]) => it(`rejects an invalid ${field}`, () => expect(climber(change).join()).toContain(field)));
    });

    it('accepts a slot tilt within -180..180 degrees (upright plumes) and rejects anything else', () => {
      expect(visualProblems((c) => (c.visual!.fruit!.slots = (c.visual!.fruit!.slots ?? []).map((s) => ({ ...s, tilt: -35 }))))).toEqual([]);
      expect(visualProblems((c) => (c.visual!.fruit!.slots = (c.visual!.fruit!.slots ?? []).map((s) => ({ ...s, tilt: 172 }))))).toEqual([]);
      expect(visualProblems((c) => (c.visual!.fruit!.slots = (c.visual!.fruit!.slots ?? []).map((s) => ({ ...s, tilt: 200 })))).join()).toContain(
        'fruit.slots tilt must be between -180 and 180 degrees',
      );
      expect(visualProblems((c) => (c.visual!.fruit!.slots = (c.visual!.fruit!.slots ?? []).map((s) => ({ ...s, tilt: 'left' as never })))).join()).toContain('tilt');
    });

    it('accepts a fruit bend within 0..0.5 and rejects anything else', () => {
      expect(visualProblems((c) => (c.visual!.fruit!.bend = 0.1))).toEqual([]);
      expect(visualProblems((c) => (c.visual!.fruit!.bend = 0.8)).join()).toContain('fruit.bend must be between 0 and 0.5');
      expect(visualProblems((c) => (c.visual!.fruit!.bend = -0.1)).join()).toContain('fruit.bend');
    });

    it('accepts the pear and bunch fruit shapes', () => {
      expect(visualProblems((c) => (c.visual!.fruit!.shape = 'pear'))).toEqual([]);
      expect(visualProblems((c) => (c.visual!.fruit!.shape = 'coconut'))).toEqual([]);
      expect(visualProblems((c) => (c.visual!.fruit!.shape = 'durian'))).toEqual([]);
      expect(visualProblems((c) => (c.visual!.fruit!.shape = 'bunch'))).toEqual([]);
    });

    it('accepts the mango fruit shape', () => {
      expect(visualProblems((c) => (c.visual!.fruit!.shape = 'mango'))).toEqual([]);
    });

    it('accepts the beaded pod fruit shape', () => {
      expect(visualProblems((c) => (c.visual!.fruit!.shape = 'beaded'))).toEqual([]);
    });

    it('accepts the hairy fruit shape', () => {
      expect(visualProblems((c) => (c.visual!.fruit!.shape = 'hairy'))).toEqual([]);
    });

    it('accepts the blades canopy and the panicle and stalk fruit shapes', () => {
      expect(visualProblems((c) => (c.visual!.canopy.shape = 'blades'))).toEqual([]);
      expect(visualProblems((c) => (c.visual!.fruit!.shape = 'panicle'))).toEqual([]);
      expect(visualProblems((c) => (c.visual!.fruit!.shape = 'stalk'))).toEqual([]);
    });

    describe('root crop', () => {
      const radish = (mutate: (v: NonNullable<RawCropDefinition['visual']>) => void): string => {
        const crop = JSON.parse(JSON.stringify(DEFAULT_CROP_DATA.find((c) => c.id === 'white_radish'))) as RawCropDefinition;
        mutate(crop.visual!);
        try {
          new CropRegistry([crop]);
        } catch (e) {
          return (e as CropDefinitionError).problems.join();
        }
        return '';
      };

      it('accepts a root under lyrate basal leaves', () => {
        expect(radish(() => undefined)).toBe('');
        expect(radish((v) => (v.leaf!.shape = 'lanceolate'))).toBe('');
      });

      it('rejects a root that has no basal leaves to stand under', () => {
        expect(visualProblems((c) => (c.visual!.fruit!.shape = 'root')).join()).toContain('fruit.shape "root" needs canopy.shape "basal_leaves"');
        expect(radish((v) => (v.canopy.shape = 'round'))).toContain('fruit.shape "root" needs canopy.shape "basal_leaves"');
      });

      it('accepts a tuber under a bush, defaults the form to a taproot, and rejects an unknown form', () => {
        expect(radish((v) => ((v.canopy.shape = 'bush'), (v.root = { form: 'tuber' })))).toBe('');
        const crop = JSON.parse(JSON.stringify(DEFAULT_CROP_DATA.find((c) => c.id === 'white_radish'))) as RawCropDefinition;
        delete crop.visual!.root;
        expect(new CropRegistry([crop]).get('white_radish')!.visual!.root).toEqual({ form: 'taproot' });
        expect(radish((v) => (v.root = { form: 'bulb' }))).toContain('root.form must be one of taproot, tuber');
      });

      it('accepts tubers under upright herb stems that carry compound leaves without a support, and rejects rib leaves there', () => {
        const stems = (v: NonNullable<RawCropDefinition['visual']>) => {
          v.canopy!.shape = 'stems';
          v.root = { form: 'tuber' };
          v.leaf = { shape: 'pinnate', size: 0.5, count: 20, lobes: 5 };
        };
        expect(radish(stems)).toBe('');
        expect(radish((v) => (stems(v), (v.leaf!.shape = 'rib')))).toContain('leaf.shape "rib" needs a support');
        expect(radish((v) => (stems(v), (v.leaf!.count = 99)))).toContain('leaf.count');
      });

      it('rejects root settings on a plant whose fruit is not a root', () => {
        expect(visualProblems((c) => (c.visual!.root = { form: 'tuber' })).join()).toContain('root needs fruit.shape "root"');
      });

      it('rejects an unknown basal leaf shape', () => {
        expect(radish((v) => (v.leaf!.shape = 'heart'))).toContain('leaf.shape');
      });
    });

    describe('flower plant', () => {
      const flower = (mutate: (v: NonNullable<RawCropDefinition['visual']>) => void): string => {
        const tulip = JSON.parse(JSON.stringify(DEFAULT_CROP_DATA.find((c) => c.id === 'tulip'))) as RawCropDefinition;
        mutate(tulip.visual!);
        try {
          new CropRegistry([tulip]);
        } catch (e) {
          return (e as CropDefinitionError).problems.join();
        }
        return '';
      };

      it('fills in the leaves and the bloom, and takes every ripeness colour from the bloom', () => {
        const tulip = JSON.parse(JSON.stringify(DEFAULT_CROP_DATA.find((c) => c.id === 'tulip'))) as RawCropDefinition;
        delete tulip.visual!.leaf;
        tulip.visual!.bloom = { color: '#f0c030', center: '#202020' };
        const visual = new CropRegistry([tulip]).get('tulip')!.visual!;
        expect(visual.leaf).toEqual({ shape: 'lanceolate', count: { sapling: 1, young: 2, mature: 3 }, color: visual.canopy.baseColor });
        expect(visual.bloom).toEqual({ form: 'cup', color: 0xf0c030, petals: 6, size: 9, center: 0x202020 });
        expect(visual.fruit!.ripeness).toEqual({ unripe: 0xf0c030, ripening: 0xf0c030, ripe: 0xf0c030 });
      });

      const bad: [string, (v: NonNullable<RawCropDefinition['visual']>) => void][] = [
        ['fruit.shape "bloom" needs bloom', (v) => delete v.bloom],
        ['bloom.form', (v) => (v.bloom!.form = 'orchid')],
        ['bloom.color', (v) => delete v.bloom!.color],
        ['bloom.petals', (v) => (v.bloom!.petals = 2)],
        ['bloom.size', (v) => (v.bloom!.size = 9.5)],
        ['bloom.center', (v) => (v.bloom!.center = 'black')],
        ['bloom.variantColors[0]', (v) => (v.bloom!.variantColors = ['blue-ish'])],
        ['bloom.variantColors must be a list', (v) => (v.bloom!.variantColors = Array.from({ length: 9 }, () => '#ffffff'))],
        ['leaf.shape', (v) => (v.leaf!.shape = 'heart')],
        ['leaf.count', (v) => (v.leaf!.count = 3)],
        ['leaf.count.young', (v) => (v.leaf!.count = { young: 0 })],
        ['leaf.color', (v) => (v.leaf!.color = 'green')],
        ['leaf.spread must be above 0 and at most 0.9', (v) => (v.leaf!.spread = 0)],
        ['leaf.spread', (v) => (v.leaf!.spread = 1)],
      ];
      bad.forEach(([field, change]) => it(`rejects a flower with a bad ${field}`, () => expect(flower(change)).toContain(field)));
    });

    it('accepts the stem, fronds and crescent traits', () => {
      expect(
        visualProblems((c) => {
          c.visual!.trunk.style = 'stem';
          c.visual!.canopy.shape = 'fronds';
          c.visual!.fruit!.shape = 'crescent';
        }),
      ).toEqual([]);
    });
  });
});
