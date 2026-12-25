import prototypesData from '../data/seafood-prototypes.json';
import speciesData from '../data/seafood.json';
import { RawSeafoodSpecies, SeafoodCategory, SeafoodDataEntry, SeafoodSpecies } from '../model/sea-farm.types';

export type SeafoodPrototypes = Readonly<Record<string, SeafoodDataEntry>>;

const MINUTE = 60_000;

const CATEGORIES: readonly SeafoodCategory[] = ['fish', 'crustacean', 'cephalopod', 'shellfish'];

/** Model of each category, when a species names none. */
export const CATEGORY_MODELS: Readonly<Record<SeafoodCategory, string>> = {
  fish: 'fish',
  crustacean: 'crustacean',
  cephalopod: 'cephalopod',
  shellfish: 'shellfish',
};

type Json = Record<string, unknown>;

const isPlainObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Objects merge key by key; arrays and scalars of `over` replace the base value, as for crops. */
function deepMerge(base: Json, over: Json): Json {
  const result: Json = { ...base };
  for (const [key, value] of Object.entries(over)) {
    if (value === undefined || key === '__proto__') continue;
    const current = result[key];
    result[key] = isPlainObject(value) ? deepMerge(isPlainObject(current) ? current : {}, value) : structuredClone(value);
  }
  return result;
}

function resolveLayer(name: string, prototypes: SeafoodPrototypes, seen: readonly string[], problem: (message: string) => void): Json {
  if (seen.includes(name)) {
    problem(`prototype cycle: ${[...seen, name].join(' -> ')}`);
    return {};
  }
  if (!Object.prototype.hasOwnProperty.call(prototypes, name)) {
    problem(`unknown prototype "${name}"`);
    return {};
  }
  const { prototype: parent, ...own } = prototypes[name];
  const base = parent ? resolveLayer(parent, prototypes, [...seen, name], problem) : {};
  return deepMerge(base, own);
}

/** The entry layered over its prototype chain (`"prototype": "<name>"`): it lists only what differs. */
export function resolveSeafoodPrototype(entry: SeafoodDataEntry, prototypes: SeafoodPrototypes, problem: (message: string) => void): Json {
  const { prototype, ...own } = entry;
  const base = prototype ? resolveLayer(prototype, prototypes, [], problem) : {};
  return deepMerge(base, own);
}

const positive = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0;
const atLeastZero = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const band = (value: unknown): value is [number, number] =>
  Array.isArray(value) && value.length === 2 && value.every((n) => typeof n === 'number' && Number.isFinite(n)) && value[0] <= value[1];
const localText = (value: unknown): boolean => isPlainObject(value) && typeof value['en'] === 'string' && typeof value['vi'] === 'string';

/** What is wrong with a resolved entry; empty when it can be played. */
export function seafoodProblems(raw: Json): string[] {
  const problems: string[] = [];
  const need = (ok: boolean, field: string) => ok || problems.push(`bad ${field}`);
  need(typeof raw['id'] === 'string' && raw['id'] !== '', 'id');
  need(localText(raw['name']), 'name');
  need(CATEGORIES.includes(raw['category'] as SeafoodCategory), 'category');
  for (const field of ['seedCost', 'packSize', 'sellPrice', 'growthMinutes', 'maxDensity', 'health', 'hungerRate', 'yield']) need(positive(raw[field]), field);
  for (const field of ['unlockLevel', 'feedPerHead', 'xp']) need(atLeastZero(raw[field]), field);
  need(typeof raw['diseaseResistance'] === 'number' && raw['diseaseResistance'] >= 0 && raw['diseaseResistance'] <= 1, 'diseaseResistance');
  need(band(raw['idealSalinity']), 'idealSalinity');
  need(band(raw['idealTemperature']), 'idealTemperature');
  const feeds = raw['feedType'] !== null && raw['feedType'] !== undefined;
  need(feeds ? typeof raw['feedType'] === 'string' && positive(raw['feedIntervalMinutes']) : raw['feedIntervalMinutes'] === null || raw['feedIntervalMinutes'] === undefined, 'feedType');
  const stages = raw['stages'];
  need(
    Array.isArray(stages) &&
      stages.length > 0 &&
      stages.every((stage, index) => isPlainObject(stage) && typeof stage['id'] === 'string' && localText(stage['name']) && positive(stage['size']) && atLeastZero(stage['at']) && (index > 0 || stage['at'] === 0)),
    'stages',
  );
  const visual = raw['visual'];
  need(isPlainObject(visual) && typeof visual['painter'] === 'string' && typeof visual['motion'] === 'string' && typeof visual['color'] === 'string' && typeof visual['accent'] === 'string', 'visual');
  need(!isPlainObject(visual) || visual['drawnSize'] === undefined || positive(visual['drawnSize']), 'visual.drawnSize');
  const molt = raw['molt'];
  if (raw['category'] === 'crustacean') need(isPlainObject(molt) && Number.isInteger(molt['count']) && positive(molt['softShellMinutes']) && positive(molt['softRisk']), 'molt');
  return problems;
}

/**
 * Every species of the game, from `data/seafood.json` layered over `data/seafood-prototypes.json`. Adding a species is a
 * data entry: a bad one is reported in `problems` and left out, never thrown on.
 */
export class SeafoodCatalog {
  private readonly _species = new Map<string, SeafoodSpecies>();
  public readonly problems: string[] = [];

  constructor(entries: readonly SeafoodDataEntry[] = speciesData as SeafoodDataEntry[], prototypes: SeafoodPrototypes = prototypesData as SeafoodPrototypes) {
    for (const entry of entries) {
      const raw = resolveSeafoodPrototype(entry, prototypes, (message) => this.problems.push(`${String(entry.id)}: ${message}`));
      const problems = seafoodProblems(raw);
      if (problems.length > 0 || this._species.has(raw['id'] as string)) {
        this.problems.push(`${String(entry.id)}: ${problems.length > 0 ? problems.join(', ') : 'duplicate id'}`);
        continue;
      }
      const species = raw as unknown as RawSeafoodSpecies;
      this._species.set(species.id, {
        ...species,
        model: species.model ?? CATEGORY_MODELS[species.category],
        growthMs: species.growthMinutes * MINUTE,
        feedType: species.feedType ?? null,
        feedIntervalMs: species.feedIntervalMinutes ? species.feedIntervalMinutes * MINUTE : null,
        stages: [...species.stages].sort((a, b) => a.at - b.at),
      });
    }
  }

  public get(id: string | null | undefined): SeafoodSpecies | undefined {
    return id ? this._species.get(id) : undefined;
  }

  /** In the order of the data. */
  public all(): SeafoodSpecies[] {
    return [...this._species.values()];
  }

  public byCategory(category: SeafoodCategory): SeafoodSpecies[] {
    return this.all().filter((species) => species.category === category);
  }
}
