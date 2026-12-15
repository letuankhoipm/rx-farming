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
    expect(registry.all().map((c) => c.id)).toEqual(['carrot', 'potato', 'tomato', 'pumpkin', 'cabbage', 'apple_tree', 'orange_tree', 'pear_tree', 'banana_tree', 'tomato_plant']);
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
      expect(visual.seasonal!.autumn!.tint).toBe(0xffd9a0);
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
    });

    it('accepts the vine trunk and bush canopy traits', () => {
      expect(
        visualProblems((c) => {
          c.visual!.trunk.style = 'vine';
          c.visual!.canopy.shape = 'bush';
        }),
      ).toEqual([]);
    });

    it('accepts a slot tilt within -90..90 degrees and rejects anything else', () => {
      expect(visualProblems((c) => (c.visual!.fruit!.slots = (c.visual!.fruit!.slots ?? []).map((s) => ({ ...s, tilt: -35 }))))).toEqual([]);
      expect(visualProblems((c) => (c.visual!.fruit!.slots = (c.visual!.fruit!.slots ?? []).map((s) => ({ ...s, tilt: 120 })))).join()).toContain(
        'fruit.slots tilt must be between -90 and 90 degrees',
      );
      expect(visualProblems((c) => (c.visual!.fruit!.slots = (c.visual!.fruit!.slots ?? []).map((s) => ({ ...s, tilt: 'left' as never })))).join()).toContain('tilt');
    });

    it('accepts the pear and bunch fruit shapes', () => {
      expect(visualProblems((c) => (c.visual!.fruit!.shape = 'pear'))).toEqual([]);
      expect(visualProblems((c) => (c.visual!.fruit!.shape = 'bunch'))).toEqual([]);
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
