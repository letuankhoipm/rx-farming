import { CropDataEntry, RawCropDefinition } from '../model/types';
import prototypesData from '../data/crop-prototypes.json';

export type CropPrototypes = Readonly<Record<string, CropDataEntry>>;

/** Named crop templates from `data/crop-prototypes.json`; a crop picks one with `"prototype": "<name>"`. */
export const DEFAULT_CROP_PROTOTYPES: CropPrototypes = prototypesData;

type Json = Record<string, unknown>;

const isPlainObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Objects merge key by key; arrays and scalars from `over` replace the base value wholesale. */
function deepMerge(base: Json, over: Json): Json {
  const result: Json = { ...base };
  for (const [key, value] of Object.entries(over)) {
    if (value === undefined || key === '__proto__') continue;
    const current = result[key];
    result[key] = isPlainObject(value) ? deepMerge(isPlainObject(current) ? current : {}, value) : structuredClone(value);
  }
  return result;
}

/** The prototype's own fields merged over its parent's (`prototype` chains are allowed, cycles are reported). */
function resolveLayer(name: string, prototypes: CropPrototypes, seen: readonly string[], problem: (m: string) => void): Json {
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

/**
 * Turns a crop entry into a full definition by layering it over its prototype chain. A tree stage without a
 * `spriteKey` gets `<visual.keyPrefix>_<stageName>`, so a new tree needs no per-stage keys.
 */
export function resolveCropPrototype(
  entry: CropDataEntry,
  prototypes: CropPrototypes,
  problem: (message: string) => void,
): RawCropDefinition {
  const { prototype, ...own } = entry;
  const base = prototype ? resolveLayer(prototype, prototypes, [], problem) : {};
  const merged = deepMerge(base, own as Json) as unknown as RawCropDefinition;

  if (merged.visual && Array.isArray(merged.stages)) {
    const prefix = merged.visual.keyPrefix || `tree_${merged.id}`;
    merged.stages = merged.stages.map((stage, index) => ({ ...stage, spriteKey: stage.spriteKey ?? `${prefix}_${stage.name ?? index}` }));
  }
  return merged;
}
