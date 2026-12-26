import { MapLayout } from '@farming/index';
import { HOUSE_CONFIG, HouseConfig } from './house.config';
import { HouseEntity } from '@render/structures/house.types';
import { createHouseEntity, doorTileOf, footprintTiles, forecourtTilesOf } from './house.model';
import { Footprint, HouseSave, StructureEventName, StructureEvents, StructureTile, TilePoint } from '@render/structures/structure.types';

export type PlacementFailure = 'OUT_OF_MAP' | 'OVERLAPS_PLAYABLE_LAND' | 'LOCKED' | 'NOT_A_POINT';
export type PlacementResult = { ok: true } | { ok: false; reason: PlacementFailure };

export interface HouseLogger {
  warn(message: string): void;
  error(message: string): void;
}

export interface HouseServiceDeps {
  config?: HouseConfig;
  /** The land: the world the house must fit in and the playable area it must stay off. */
  layout: MapLayout;
  /** Only the demo farm moves the house. */
  movable?: boolean;
  logger?: HouseLogger;
}

type Handler<K extends StructureEventName> = (payload: StructureEvents[K]) => void;

const key = (x: number, y: number): string => `${x},${y}`;

/**
 * Owns the house: checks where it may stand, marks the tiles it takes, and tells the renderer and the collision
 * system what is blocked. Pure TypeScript (no Pixi, no Angular), so any other building can follow the same shape.
 */
export class HouseService {
  public readonly config: HouseConfig;
  public readonly movable: boolean;
  /** `null` only when no free spot exists on the map at all. */
  public house: HouseEntity | null = null;

  private readonly _layout: MapLayout;
  private readonly _logger: HouseLogger;
  private readonly _footprint: Footprint;
  private readonly _doorOffset: TilePoint;
  private readonly _handlers: { [K in StructureEventName]: Set<Handler<K>> } = { houseSpawned: new Set(), houseMoved: new Set(), houseDoorInteracted: new Set() };
  private _tiles = new Map<string, StructureTile>();

  constructor(deps: HouseServiceDeps) {
    this.config = deps.config ?? HOUSE_CONFIG;
    this._layout = deps.layout;
    this.movable = deps.movable ?? false;
    this._logger = deps.logger ?? console;
    this._footprint = sanitizeFootprint(this.config.footprint);
    this._doorOffset = this._sanitizeDoor();
    const origin = this._resolveOrigin(this.config.origin);
    if (origin) this._place(origin, this.config.skinId);
    else this._logger.error('[house] no free spot for the house on this map: it is not placed.');
  }

  /** Every tile the house or its forecourt covers. */
  public get tiles(): readonly StructureTile[] {
    return [...this._tiles.values()];
  }

  public get doorTile(): TilePoint | null {
    return this.house ? doorTileOf(this.house) : null;
  }

  public on<K extends StructureEventName>(name: K, handler: Handler<K>): () => void {
    this._handlers[name].add(handler);
    return () => this._handlers[name].delete(handler);
  }

  /** Tells the listeners the house is there; call it once they are attached. */
  public announce(): void {
    if (this.house) this._emit('houseSpawned', { id: this.house.id, origin: { ...this.house.origin } });
  }

  /** May the footprint (and its forecourt) stand with its top-left tile on `origin`? */
  public validate(origin: TilePoint): PlacementResult {
    if (!Number.isInteger(origin?.x) || !Number.isInteger(origin?.y)) return { ok: false, reason: 'NOT_A_POINT' };
    const { worldCols, worldRows, playable } = this._layout;
    const forecourt = this.config.forecourtTiles;
    const probe = this.house ?? this._probe();
    const cells = [...footprintTiles(probe, origin), ...forecourtTilesOf(probe, forecourt, origin)];
    for (const { x, y } of cells) {
      if (x < 0 || y < 0 || x >= worldCols || y >= worldRows) return { ok: false, reason: 'OUT_OF_MAP' };
    }
    for (const { x, y } of cells) {
      if (x >= playable.x && y >= playable.y && x < playable.x + playable.cols && y < playable.y + playable.rows) {
        return { ok: false, reason: 'OVERLAPS_PLAYABLE_LAND' };
      }
    }
    return { ok: true };
  }

  /** Blocks movement: the footprint, except the steps in front of the door. */
  public isBlocked(x: number, y: number): boolean {
    return this._tiles.get(key(x, y))?.state === 'occupied';
  }

  /** The forecourt in front of the house: nothing can be farmed there. */
  public isForecourt(x: number, y: number): boolean {
    return this._tiles.get(key(x, y))?.state === 'forecourt';
  }

  public tileAt(x: number, y: number): Readonly<StructureTile> | undefined {
    return this._tiles.get(key(x, y));
  }

  /** The ground of the lot (footprint and forecourt) is cleared of the veil of locked land. */
  public isLotTile(x: number, y: number): boolean {
    return this._tiles.has(key(x, y));
  }

