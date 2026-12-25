import { AnimalFactory } from '../animals/animal-factory';
import { clamp } from '../animals/animal';
import { LIVESTOCK_VERSION } from '../config/livestock.config';
import { alignToLivestockTick, createLivestockState, penLevelOf, penTypeOf } from '../logic/livestock-sim';
import { AnimalState, LivestockConfig, LivestockState, PenState } from '../model/livestock.types';

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const num = (value: unknown, fallback: number): number => (typeof value === 'number' && Number.isFinite(value) ? value : fallback);
const whole = (value: unknown, fallback: number): number => (Number.isInteger(value) ? (value as number) : fallback);

/** Barn items the game knows: its supplies and the products of its species. */
function knownItems(config: LivestockConfig, factory: AnimalFactory): Set<string> {
  const items = new Set(config.supplies.map((supply) => supply.id));
  for (const species of factory.catalog.all()) if (species.product) items.add(species.product.itemId);
  return items;
}

function repairItems(raw: unknown, known: ReadonlySet<string>): Record<string, number> {
  const items: Record<string, number> = {};
  if (!isObject(raw)) return items;
  for (const [itemId, n] of Object.entries(raw)) if (known.has(itemId) && Number.isInteger(n) && (n as number) > 0) items[itemId] = n as number;
  return items;
}

function repairAnimal(raw: unknown, factory: AnimalFactory, penTypeId: string, now: number): AnimalState | null {
  if (!isObject(raw)) return null;
  const species = factory.catalog.get(typeof raw['speciesId'] === 'string' ? raw['speciesId'] : null);
  if (!species || species.pen !== penTypeId || !Number.isInteger(raw['id'])) return null;
  const traits: Record<string, number> = {};
  if (isObject(raw['traits'])) for (const [key, value] of Object.entries(raw['traits'])) if (typeof value === 'number' && Number.isFinite(value)) traits[key] = value;
  const health = clamp(num(raw['health'], species.health));
  if (health <= 0) return null;
  return {
    id: raw['id'] as number,
    speciesId: species.id,
    growth: clamp(num(raw['growth'], 0), 0, 1),
    health,
    hunger: clamp(num(raw['hunger'], 0)),
    happiness: clamp(num(raw['happiness'], 80)),
    sick: raw['sick'] === true,
    boughtAt: num(raw['boughtAt'], now),
    fedAt: num(raw['fedAt'], now),
    product: clamp(num(raw['product'], 0), 0, 1),
    traits,
  };
}

/**
 * Makes a save safe to play instead of trusting it; never throws. Pens of unknown types, off the map (`cols × rows`) or
 * over another pen are dropped, animals of unknown species or of the wrong pen are dropped, numbers are clamped, the
 * barn keeps only items the game knows, and a pen holds no more animals than its level allows. Anything that is not a
 * save at all is a new game.
 */
export function repairLivestockState(
  data: unknown,
  config: LivestockConfig,
  factory: AnimalFactory,
  now: number,
  seed: number,
  map?: { cols: number; rows: number },
): LivestockState {
  if (!isObject(data) || data['version'] !== LIVESTOCK_VERSION) return createLivestockState(config, now, seed);
  const known = knownItems(config, factory);
  const pens: PenState[] = [];
  const penIds = new Set<number>();
  const animalIds = new Set<number>();
  for (const raw of Array.isArray(data['pens']) ? data['pens'] : []) {
    if (!isObject(raw)) continue;
    const type = penTypeOf(config, typeof raw['typeId'] === 'string' ? raw['typeId'] : null);
    const id = raw['id'];
    const x = raw['x'];
    const y = raw['y'];
    if (!type || !Number.isInteger(id) || penIds.has(id as number) || !Number.isInteger(x) || !Number.isInteger(y)) continue;
    const px = x as number;
    const py = y as number;
    if (px < 0 || py < 0 || (map && (px + type.cols > map.cols || py + type.rows > map.rows))) continue;
    const overlaps = pens.some((pen) => {
      const other = penTypeOf(config, pen.typeId)!;
      return px < pen.x + other.cols && pen.x < px + type.cols && py < pen.y + other.rows && pen.y < py + type.rows;
    });
    if (overlaps) continue;
    const level = Math.min(Math.max(0, whole(raw['level'], 0)), type.levels.length - 1);
    const capacity = penLevelOf(config, { typeId: type.id, level }).capacity;
    const animals: AnimalState[] = [];
    for (const rawAnimal of Array.isArray(raw['animals']) ? raw['animals'] : []) {
      const animal = repairAnimal(rawAnimal, factory, type.id, now);
      if (!animal || animalIds.has(animal.id) || animals.length >= capacity) continue;
      animalIds.add(animal.id);
      animals.push(animal);
    }
    const storage = repairItems(raw['storage'], known);
    const limit = penLevelOf(config, { typeId: type.id, level }).storage;
    let used = 0;
    for (const itemId of Object.keys(storage)) {
      storage[itemId] = Math.min(storage[itemId], Math.max(0, limit - used));
      used += storage[itemId];
      if (storage[itemId] === 0) delete storage[itemId];
    }
    penIds.add(id as number);
    pens.push({ id: id as number, typeId: type.id, x: px, y: py, level, cleanliness: clamp(num(raw['cleanliness'], 100)), sheltered: raw['sheltered'] === true, animals, storage });
  }
  const maxPen = Math.max(0, ...penIds);
  const maxAnimal = Math.max(0, ...animalIds);
  const updatedAt = num(data['updatedAt'], now);
  return {
    version: LIVESTOCK_VERSION,
    seed: whole(data['seed'], seed | 0),
    // A save from the future (a clock set back) restarts its clock now rather than freezing until then.
    updatedAt: alignToLivestockTick(Math.min(updatedAt, now)),
    pens,
    inventory: repairItems(data['inventory'], known),
    nextPenId: Math.max(whole(data['nextPenId'], 1), maxPen + 1),
    nextAnimalId: Math.max(whole(data['nextAnimalId'], 1), maxAnimal + 1),
  };
}
