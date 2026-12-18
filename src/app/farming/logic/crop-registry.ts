import { PlantingConfig } from '../config/planting.config';
import { CropDataEntry, CropDefinition, FruitSetDefinition, SEASONS, Season, WEATHERS } from '../model/types';
import { MAX_FRUIT_SET_SHIFT } from './fruit-set';
import { CropPrototypes, DEFAULT_CROP_PROTOTYPES, resolveCropPrototype } from './crop-prototype';
import { normalizeTreeVisual } from './tree-visual-validation';

export class CropDefinitionError extends Error {
  constructor(public readonly problems: string[]) {
    super(`Invalid crop definitions:\n - ${problems.join('\n - ')}`);
    this.name = 'CropDefinitionError';
  }
}

/** Loads and validates crop definitions; fails loudly (throws) so bad data is caught at startup. */
export class CropRegistry {
  private readonly _byId = new Map<string, CropDefinition>();
  private readonly _bySeed = new Map<string, CropDefinition>();

  constructor(
    raw: readonly CropDataEntry[],
    private readonly _defaultMaxWitherDays: number = PlantingConfig.defaultMaxWitherDays,
    private readonly _prototypes: CropPrototypes = DEFAULT_CROP_PROTOTYPES,
  ) {
    const problems: string[] = [];
    for (const input of raw) {
      const problemsBefore = problems.length;
      const definition = this._normalize(input, problems);
      if (problems.length > problemsBefore) continue;

      if (this._byId.has(definition.id)) {
        problems.push(`${definition.id}: duplicate crop id`);
      } else if (this._bySeed.has(definition.seedItemId)) {
        problems.push(`${definition.id}: seedItemId "${definition.seedItemId}" already used by another crop`);
      } else {
        this._byId.set(definition.id, definition);
        this._bySeed.set(definition.seedItemId, definition);
      }
    }
    if (problems.length > 0) throw new CropDefinitionError(problems);
  }

  public get(cropId: string): CropDefinition | undefined {
    return this._byId.get(cropId);
  }

  public has(cropId: string): boolean {
    return this._byId.has(cropId);
  }

  public findBySeed(seedItemId: string): CropDefinition | undefined {
    return this._bySeed.get(seedItemId);
  }

  public all(): CropDefinition[] {
    return [...this._byId.values()];
  }

  private _normalize(entry: CropDataEntry, problems: string[]): CropDefinition {
    const id = entry.id ?? '';
    const problem = (message: string) => problems.push(`${id || '<missing id>'}: ${message}`);
    const input = resolveCropPrototype(entry, this._prototypes, problem);

    if (!id) problem('id is required');
    if (!input.seedItemId) problem('seedItemId is required');
    if (!input.harvestItemId) problem('harvestItemId is required');

    const seasons = (input.seasons ?? []).filter((s): s is Season => SEASONS.includes(s as Season));
    if (!input.seasons || input.seasons.length === 0) problem('seasons must not be empty');
    else if (seasons.length !== input.seasons.length) problem(`unknown season in [${input.seasons.join(', ')}]`);

    const wished = input.preferredSeasons;
    if (wished && (wished.length === 0 || wished.some((s) => !SEASONS.includes(s as Season)))) {
      problem(`preferredSeasons [${wished.join(', ')}] must name at least one season, and only known ones`);
    }
    // A crop may narrow the seasons of its prototype without repeating which of them it prefers.
    const preferredSeasons = seasons.filter((s) => wished?.includes(s));

    const ornamental = input.ornamental;
    if (ornamental !== undefined && typeof ornamental !== 'boolean') problem('ornamental must be true or false');
    const stages = input.stages ?? [];
    // An ornamental is planted already grown, so its one stage may be the mature one alone.
    if (stages.length < (ornamental === true ? 1 : 2)) problem(ornamental === true ? 'needs at least 1 stage' : 'needs at least 2 stages');
    stages.forEach((stage, i) => {
      if (!isNonNegativeInteger(stage.daysRequired)) problem(`stage ${i} daysRequired must be an integer >= 0`);
    });

    if (!isNonNegativeInteger(input.yield?.min) || !isNonNegativeInteger(input.yield?.max)) {
      problem('yield min/max must be integers >= 0');
    } else if (input.yield.min > input.yield.max) {
      problem('yield.min must be <= yield.max');
    }

    if (!isNonNegativeInteger(input.xpOnHarvest)) problem('xpOnHarvest must be an integer >= 0');

    const requiredFarmingLevel = input.requiredFarmingLevel ?? 1;
    if (!isNonNegativeInteger(requiredFarmingLevel)) problem('requiredFarmingLevel must be an integer >= 0');

    const maxWitherDays = input.maxWitherDays ?? this._defaultMaxWitherDays;
    if (!isNonNegativeInteger(maxWitherDays)) problem('maxWitherDays must be an integer >= 0');

    if (input.regrow) {
      if (!isNonNegativeInteger(input.regrow.daysToRegrow) || input.regrow.daysToRegrow < 1) {
        problem('regrow.daysToRegrow must be an integer >= 1');
      }
      const max = input.regrow.maxHarvests;
      if (max !== undefined && (!isNonNegativeInteger(max) || max < 1)) {
        problem('regrow.maxHarvests must be an integer >= 1');
      }
    }

    const deathRate = input.stormDeathRate;
    if (deathRate !== undefined && !(deathRate?.min >= 0 && deathRate.min <= deathRate.max && deathRate.max <= 1)) {
      problem('stormDeathRate must have 0 <= min <= max <= 1');
    }

    const { visual: rawVisual, preferredSeasons: _, ...rest } = input;
    const normalized: CropDefinition = { ...rest, seasons, ...(preferredSeasons.length > 0 && { preferredSeasons }), stages, requiredFarmingLevel, maxWitherDays };
    if (rawVisual) {
      const visual = normalizeTreeVisual(rawVisual, id, stages.length, problem);
      if (visual) normalized.visual = visual;
    }
    if (input.fruitSet !== undefined) validateFruitSet(input.fruitSet, normalized.visual?.fruit?.maxVisible, problem);
    return normalized;
  }
}

function validateFruitSet(fruitSet: FruitSetDefinition, maxVisible: number | undefined, problem: (message: string) => void): void {
  const { min, max, perFruit } = fruitSet;
  if (!isNonNegativeInteger(min) || !isNonNegativeInteger(max) || min < 1) problem('fruitSet min/max must be integers >= 1');
  else if (min > max) problem('fruitSet.min must be <= fruitSet.max');
  else if (maxVisible !== undefined && max > maxVisible) problem(`fruitSet.max must be <= visual.fruit.maxVisible (${maxVisible})`);
  if (!isNonNegativeInteger(perFruit) || perFruit < 1) problem('fruitSet.perFruit must be an integer >= 1');
  const shifts = (field: 'season' | 'weather', names: readonly string[]) => {
    const value: unknown = fruitSet[field];
    if (value === undefined) return;
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      problem(`fruitSet.${field} must map a ${field} to a shift`);
      return;
    }
    for (const [name, shift] of Object.entries(value)) {
      if (!names.includes(name)) problem(`unknown ${field} "${name}" in fruitSet.${field}`);
      else if (!Number.isInteger(shift) || Math.abs(shift) > MAX_FRUIT_SET_SHIFT) {
        problem(`fruitSet.${field}.${name} must be an integer between -${MAX_FRUIT_SET_SHIFT} and ${MAX_FRUIT_SET_SHIFT}`);
      }
    }
  };
  shifts('season', SEASONS);
  shifts('weather', WEATHERS);
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}