  /** Is `actor` close enough to the door to use it? */
  public isNearDoor(actor: TilePoint): boolean {
    const door = this.doorTile;
    return !!door && Math.max(Math.abs(actor.x - door.x), Math.abs(actor.y - door.y)) <= this.config.interactRange;
  }

  /** The Interact key: emits `houseDoorInteracted` when `actor` is near the door. Returns whether it did. */
  public interactDoor(actor: TilePoint): boolean {
    const door = this.doorTile;
    if (!this.house || !door || !this.isNearDoor(actor)) return false;
    this._emit('houseDoorInteracted', { id: this.house.id, doorTile: door });
    return true;
  }

  /** Demo farm only: moves the house; a wrong spot changes nothing. */
  public moveTo(origin: TilePoint): PlacementResult {
    if (!this.house) return { ok: false, reason: 'OUT_OF_MAP' };
    if (!this.movable) return { ok: false, reason: 'LOCKED' };
    const check = this.validate(origin);
    if (!check.ok) return check;
    const from = { ...this.house.origin };
    if (from.x === origin.x && from.y === origin.y) return { ok: true };
    this._place(origin, this.house.skinId);
    this._emit('houseMoved', { id: this.house.id, from, to: { ...origin } });
    return { ok: true };
  }

  public toSave(): HouseSave | null {
    return this.house ? { origin: { ...this.house.origin }, skinId: this.house.skinId } : null;
  }

  /**
   * Puts a saved position back. Never throws: a bad or no longer valid position is reported and the house stays where
   * the config put it. Only the demo farm keeps its own position; the player's house always follows the config.
   */
  public restore(data: unknown): void {
    if (!this.movable || data === null || data === undefined || typeof data !== 'object') return;
    const saved = data as Partial<HouseSave>;
    const origin = saved.origin;
    if (!origin || !Number.isInteger(origin.x) || !Number.isInteger(origin.y)) {
      this._logger.warn('[house] saved position ignored: it is not a tile.');
      return;
    }
    const check = this.validate(origin);
    if (!check.ok) {
      this._logger.warn(`[house] saved position (${origin.x}, ${origin.y}) ignored: ${check.reason}.`);
      return;
    }
    this._place(origin, typeof saved.skinId === 'string' && saved.skinId ? saved.skinId : this.config.skinId);
  }

  /** The configured spot if it is valid, else the safe one, else the free spot nearest to the configured one. */
  private _resolveOrigin(wanted: TilePoint): TilePoint | null {
    const first = this.validate(wanted);
    if (first.ok) return { ...wanted };
    this._logger.error(`[house] origin (${wanted?.x}, ${wanted?.y}) is not valid (${first.reason}); using a safe position.`);
    if (this.validate(this.config.safeOrigin).ok) return { ...this.config.safeOrigin };
    const { worldCols, worldRows } = this._layout;
    let best: TilePoint | null = null;
    let bestDistance = Infinity;
    for (let y = 0; y < worldRows; y++) {
      for (let x = 0; x < worldCols; x++) {
        if (!this.validate({ x, y }).ok) continue;
        const distance = Math.abs(x - this.config.safeOrigin.x) + Math.abs(y - this.config.safeOrigin.y);
        if (distance < bestDistance) {
          best = { x, y };
          bestDistance = distance;
        }
      }
    }
    return best;
  }

  private _place(origin: TilePoint, skinId: string): void {
    this.house = createHouseEntity(this.config, this._footprint, origin, this._doorOffset, skinId);
    this._tiles = new Map();
    for (const tile of [...forecourtTilesOf(this.house, this.config.forecourtTiles), ...footprintTiles(this.house)]) this._tiles.set(key(tile.x, tile.y), tile);
  }

  /** A house at (0, 0), only to measure the cells a position would take. */
  private _probe(): HouseEntity {
    return createHouseEntity(this.config, this._footprint, { x: 0, y: 0 }, this._doorOffset, this.config.skinId);
  }

  private _sanitizeDoor(): TilePoint {
    const { cols, rows } = this._footprint;
    const door = this.config.doorTile;
    if (Number.isInteger(door?.x) && Number.isInteger(door?.y) && door.x >= 0 && door.y >= 0 && door.x < cols && door.y < rows) return { ...door };
    this._logger.warn('[house] doorTile is outside the footprint; the door goes to the middle of the front row.');
    return { x: Math.floor(cols / 2), y: rows - 1 };
  }

  private _emit<K extends StructureEventName>(name: K, payload: StructureEvents[K]): void {
    this._handlers[name].forEach((handler) => handler(payload));
  }
}

function sanitizeFootprint(footprint: Footprint): Footprint {
  const whole = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? Math.max(1, Math.floor(value)) : 1);
  return { cols: whole(footprint?.cols), rows: whole(footprint?.rows) };
}
