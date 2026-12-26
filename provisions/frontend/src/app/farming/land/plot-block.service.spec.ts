import { GAME_MAP_CONFIG } from '../config/game-map.config';
import { PlantingEvent, SimpleEventBus } from '../events/planting-events';
import { PlotGrid } from './plot-grid';
import { CropInstance } from '../model/types';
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

  it('puts 24 x 16 tiles of land in the middle of a 64 x 48 world, with a path of one tile between blocks (26 x 17 in all)', () => {
    const { layout } = create();

    expect(layout.worldCols).toBe(64);
    expect(layout.worldRows).toBe(48);
    expect([layout.landCols, layout.landRows, layout.pathWidth]).toEqual([24, 16, 1]);
    expect(layout.playable).toEqual({ x: 20, y: 16, cols: 26, rows: 17 });
  });

  it('splits the land into 3 x 2 blocks of 8 x 8, one tile of path apart', () => {
    const blocks = create().blocks;

    expect(blocks.length).toBe(6);
    expect(blocks.map((b) => b.id)).toEqual(['block-0-0', 'block-1-0', 'block-2-0', 'block-0-1', 'block-1-1', 'block-2-1']);
    expect(blocks.every((b) => b.width === 8 && b.height === 8)).toBeTrue();
    expect(blocks.map((b) => [b.x, b.y])).toEqual([[20, 16], [29, 16], [38, 16], [20, 25], [29, 25], [38, 25]]);
  });

  it('opens exactly one 8 x 8 block (64 tiles) for a new player, and no other', () => {
    const service = create();

    expect(service.blocks.filter((b) => b.status === 'unlocked').map((b) => b.id)).toEqual(['block-0-0']);
    expect(service.usableTileCount).toBe(64);
  });

  it('counts 64 available tiles, 320 waiting to be unlocked, 58 of path and the rest of the world locked', () => {
    const service = create();
    const counts = { available: 0, 'locked-purchasable': 0, path: 0, locked: 0 };
    for (let y = 0; y < 48; y++) for (let x = 0; x < 64; x++) counts[service.tileAccess(x, y)]++;

    // Two paths down (2 x 17) and one across (26), crossing twice.
    expect(counts).toEqual({ available: 64, 'locked-purchasable': 320, path: 2 * 17 + 26 - 2, locked: 64 * 48 - 26 * 17 });
  });

  it('tells the four kinds of tile apart at the edges of the area, of a block and of a path', () => {
    const service = create();

    expect(service.tileAccess(20, 16)).toBe('available');
    expect(service.tileAccess(27, 23)).toBe('available');
    expect(service.tileAccess(28, 16)).toBe('path');
    expect(service.tileAccess(20, 24)).toBe('path');
    expect(service.tileAccess(28, 24)).toBe('path');
    expect(service.tileAccess(37, 32)).toBe('path');
    expect(service.tileAccess(29, 16)).toBe('locked-purchasable');
    expect(service.tileAccess(20, 25)).toBe('locked-purchasable');
    expect(service.tileAccess(45, 32)).toBe('locked-purchasable');
    expect(service.tileAccess(19, 16)).toBe('locked');
    expect(service.tileAccess(46, 16)).toBe('locked');
    expect(service.tileAccess(20, 33)).toBe('locked');
    expect(service.isUsable(19, 16)).toBeFalse();
    expect(service.isUsable(28, 16)).toBeFalse();
    expect(service.isUsable(20, 16)).toBeTrue();
  });

  it('isPath holds for the paths between blocks only, never for land or the world outside', () => {
    const service = create();

    expect([service.isPath(28, 20), service.isPath(24, 24), service.isPath(28, 24)]).toEqual([true, true, true]);
    expect([service.isPath(27, 20), service.isPath(29, 20), service.isPath(19, 24), service.isPath(46, 24), service.isPath(28, 15)]).toEqual([false, false, false, false, false]);
  });

  it('finds no block outside the area, on a path or for a tile that is not a whole number', () => {
    const service = create();

    expect(service.blockAt(0, 0)).toBeNull();
    expect(service.blockAt(20.5, 16)).toBeNull();
    expect(service.blockAt(28, 20)).toBeNull();
    expect(service.blockAt(45, 32)?.id).toBe('block-2-1');
  });

  it('opens the camera on the middle of the playable area', () => {
    expect(create().playableCenter).toEqual({ x: 33, y: 24 });
  });

  it('unlockPlotBlock opens the block and emits PlotBlockUnlocked', () => {
    const service = create();

    const result = service.unlockPlotBlock('block-1-0');

    expect(result.ok).toBeTrue();
    expect(service.tileAccess(29, 16)).toBe('available');
    expect(service.tileAccess(28, 16)).toBe('path');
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

  it('lockPlotBlock refuses a block with a plant on it, one already locked and an unknown one', () => {
    const service = create();
    const grid = new PlotGrid(64, 48);
    grid.get(27, 23)!.state = 'planted';
    grid.get(27, 23)!.crop = { cropId: 'turnip' } as CropInstance;
    const plotAt = (x: number, y: number) => grid.get(x, y);

    expect(service.lockPlotBlock('block-0-0', plotAt)).toEqual({ ok: false, reason: 'BLOCK_NOT_EMPTY' });
    expect(service.lockPlotBlock('block-1-0', plotAt)).toEqual({ ok: false, reason: 'BLOCK_ALREADY_LOCKED' });
    expect(service.lockPlotBlock('nope', plotAt)).toEqual({ ok: false, reason: 'UNKNOWN_BLOCK' });
    expect(service.isUsable(20, 16)).toBeTrue();
    expect(events).toEqual([]);
  });

  it('changes the land through the config only: size, origin, block size and starter blocks', () => {
    const service = create({ worldCols: 30, worldRows: 20, playableCols: 10, playableRows: 6, blockSize: 4, pathWidth: 0, playableOrigin: { x: 2, y: 3 }, starterBlocks: [{ col: 2, row: 1 }] });

    expect(service.layout.playable).toEqual({ x: 2, y: 3, cols: 10, rows: 6 });
    expect(service.blocks.length).toBe(6);
    // 10 x 6 in blocks of 4: the last column and row of blocks are cut short.
    expect(service.getBlock('block-2-1')).toEqual(jasmine.objectContaining({ x: 10, y: 7, width: 2, height: 2, status: 'unlocked' }));
    expect(service.usableTileCount).toBe(4);
  });

  it('widens the paths through the config, and cut-short blocks keep to their own tiles', () => {
    const service = create({ worldCols: 30, worldRows: 20, playableCols: 10, playableRows: 6, blockSize: 4, pathWidth: 2, playableOrigin: { x: 2, y: 3 } });

    expect(service.layout.playable).toEqual({ x: 2, y: 3, cols: 14, rows: 8 });
    expect(service.getBlock('block-2-1')).toEqual(jasmine.objectContaining({ x: 14, y: 9, width: 2, height: 2 }));
    expect([service.tileAccess(6, 3), service.tileAccess(7, 3), service.tileAccess(8, 3)]).toEqual(['path', 'path', 'locked-purchasable']);
    expect(service.tileAccess(15, 10)).toBe('locked-purchasable');
    expect(service.tileAccess(15, 9)).toBe('locked-purchasable');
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

  describe('the next block to buy', () => {
    const buyAll = (service: PlotBlockService): string[] => {
      const order: string[] = [];
      for (let block = service.nextPurchasableBlock(); block; block = service.nextPurchasableBlock()) {
        order.push(block.id);
        service.unlockPlotBlock(block.id);
      }
      return order;
    };

    it('opens a block next to the starter block first, then grows outward from the land owned', () => {
      expect(buyAll(create())).toEqual(['block-1-0', 'block-0-1', 'block-2-0', 'block-1-1', 'block-2-1']);
    });

    it('only picks a block that shares a side with land owned, never one that only touches a corner', () => {
      const service = create();
      service.lockPlotBlock('block-0-0', () => undefined);
      service.unlockPlotBlock('block-1-1');

      // block-0-0 and block-2-0 touch block-1-1 by a corner only; block-1-0 (the nearest to the starter) shares a side.
      expect(service.nextPurchasableBlock()?.id).toBe('block-1-0');
    });

    it('prefers the block nearest the starter block when several touch the land owned', () => {
      const service = create();
      service.unlockPlotBlock('block-1-0');
      service.unlockPlotBlock('block-2-0');

      // block-0-1, block-1-1 and block-2-1 all share a side with the land; block-0-1 is nearest the starter.
      expect(service.nextPurchasableBlock()?.id).toBe('block-0-1');
    });

    it('starts again from the starter block when no land is owned at all', () => {
      const service = create({ starterBlocks: [{ col: 2, row: 1 }] });
      service.lockPlotBlock('block-2-1', () => undefined);

      expect(service.nextPurchasableBlock()?.id).toBe('block-2-1');
    });

    it('grows from block (0, 0) on a map with no starter block', () => {
      expect(create({ starterBlocks: [] }).nextPurchasableBlock()?.id).toBe('block-0-0');
    });

    it('is null once every block is open, and changes nothing by itself', () => {
      const service = create();
      buyAll(service);
      events = [];

      expect(service.nextPurchasableBlock()).toBeNull();
      expect(events).toEqual([]);
      expect(service.usableTileCount).toBe(384);
    });
  });

  describe('fields of soil', () => {
    /** The world of a game: tilling asks the blocks, which prepare the soil of the open ones. */
    const createField = (changes: Partial<GameMapConfig> = {}) => {
      let service: PlotBlockService | undefined;
      const grid = new PlotGrid(64, 48, (x, y) => !!service?.isUsable(x, y));
      service = new PlotBlockService({ config: { ...GAME_MAP_CONFIG, ...changes }, bus, grid });
      return { service, grid };
    };
    const statesOf = (grid: PlotGrid, x0: number, y0: number, size = 8) => {
      const states = new Set<string>();
      for (let y = y0; y < y0 + size; y++) for (let x = x0; x < x0 + size; x++) states.add(grid.get(x, y)!.state);
      return [...states];
    };

    it('a new game starts with one 8 x 8 field of soil ready to sow, and grass everywhere else', () => {
      const { grid } = createField();

      expect(statesOf(grid, 20, 16)).toEqual(['tilled']);
      expect(statesOf(grid, 29, 16)).toEqual(['untilled']);
      expect(grid.get(28, 16)!.state).toBe('untilled');
      expect(grid.get(19, 16)!.state).toBe('untilled');
      expect(grid.get(20, 15)!.state).toBe('untilled');
      expect([...grid.plots()].filter((p) => p.state === 'tilled').length).toBe(64);
      expect([...grid.plots()].every((p) => !p.watered)).toBeTrue();
    });

    it('unlocking a block turns its 8 x 8 grass into soil before PlotBlockUnlocked is emitted', () => {
      const { service, grid } = createField();
      let soilWhenEmitted: string[] = [];
      bus.on('PlotBlockUnlocked', () => (soilWhenEmitted = statesOf(grid, 29, 16)));

      service.unlockPlotBlock('block-1-0');

      expect(soilWhenEmitted).toEqual(['tilled']);
      expect([...grid.plots()].filter((p) => p.state === 'tilled').length).toBe(128);
    });

    it('locking a block without plants turns its soil back into grass', () => {
      const { service, grid } = createField();
      grid.get(21, 17)!.watered = true;

      expect(service.lockPlotBlock('block-0-0').ok).toBeTrue();
      expect(statesOf(grid, 20, 16)).toEqual(['untilled']);
      expect(grid.get(21, 17)!.watered).toBeFalse();
    });

    it('locking reads the grid of the service when no plots are given, and refuses a block with a plant', () => {
      const { service, grid } = createField();
      grid.get(22, 18)!.state = 'planted';
      grid.get(22, 18)!.crop = { cropId: 'turnip' } as CropInstance;

      expect(service.lockPlotBlock('block-0-0')).toEqual({ ok: false, reason: 'BLOCK_NOT_EMPTY' });
      expect(statesOf(grid, 20, 16)).toEqual(['tilled', 'planted']);
    });

    it('prepareSoil tills the grass of open blocks only, keeps soil and plants, and counts what changed', () => {
      const { service, grid } = createField();
      grid.get(20, 16)!.state = 'untilled';
      grid.get(21, 16)!.state = 'planted';
      grid.get(21, 16)!.crop = { cropId: 'turnip' } as CropInstance;
      grid.get(22, 16)!.watered = true;

      expect(service.prepareSoil()).toBe(1);
      expect(grid.get(20, 16)!.state).toBe('tilled');
      expect(grid.get(21, 16)!.state).toBe('planted');
      expect(grid.get(22, 16)!.watered).toBeTrue();
      expect(grid.get(29, 16)!.state).toBe('untilled');
      expect(service.prepareSoil()).toBe(0);
    });

    it('restore and prepareSoil open the soil of every block the save unlocked', () => {
      const { service, grid } = createField();
      service.restore({ unlocked: ['block-0-0', 'block-2-1'] });
      service.prepareSoil();

      expect(statesOf(grid, 38, 25)).toEqual(['tilled']);
      expect([...grid.plots()].filter((p) => p.state === 'tilled').length).toBe(128);
      expect(events).toEqual([]);
    });

    it('a service without a grid only says who may use which tile', () => {
      const service = create();

      expect(service.prepareSoil()).toBe(0);
      expect(service.unlockPlotBlock('block-1-0').ok).toBeTrue();
      expect(service.lockPlotBlock('block-1-0').ok).toBeTrue();
    });
  });
});
