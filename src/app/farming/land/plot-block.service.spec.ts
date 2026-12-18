import { GAME_MAP_CONFIG } from '../config/game-map.config';
import { PlantingEvent, SimpleEventBus } from '../events/planting-events';
import { PlotGrid } from '../model/plot-grid';
import { GameMapConfig } from './land.types';
import { PlotBlockService } from './plot-block.service';

describe('PlotBlockService', () => {
  let bus: SimpleEventBus;
  let events: PlantingEvent[];

  const create = (changes: Partial<GameMapConfig> = {}) => new PlotBlockService({ config: { ...GAME_MAP_CONFIG, ...changes }, bus });

  beforeEach(() => {
    bus = new SimpleEventBus();
    events = [];
    bus.on('PlotBlockUnlocked', (e) => events.push(e));
    bus.on('PlotBlockLocked', (e) => events.push(e));
  });

  it('puts a 24 x 16 playable area in the middle of a 64 x 48 world', () => {
    const { layout } = create();

    expect(layout.worldCols).toBe(64);
    expect(layout.worldRows).toBe(48);
    expect(layout.playable).toEqual({ x: 20, y: 16, cols: 24, rows: 16 });
  });

  it('splits the playable area into 3 x 2 blocks of 8 x 8', () => {
    const blocks = create().blocks;

    expect(blocks.length).toBe(6);
    expect(blocks.map((b) => b.id)).toEqual(['block-0-0', 'block-1-0', 'block-2-0', 'block-0-1', 'block-1-1', 'block-2-1']);
    expect(blocks.every((b) => b.width === 8 && b.height === 8)).toBeTrue();
    expect(blocks[4]).toEqual(jasmine.objectContaining({ col: 1, row: 1, x: 28, y: 24 }));
  });

  it('opens exactly one 8 x 8 block (64 tiles) for a new player, and no other', () => {
    const service = create();

    expect(service.blocks.filter((b) => b.status === 'unlocked').map((b) => b.id)).toEqual(['block-0-0']);
    expect(service.usableTileCount).toBe(64);
  });

  it('counts 64 available tiles, 320 waiting to be unlocked and the rest of the world locked', () => {
    const service = create();
    const counts = { available: 0, 'locked-purchasable': 0, locked: 0 };
    for (let y = 0; y < 48; y++) for (let x = 0; x < 64; x++) counts[service.tileAccess(x, y)]++;

    expect(counts).toEqual({ available: 64, 'locked-purchasable': 320, locked: 64 * 48 - 384 });
  });

  it('tells the three kinds of tile apart at the edges of the area and of a block', () => {
    const service = create();

    expect(service.tileAccess(20, 16)).toBe('available');
    expect(service.tileAccess(27, 23)).toBe('available');
    expect(service.tileAccess(28, 16)).toBe('locked-purchasable');
    expect(service.tileAccess(20, 24)).toBe('locked-purchasable');
    expect(service.tileAccess(19, 16)).toBe('locked');
    expect(service.tileAccess(44, 16)).toBe('locked');
    expect(service.tileAccess(20, 32)).toBe('locked');
    expect(service.isUsable(19, 16)).toBeFalse();
    expect(service.isUsable(20, 16)).toBeTrue();
  });

  it('finds no block outside the area or for a tile that is not a whole number', () => {
    const service = create();

    expect(service.blockAt(0, 0)).toBeNull();
    expect(service.blockAt(20.5, 16)).toBeNull();
    expect(service.blockAt(43, 31)?.id).toBe('block-2-1');
  });

  it('opens the camera on the middle of the playable area', () => {
    expect(create().playableCenter).toEqual({ x: 32, y: 24 });
  });

  it('unlockPlotBlock opens the block and emits PlotBlockUnlocked', () => {
    const service = create();

    const result = service.unlockPlotBlock('block-1-0');

    expect(result.ok).toBeTrue();
    expect(service.tileAccess(28, 16)).toBe('available');
    expect(service.usableTileCount).toBe(128);
    expect(events).toEqual([{ type: 'PlotBlockUnlocked', blockId: 'block-1-0', col: 1, row: 0 }]);
  });

  it('unlockPlotBlock refuses an unknown block and one already open, and changes nothing', () => {
    const service = create();

    expect(service.unlockPlotBlock('block-9-9')).toEqual({ ok: false, reason: 'UNKNOWN_BLOCK' });
    expect(service.unlockPlotBlock('block-0-0')).toEqual({ ok: false, reason: 'BLOCK_ALREADY_UNLOCKED' });
    expect(service.usableTileCount).toBe(64);
    expect(events).toEqual([]);
  });

  it('lockPlotBlock closes an empty block and emits PlotBlockLocked', () => {
    const service = create();
    const grid = new PlotGrid(64, 48);

    expect(service.lockPlotBlock('block-0-0', (x, y) => grid.get(x, y))).toEqual({ ok: true, value: undefined });
    expect(service.isUsable(20, 16)).toBeFalse();
    expect(events).toEqual([{ type: 'PlotBlockLocked', blockId: 'block-0-0', col: 0, row: 0 }]);
  });

  it('lockPlotBlock refuses a block with tilled soil, one already locked and an unknown one', () => {
    const service = create();
    const grid = new PlotGrid(64, 48);
    grid.get(27, 23)!.state = 'tilled';
    const plotAt = (x: number, y: number) => grid.get(x, y);

    expect(service.lockPlotBlock('block-0-0', plotAt)).toEqual({ ok: false, reason: 'BLOCK_NOT_EMPTY' });
    expect(service.lockPlotBlock('block-1-0', plotAt)).toEqual({ ok: false, reason: 'BLOCK_ALREADY_LOCKED' });
    expect(service.lockPlotBlock('nope', plotAt)).toEqual({ ok: false, reason: 'UNKNOWN_BLOCK' });
    expect(service.isUsable(20, 16)).toBeTrue();
    expect(events).toEqual([]);
  });

  it('changes the land through the config only: size, origin, block size and starter blocks', () => {
    const service = create({ worldCols: 30, worldRows: 20, playableCols: 10, playableRows: 6, blockSize: 4, playableOrigin: { x: 2, y: 3 }, starterBlocks: [{ col: 2, row: 1 }] });

    expect(service.layout.playable).toEqual({ x: 2, y: 3, cols: 10, rows: 6 });
    expect(service.blocks.length).toBe(6);
    // 10 x 6 in blocks of 4: the last column and row of blocks are cut short.
    expect(service.getBlock('block-2-1')).toEqual(jasmine.objectContaining({ x: 10, y: 7, width: 2, height: 2, status: 'unlocked' }));
    expect(service.usableTileCount).toBe(4);
  });

  it('saves the unlocked blocks and restores them', () => {
    const service = create();
    service.unlockPlotBlock('block-2-1');
    const save = service.toSave();

    const restored = create();
    expect(restored.restore(JSON.parse(JSON.stringify(save)))).toEqual([]);
    expect(restored.toSave()).toEqual({ unlocked: ['block-0-0', 'block-2-1'] });
  });

  it('restore keeps a new game for a save without blocks, and emits nothing', () => {
    const service = create();
    service.unlockPlotBlock('block-1-1');
    events = [];

    expect(service.restore(undefined)).toEqual([]);
    expect(service.toSave()).toEqual({ unlocked: ['block-0-0'] });
    expect(events).toEqual([]);
  });

  it('restore repairs bad data instead of throwing: broken lists and unknown ids', () => {
    const service = create();

    expect(service.restore({ unlocked: 'all' }).length).toBe(1);
    expect(service.toSave()).toEqual({ unlocked: ['block-0-0'] });

    const repairs = service.restore({ unlocked: ['block-1-0', 'block-7-7', 42] });
    expect(repairs.length).toBe(2);
    expect(service.toSave()).toEqual({ unlocked: ['block-1-0'] });
  });
});
