import prototypesData from '../data/animal-prototypes.json';
import speciesData from '../data/animals.json';
import { ANIMAL_CATEGORIES, AnimalCategory, AnimalDataEntry, AnimalSpecies, RawAnimalSpecies } from '../model/livestock.types';

export type AnimalPrototypes = Readonly<Record<string, AnimalDataEntry>>;

const MINUTE = 60_000;

/** Model of each category, when a species names none. */
export const CATEGORY_MODELS: Readonly<Record<AnimalCategory, string>> = {
  poultry: 'poultry',
  cattle: 'cattle',
  swine: 'swine',
  wool: 'wool',
};

type Json = Record<string, unknown>;

const isPlainObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Objects merge key by key; arrays and scalars of `over` replace the base value, as for crops and seafood. */
function deepMerge(base: Json, over: Json): Json {
  const result: Json = { ...base };
  for (const [key, value] of Object.entries(over)) {
    if (value === undefined || key === '__proto__') continue;
    const current = result[key];
    result[key] = isPlainObject(value) ? deepMerge(isPlainObject(current) ? current : {}, value) : structuredClone(value);
  }
  return result;
}

function resolveLayer(name: string, prototypes: AnimalPrototypes, seen: readonly string[], problem: (message: string) => void): Json {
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
export function resolveAnimalPrototype(entry: AnimalDataEntry, prototypes: AnimalPrototypes, problem: (message: string) => void): Json {
  const { prototype, ...own } = entry;
  const base = prototype ? resolveLayer(prototype, prototypes, [], problem) : {};
  return deepMerge(base, own);
}

const positive = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0;
const atLeastZero = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const text = (value: unknown): value is string => typeof value === 'string' && value !== '';
const localText = (value: unknown): boolean => isPlainObject(value) && typeof value['en'] === 'string' && typeof value['vi'] === 'string';

/** What is wrong with a resolved entry; empty when it can be played. */
export function animalProblems(raw: Json): string[] {
  const problems: string[] = [];
  const need = (ok: boolean, field: string) => ok || problems.push(`bad ${field}`);
  need(text(raw['id']), 'id');
  need(localText(raw['name']), 'name');
  need(ANIMAL_CATEGORIES.includes(raw['category'] as AnimalCategory), 'category');
  need(text(raw['pen']), 'pen');
  need(text(raw['feedType']), 'feedType');
  for (const field of ['cost', 'sellPrice', 'growthMinutes', 'feedIntervalMinutes', 'health', 'hungerRate']) need(positive(raw[field]), field);
  for (const field of ['unlockLevel', 'feedPerHead', 'dirtRate', 'xp']) need(atLeastZero(raw[field]), field);
  need(typeof raw['diseaseResistance'] === 'number' && raw['diseaseResistance'] >= 0 && raw['diseaseResistance'] <= 1, 'diseaseResistance');
  const product = raw['product'];
  need(
    product === null ||
      product === undefined ||
      (isPlainObject(product) && text(product['itemId']) && localText(product['name']) && positive(product['amount']) && positive(product['minutes']) && atLeastZero(product['price']) && atLeastZero(product['xp'])),
    'product',
  );
  const stages = raw['stages'];
  need(
    Array.isArray(stages) &&
      stages.length > 0 &&
      stages.every((stage, index) => isPlainObject(stage) && text(stage['id']) && localText(stage['name']) && positive(stage['size']) && atLeastZero(stage['at']) && (index > 0 || stage['at'] === 0)),
    'stages',
  );
  const visual = raw['visual'];
  need(isPlainObject(visual) && text(visual['painter']) && text(visual['color']) && text(visual['accent']), 'visual');
  need(!isPlainObject(visual) || visual['drawnSize'] === undefined || positive(visual['drawnSize']), 'visual.drawnSize');
  return problems;
}

/**
 * Every species of the game, from `data/animals.json` layered over `data/animal-prototypes.json`. Adding a species is a
 * data entry: a bad one is reported in `problems` and left out, never thrown on.
 */
export class AnimalCatalog {
  private readonly _species = new Map<string, AnimalSpecies>();
  public readonly problems: string[] = [];

  constructor(entries: readonly AnimalDataEntry[] = speciesData as AnimalDataEntry[], prototypes: AnimalPrototypes = prototypesData as AnimalPrototypes) {
    for (const entry of entries) {
      const raw = resolveAnimalPrototype(entry, prototypes, (message) => this.problems.push(`${String(entry.id)}: ${message}`));
      const problems = animalProblems(raw);
      if (problems.length > 0 || this._species.has(raw['id'] as string)) {
        this.problems.push(`${String(entry.id)}: ${problems.length > 0 ? problems.join(', ') : 'duplicate id'}`);
        continue;
      }
      const species = raw as unknown as RawAnimalSpecies;
      this._species.set(species.id, {
        ...species,
        model: species.model ?? CATEGORY_MODELS[species.category],
        product: species.product ?? null,
        growthMs: species.growthMinutes * MINUTE,
        feedIntervalMs: species.feedIntervalMinutes * MINUTE,
        stages: [...species.stages].sort((a, b) => a.at - b.at),
      });
    }
  }

  public get(id: string | null | undefined): AnimalSpecies | undefined {
    return id ? this._species.get(id) : undefined;
  }

  /** In the order of the data. */
  public all(): AnimalSpecies[] {
    return [...this._species.values()];
  }

  public byCategory(category: AnimalCategory): AnimalSpecies[] {
    return this.all().filter((species) => species.category === category);
  }

  /** Species housed by a pen type. */
  public forPen(penTypeId: string): AnimalSpecies[] {
    return this.all().filter((species) => species.pen === penTypeId);
  }
}
