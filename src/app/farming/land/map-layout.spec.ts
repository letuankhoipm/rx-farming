import { GAME_MAP_CONFIG } from '../config/game-map.config';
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

    expect(layout.playable).toEqual({ x: 40, y: 0, cols: 24, rows: 16 });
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
  });

  it('firstBlocks lists blocks row-major, never more than there are', () => {
    expect(firstBlocks(4, 3, 2)).toEqual([{ col: 0, row: 0 }, { col: 1, row: 0 }, { col: 2, row: 0 }, { col: 0, row: 1 }]);
    expect(firstBlocks(99, 2, 1).length).toBe(2);
    expect(firstBlocks(-1, 2, 1)).toEqual([]);
  });
});
