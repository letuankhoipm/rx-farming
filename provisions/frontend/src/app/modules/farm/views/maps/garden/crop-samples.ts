import { seedLabel } from '@core/functions/seed-option.func';
import { CropDefinition, CropInstance } from '@farming/index';
import { gridToCover, isTreeDefinition, RenderConfig, TileLabel, treeGeometry } from '@render/index';

/*
 * Positions are in half-diagonals of the isometric ground: `u = x - y` runs to the right of the screen and `v = x + y`
 * runs down, so a row of samples is level on screen. Both stay even, which keeps them on whole tiles.
 */
/** From one stage to the next: neighbouring plots touch only at their corners. */
const STAGE_STEP = 2;
/** From the last stage of one block to the first stage of the next; leaves room for the crop name. */
const BLOCK_GAP = 6;
/** Crops are split over up to this many blocks, side by side; the window gets the number that shows them largest. */
const MAX_BLOCKS = 5;
/** Plants get too small to judge below this, even if some rows then need scrolling. */
const MIN_SAMPLE_ZOOM = 0.33;
const MIN_ROW_STEP = 4;
/** Free ground (px) between a plot and the top of the plant below it. */
const ROW_GAP_PX = 24;
/** Width of a crop name, in `u`. */
const LABEL_WIDTH = 3;
/** Height (px) of the screen taken by the toolbar. */
const TOOLBAR_PX = 110;
/** Height (px) of the screen taken by the player HUD, the weather panel and the dev switch. */
const HUD_PX = 190;
/** Free tiles around the samples. */
const MARGIN = 2;

export interface CropSample {
  x: number;
  y: number;
  cropId: string;
  stageIndex: number;
  withered: boolean;
}

export interface CropSampleLayout {
  samples: CropSample[];
  /** The crop's name, left of its row. */
  labels: TileLabel[];
  /** Side of the square grid the samples are laid out for. */
  size: number;
  /** Camera zoom at which every row fits on the screen. */
  zoom: number;
}

interface ViewSize {
  width: number;
  height: number;
}

interface Row {
  crop: CropDefinition;
  u: number;
  v: number;
}

interface Blocks {
  rows: Row[];
  /** Last column and lowest row in use, in `u` and `v`. */
  right: number;
  bottom: number;
}

/**
 * One row per crop: every growth stage from left to right, then the withered plant. All of it fits in `view`; the grid
 * also covers `largestView`, the biggest the window can get.
 */
export function layoutCropSamples(crops: readonly CropDefinition[], view: ViewSize, largestView: ViewSize = view): CropSampleLayout {
  const { tileSize, isoSquash, defaultZoom } = RenderConfig;
  const left = -STAGE_STEP - LABEL_WIDTH;
  const fit = ({ right, bottom }: Blocks) => {
    const width = (right + 1 - left) * tileSize;
    // Half a plot below the last row, and one step of play because the rows sit on whole tiles.
    const height = (bottom + 3) * tileSize * isoSquash;
    return Math.min(defaultZoom, view.width / width, (view.height - HUD_PX - TOOLBAR_PX) / height);
  };
  const options = Array.from({ length: MAX_BLOCKS }, (_, i) => placeRows(crops, i + 1));
  const best = options.reduce((chosen, option) => (fit(option) > fit(chosen) ? option : chosen));
  const { rows, right, bottom } = best;
  const zoom = Math.max(MIN_SAMPLE_ZOOM, fit(best));
  const cover = gridToCover(largestView, { ...RenderConfig, defaultZoom: zoom });
  const size = Math.max(cover.width, cover.height, Math.ceil((right + bottom) / 2) + MARGIN * 2);
  // The screen opens on the centre of the grid: u = 0, v = size - 1. The samples sit midway between the HUD and the toolbar.
  const panelsV = (TOOLBAR_PX - HUD_PX) / 2 / zoom / (tileSize * isoSquash);
  const shiftU = -even((left + right + 1) / 2);
  const shiftV = 2 * Math.floor((size - 1 - (bottom + 1) / 2 - panelsV) / 2);
  const tile = (tu: number, tv: number) => ({ x: (tu + shiftU + tv + shiftV) / 2, y: (tv + shiftV - tu - shiftU) / 2 });

  return {
    size,
    zoom,
    labels: rows.map((row) => ({ ...tile(row.u - STAGE_STEP, row.v), text: seedLabel(row.crop.displayName) })),
    samples: rows.flatMap(({ crop, u: first, v: level }) => {
      const last = crop.stages.length - 1;
      return [...crop.stages.keys(), last + 1].map((column) => ({
        ...tile(first + column * STAGE_STEP, level),
        cropId: crop.id,
        stageIndex: Math.min(column, last),
        withered: column > last,
      }));
    }),
  };
}

/** A sample goes straight into the plot: no seed, no season check, no waiting for days to pass. */
export function sampleCrop({ cropId, stageIndex, withered }: CropSample, day: number): CropInstance {
  return { cropId, stageIndex, withered, daysInStage: 0, consecutiveDryDays: 0, plantedOnDay: day, harvestsDone: 0 };
}

/** Stacks the crops' rows in `count` blocks of about the same height. */
function placeRows(crops: readonly CropDefinition[], count: number): Blocks {
  const total = crops.reduce((sum, crop) => sum + rowStep(crop), 0);
  const rows: Row[] = [];
  let block = 0;
  let u = 0;
  let v = 0;
  let used = 0;
  let bottom = 0;
  let right = 0;
  for (const crop of crops) {
    if (block < count - 1 && used >= (total / count) * (block + 1)) {
      block++;
      u = right + BLOCK_GAP;
      v = 0;
    }
    v += rowStep(crop);
    used += rowStep(crop);
    rows.push({ crop, u, v });
    right = Math.max(right, u + crop.stages.length * STAGE_STEP);
    bottom = Math.max(bottom, v);
  }
  return { rows, right, bottom };
}

/** Distance down to this crop's row: tall plants need more, so that they do not cover the row above. */
function rowStep(crop: CropDefinition): number {
  if (!isTreeDefinition(crop)) return MIN_ROW_STEP;
  const { tileSize, isoSquash, tree } = RenderConfig;
  const height = (['sapling', 'young', 'mature', 'withered'] as const).reduce(
    (max, state) => Math.max(max, treeGeometry(crop.visual, state, tree.unitPx).box.height),
    0,
  );
  const halfPlot = tileSize * isoSquash;
  return Math.max(MIN_ROW_STEP, 2 * Math.ceil((height * (1 + tree.shapeJitter) + halfPlot + ROW_GAP_PX) / (2 * halfPlot)));
}

function even(value: number): number {
  return Math.round(value / 2) * 2;
}
