import { GAME_MAP_CONFIG } from '../config/game-map.config';
import { GameMapConfig } from './land.types';
import { firstBlocks, mapConfigFrom, resolveMapLayout } from './map-layout';

describe('map layout', () => {
  it('cuts a playable area larger than the world down to the world', () => {
    const layout = resolveMapLayout({ ...GAME_MAP_CONFIG, worldCols: 10, worldRows: 8 });

    expect(layout.playable).toEqual({ x: 0, y: 0, cols: 10, rows: 8 });
    expect(layout.blockCols).toBe(2);
    expect(layout.blockRows).toBe(1);
  });

  it('moves an origin that would push the area out of the world back inside', () => {
    const layout = resolveMapLayout({ ...GAME_MAP_CONFIG, playableOrigin: { x: 60, y: -5 } });

    expect(layout.playable).toEqual({ x: 38, y: 0, cols: 26, rows: 17 });
  });

  it('centres the land of the blocks without its paths, so block (0, 0) stays put and the paths add to the right and below', () => {
    const withPaths = resolveMapLayout(GAME_MAP_CONFIG);
    const without = resolveMapLayout({ ...GAME_MAP_CONFIG, pathWidth: 0 });

    expect(withPaths.playable).toEqual({ x: 20, y: 16, cols: 26, rows: 17 });
    expect(without.playable).toEqual({ x: 20, y: 16, cols: 24, rows: 16 });
  });

  it('has no path when it is left out, negative, or when there is only one block', () => {
    const noPath: GameMapConfig = { ...GAME_MAP_CONFIG };
    delete noPath.pathWidth;

    expect(resolveMapLayout(noPath).pathWidth).toBe(0);
    expect(resolveMapLayout({ ...GAME_MAP_CONFIG, pathWidth: -2 }).pathWidth).toBe(0);
    expect(resolveMapLayout({ ...GAME_MAP_CONFIG, pathWidth: 1.9 }).pathWidth).toBe(1);
    expect(resolveMapLayout({ ...GAME_MAP_CONFIG, playableCols: 8, playableRows: 8 }).pathWidth).toBe(0);
  });

  it('narrows paths that would not fit in the world', () => {
    const layout = resolveMapLayout({ ...GAME_MAP_CONFIG, worldCols: 26, worldRows: 48, pathWidth: 5 });

    // 24 tiles of land in a world 26 wide leave room for 2 paths of 1.
    expect(layout.pathWidth).toBe(1);
    expect(layout.playable).toEqual({ x: 0, y: 16, cols: 26, rows: 17 });
  });

  it('turns sizes into whole numbers of at least 1', () => {
    const layout = resolveMapLayout({ ...GAME_MAP_CONFIG, worldCols: 0, worldRows: 5.7, playableCols: -3, playableRows: Number.NaN, blockSize: 0 });

    expect(layout.worldCols).toBe(1);
    expect(layout.worldRows).toBe(5);
    expect(layout.playable.cols).toBe(1);
    expect(layout.playable.rows).toBe(1);
    expect(layout.blockSize).toBe(1);
  });

  it('drops starter blocks that do not exist or are listed twice', () => {
    const layout = resolveMapLayout({ ...GAME_MAP_CONFIG, starterBlocks: [{ col: 0, row: 0 }, { col: 0, row: 0 }, { col: 3, row: 0 }, { col: 1.5, row: 0 }, { col: 2, row: 1 }] });

    expect(layout.starterBlocks).toEqual([{ col: 0, row: 0 }, { col: 2, row: 1 }]);
  });

  it('mapConfigFrom keeps the fallback for every missing or broken field', () => {
    expect(mapConfigFrom(null, GAME_MAP_CONFIG)).toEqual(GAME_MAP_CONFIG);
    expect(mapConfigFrom({ worldCols: 'big', worldRows: 30, playableOrigin: { x: 'a' }, starterBlocks: 'none' }, GAME_MAP_CONFIG)).toEqual({ ...GAME_MAP_CONFIG, worldRows: 30 });
    expect(mapConfigFrom({ playableOrigin: { x: 1, y: 2 } }, GAME_MAP_CONFIG).playableOrigin).toEqual({ x: 1, y: 2 });
    expect(mapConfigFrom({ playableOrigin: 'center' }, { ...GAME_MAP_CONFIG, playableOrigin: { x: 0, y: 0 } }).playableOrigin).toBe('center');
    expect(mapConfigFrom({ pathWidth: 3 }, GAME_MAP_CONFIG).pathWidth).toBe(3);
    expect(mapConfigFrom({ pathWidth: 'wide' }, { ...GAME_MAP_CONFIG, pathWidth: undefined }).pathWidth).toBe(0);
  });

  it('firstBlocks lists blocks row-major, never more than there are', () => {
    expect(firstBlocks(4, 3, 2)).toEqual([{ col: 0, row: 0 }, { col: 1, row: 0 }, { col: 2, row: 0 }, { col: 0, row: 1 }]);
    expect(firstBlocks(99, 2, 1).length).toBe(2);
    expect(firstBlocks(-1, 2, 1)).toEqual([]);
  });
});
