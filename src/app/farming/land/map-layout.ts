import { BlockCoord, GameMapConfig, MapLayout, TilePoint } from './land.types';

/** Id of the block at `(col, row)`. */
export function blockId(col: number, row: number): string {
  return `block-${col}-${row}`;
}

/**
 * Makes a config consistent instead of trusting it: sizes become whole numbers of at least 1, the playable area is cut
 * to the world and moved inside it, and starter blocks that do not exist are dropped (each once).
 */
export function resolveMapLayout(config: GameMapConfig): MapLayout {
  const worldCols = size(config.worldCols);
  const worldRows = size(config.worldRows);
  const cols = Math.min(size(config.playableCols), worldCols);
  const rows = Math.min(size(config.playableRows), worldRows);
  const blockSize = size(config.blockSize);
  const origin: TilePoint =
    config.playableOrigin === 'center'
      ? { x: Math.floor((worldCols - cols) / 2), y: Math.floor((worldRows - rows) / 2) }
      : { x: whole(config.playableOrigin?.x), y: whole(config.playableOrigin?.y) };
  const playable = { x: clampInt(origin.x, 0, worldCols - cols), y: clampInt(origin.y, 0, worldRows - rows), cols, rows };
  const blockCols = Math.ceil(cols / blockSize);
  const blockRows = Math.ceil(rows / blockSize);
  const seen = new Set<string>();
  const starterBlocks: BlockCoord[] = [];
  for (const block of Array.isArray(config.starterBlocks) ? config.starterBlocks : []) {
    const col = block?.col;
    const row = block?.row;
    if (!Number.isInteger(col) || !Number.isInteger(row) || col < 0 || row < 0 || col >= blockCols || row >= blockRows) continue;
    if (seen.has(blockId(col, row))) continue;
    seen.add(blockId(col, row));
    starterBlocks.push({ col, row });
  }
  return { worldCols, worldRows, blockSize, playable, blockCols, blockRows, starterBlocks };
}

/**
 * A map config from untrusted data (a dev override kept in storage): every field that is missing or not a number keeps
 * the value of `fallback`. The result still goes through `resolveMapLayout`.
 */
export function mapConfigFrom(raw: unknown, fallback: GameMapConfig): GameMapConfig {
  const data = typeof raw === 'object' && raw !== null && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const num = (key: keyof GameMapConfig): number => {
    const value = data[key];
    return typeof value === 'number' && Number.isFinite(value) ? value : (fallback[key] as number);
  };
  const origin = data['playableOrigin'];
  const point = origin as Partial<TilePoint> | null;
  const playableOrigin =
    origin === 'center' ? 'center' : point && typeof point === 'object' && Number.isFinite(point.x) && Number.isFinite(point.y) ? { x: point.x!, y: point.y! } : fallback.playableOrigin;
  const starters = data['starterBlocks'];
  return {
    worldCols: num('worldCols'),
    worldRows: num('worldRows'),
    playableCols: num('playableCols'),
    playableRows: num('playableRows'),
    blockSize: num('blockSize'),
    playableOrigin,
    starterBlocks: Array.isArray(starters) ? (starters as BlockCoord[]) : fallback.starterBlocks,
  };
}

/** The first `count` blocks in row-major order, for a layout of `blockCols x blockRows`. */
export function firstBlocks(count: number, blockCols: number, blockRows: number): BlockCoord[] {
  const total = Math.max(0, Math.min(whole(count), blockCols * blockRows));
  return Array.from({ length: total }, (_, i) => ({ col: i % blockCols, row: Math.floor(i / blockCols) }));
}

function size(value: unknown): number {
  return Math.max(1, whole(value));
}

function whole(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.floor(value) : 0;
}

function clampInt(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max));
}
