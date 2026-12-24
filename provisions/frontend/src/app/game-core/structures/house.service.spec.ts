import { GAME_MAP_CONFIG, resolveMapLayout } from '@farming/index';
import { HOUSE_CONFIG, HouseConfig } from './house.config';
import { HouseLogger, HouseService } from './house.service';

const layout = resolveMapLayout(GAME_MAP_CONFIG);

function silent(): HouseLogger & { errors: string[]; warnings: string[] } {
  const log = { errors: [] as string[], warnings: [] as string[], error: (m: string) => log.errors.push(m), warn: (m: string) => log.warnings.push(m) };
  return log;
}

function make(config: Partial<HouseConfig> = {}, movable = false) {
  const logger = silent();
  const service = new HouseService({ config: { ...HOUSE_CONFIG, ...config }, layout, movable, logger });
  return { service, logger };
}

describe('HouseService', () => {
  it('takes a footprint of 5 x 3 tiles at the configured origin', () => {
    const { service } = make();
    const house = service.house!;
    expect(house.footprint).toEqual({ cols: 5, rows: 3 });
    expect(house.origin).toEqual(HOUSE_CONFIG.origin);
    const footprint = service.tiles.filter((t) => t.state !== 'forecourt');
    expect(footprint.length).toBe(15);
    expect(footprint.every((t) => t.occupiedBy === house.id)).toBeTrue();
  });

  it('stays off the 64 tiles of the opening block and every other block of the field', () => {
    const { service, logger } = make();
    const { playable } = layout;
    const onField = service.tiles.filter((t) => t.x >= playable.x && t.y >= playable.y && t.x < playable.x + playable.cols && t.y < playable.y + playable.rows);
    expect(onField).toEqual([]);
    expect(logger.errors).toEqual([]);
  });

  it('blocks the whole footprint except the steps in front of the door', () => {
    const { service } = make();
    const door = service.doorTile!;
    expect(door).toEqual({ x: HOUSE_CONFIG.origin.x + HOUSE_CONFIG.doorTile.x, y: HOUSE_CONFIG.origin.y + HOUSE_CONFIG.doorTile.y });
    expect(service.isBlocked(door.x, door.y)).toBeFalse();
    expect(service.tileAt(door.x, door.y)?.state).toBe('step');
    const blocked = service.tiles.filter((t) => service.isBlocked(t.x, t.y));
    expect(blocked.length).toBe(14);
  });

  it('marks the forecourt in front of the house, which is not blocked', () => {
    const { service } = make();
    const { origin, footprint } = service.house!;
    const front = origin.y + footprint.rows;
    expect(service.isForecourt(origin.x, front)).toBeTrue();
    expect(service.isForecourt(origin.x + 2, front + 1)).toBeTrue();
    expect(service.isForecourt(origin.x, front + 2)).toBeFalse();
    expect(service.isBlocked(origin.x, front)).toBeFalse();
  });

  it('reports a clear error and uses the safe position when the origin lies on the field', () => {
    const { service, logger } = make({ origin: { x: layout.playable.x + 2, y: layout.playable.y + 2 } });
    expect(service.house!.origin).toEqual(HOUSE_CONFIG.safeOrigin);
    expect(logger.errors.length).toBe(1);
    expect(logger.errors[0]).toContain('OVERLAPS_PLAYABLE_LAND');
  });

  it('reports an origin outside the map and falls back', () => {
    const { service, logger } = make({ origin: { x: layout.worldCols - 2, y: 0 } });
    expect(logger.errors[0]).toContain('OUT_OF_MAP');
    expect(service.validate(service.house!.origin).ok).toBeTrue();
  });

  it('searches the nearest free spot when the safe position is not valid either', () => {
    const bad = { x: layout.playable.x, y: layout.playable.y };
    const { service } = make({ origin: bad, safeOrigin: bad });
    expect(service.house).not.toBeNull();
    expect(service.validate(service.house!.origin).ok).toBeTrue();
  });

  it('follows a config change of the size or the position with no other edit', () => {
    const { service } = make({ footprint: { cols: 6, rows: 4 }, origin: { x: 10, y: 10 }, doorTile: { x: 3, y: 3 } });
    expect(service.tiles.filter((t) => t.state !== 'forecourt').length).toBe(24);
    expect(service.house!.origin).toEqual({ x: 10, y: 10 });
    expect(service.doorTile).toEqual({ x: 13, y: 13 });
  });

  it('puts a door that is outside the footprint in the middle of the front row, with a warning', () => {
    const { service, logger } = make({ doorTile: { x: 9, y: 9 } });
    expect(service.house!.doorOffset).toEqual({ x: 2, y: 2 });
    expect(logger.warnings.length).toBe(1);
  });

  describe('door', () => {
    it('emits houseDoorInteracted when the actor is next to the door', () => {
      const { service } = make();
      const seen: unknown[] = [];
      service.on('houseDoorInteracted', (e) => seen.push(e));
      const door = service.doorTile!;
      expect(service.interactDoor({ x: door.x, y: door.y + 1 })).toBeTrue();
      expect(seen).toEqual([{ id: service.house!.id, doorTile: door }]);
    });

    it('does nothing when the actor is too far', () => {
      const { service } = make();
      const seen: unknown[] = [];
      service.on('houseDoorInteracted', (e) => seen.push(e));
      const door = service.doorTile!;
      expect(service.interactDoor({ x: door.x + 3, y: door.y + 3 })).toBeFalse();
      expect(seen).toEqual([]);
    });
  });

  it('emits houseSpawned when announced', () => {
    const { service } = make();
    const seen: unknown[] = [];
    service.on('houseSpawned', (e) => seen.push(e));
    service.announce();
    expect(seen.length).toBe(1);
  });

  describe('moving (demo farm only)', () => {
    it('is refused on the player land', () => {
      const { service } = make({}, false);
      const before = { ...service.house!.origin };
      expect(service.moveTo({ x: 5, y: 5 })).toEqual({ ok: false, reason: 'LOCKED' });
      expect(service.house!.origin).toEqual(before);
    });

    it('moves the house, its tiles and its door, and emits houseMoved', () => {
      const { service } = make({}, true);
      const seen: { from: unknown; to: unknown }[] = [];
      service.on('houseMoved', (e) => seen.push(e));
      const from = { ...service.house!.origin };
      expect(service.moveTo({ x: 4, y: 4 }).ok).toBeTrue();
      expect(service.isBlocked(from.x, from.y)).toBeFalse();
      expect(service.isBlocked(4, 4)).toBeTrue();
      expect(service.doorTile).toEqual({ x: 6, y: 6 });
      expect(seen).toEqual([{ id: service.house!.id, from, to: { x: 4, y: 4 } } as never]);
    });

    it('refuses a spot on the field and changes nothing', () => {
      const { service } = make({}, true);
      const before = { ...service.house!.origin };
      const result = service.moveTo({ x: layout.playable.x - 2, y: layout.playable.y + 1 });
      expect(result).toEqual({ ok: false, reason: 'OVERLAPS_PLAYABLE_LAND' });
      expect(service.house!.origin).toEqual(before);
    });

    it('refuses a spot outside the map', () => {
      const { service } = make({}, true);
      expect(service.validate({ x: -1, y: 0 })).toEqual({ ok: false, reason: 'OUT_OF_MAP' });
      expect(service.validate({ x: 0, y: layout.worldRows - 2 })).toEqual({ ok: false, reason: 'OUT_OF_MAP' });
    });

    it('rejects a position that is not a whole tile', () => {
      const { service } = make({}, true);
      expect(service.validate({ x: 1.5, y: 2 })).toEqual({ ok: false, reason: 'NOT_A_POINT' });
    });
  });

  describe('save', () => {
    it('keeps the origin and the skin', () => {
      const { service } = make();
      expect(service.toSave()).toEqual({ origin: HOUSE_CONFIG.origin, skinId: HOUSE_CONFIG.skinId });
    });

    it('restores a valid position in the demo farm', () => {
      const { service } = make({}, true);
      service.restore({ origin: { x: 3, y: 5 }, skinId: 'domus_pompeian' });
      expect(service.house!.origin).toEqual({ x: 3, y: 5 });
      expect(service.house!.skinId).toBe('domus_pompeian');
    });

    it('ignores a saved position that is not valid, with a warning', () => {
      const { service, logger } = make({}, true);
      service.restore({ origin: { x: layout.playable.x, y: layout.playable.y } });
      service.restore({ origin: 'here' });
      service.restore('nonsense');
      expect(service.house!.origin).toEqual(HOUSE_CONFIG.origin);
      expect(logger.warnings.length).toBe(2);
    });

    it('lets the config decide on the player land', () => {
      const { service } = make({}, false);
      service.restore({ origin: { x: 3, y: 5 } });
      expect(service.house!.origin).toEqual(HOUSE_CONFIG.origin);
    });
  });
});
