import { PlantingConfig } from '../config/planting.config';
import { CropDataEntry, CropDefinition, SEASONS, Season } from '../model/types';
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

    const stages = input.stages ?? [];
    if (stages.length < 2) problem('needs at least 2 stages');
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

    const { visual: rawVisual, ...rest } = input;
    const normalized: CropDefinition = { ...rest, seasons, stages, requiredFarmingLevel, maxWitherDays };
    if (rawVisual) {
      const visual = normalizeTreeVisual(rawVisual, id, stages.length, problem);
      if (visual) normalized.visual = visual;
    }
    return normalized;
  }
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}
