import { Point } from '../core/coords.func';
import { hashUnit } from '@core/graphics/seeded-random.func';
import { PenView } from './pen-view';

/** Where feet may stand inside a pen, in continuous tile coordinates (`x0 ≤ x ≤ x1`, `y0 ≤ y ≤ y1`). */
export interface Yard {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Where one animal is in its wander: its feet (tiles), how many targets it has reached, and which way it faces. */
export interface WanderState {
  readonly x: number;
  readonly y: number;
  readonly leg: number;
  readonly facing: 1 | -1;
}

/** How far from the fence feet stay, in tiles. */
export const YARD_MARGIN = 0.35;

/** Walking speed, in tiles a second. */
export const WANDER_SPEED = 0.55;

/** The open part of a pen: all of it but the back row, where the shelter stands (all of it if the pen is one row deep). */
export function yardOf(pen: Pick<PenView, 'x' | 'y' | 'cols' | 'rows'>): Yard {
  const back = pen.rows >= 2 ? 1 : 0;
  const yard = { x0: pen.x + YARD_MARGIN, y0: pen.y + back + YARD_MARGIN, x1: pen.x + pen.cols - YARD_MARGIN, y1: pen.y + pen.rows - YARD_MARGIN };
  if (yard.x1 < yard.x0) yard.x0 = yard.x1 = pen.x + pen.cols / 2;
  if (yard.y1 < yard.y0) yard.y0 = yard.y1 = pen.y + back + (pen.rows - back) / 2;
  return yard;
}

/** The `leg`-th point an animal walks to: hashed from its id, so the same animal always takes the same path. */
export function wanderTarget(yard: Yard, id: number, leg: number): Point {
  return {
    x: yard.x0 + (yard.x1 - yard.x0) * hashUnit(id, leg, 0, 11),
    y: yard.y0 + (yard.y1 - yard.y0) * hashUnit(id, leg, 0, 12),
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Where an animal first stands: its first target, facing the way it will walk. */
export function startWander(yard: Yard, id: number): WanderState {
  const at = wanderTarget(yard, id, 0);
  const next = wanderTarget(yard, id, 1);
  return { x: at.x, y: at.y, leg: 1, facing: next.x < at.x ? -1 : 1 };
}

/**
 * Moves an animal `dtMs` along its wander. It moves only while `walking`; otherwise the same state comes back (moved inside
 * the yard if the yard changed). Reaching a target picks the next one. Pure: no time, no randomness of its own.
 */
export function advanceWander(state: WanderState, yard: Yard, id: number, dtMs: number, walking: boolean, speed = WANDER_SPEED): WanderState {
  const x = clamp(state.x, yard.x0, yard.x1);
  const y = clamp(state.y, yard.y0, yard.y1);
  if (!walking || dtMs <= 0) return x === state.x && y === state.y ? state : { ...state, x, y };
  let leg = state.leg;
  let facing = state.facing;
  let cx = x;
  let cy = y;
  let budget = (speed * dtMs) / 1000;
  // A few targets at most per step: a long frame (tab in the background) does not loop forever.
  for (let i = 0; i < 4 && budget > 0; i++) {
    const target = wanderTarget(yard, id, leg);
    const dx = target.x - cx;
    const dy = target.y - cy;
    const dist = Math.hypot(dx, dy);
    if (dist <= budget) {
      cx = target.x;
      cy = target.y;
      budget -= dist;
      leg++;
    } else {
      cx += (dx / dist) * budget;
      cy += (dy / dist) * budget;
      budget = 0;
    }
  }
  // Faces the way it went in this step: a sideways shuffle of a few hundredths of a tile keeps the old facing.
  const moved = cx - x;
  if (Math.abs(moved) > 0.005) facing = moved < 0 ? -1 : 1;
  return { x: cx, y: cy, leg, facing };
}

/** Where the `index`-th of `count` sheltered animals sleeps: in a row along the shelter's front. */
export function shelterSpot(pen: Pick<PenView, 'x' | 'y' | 'cols' | 'rows'>, index: number, count: number): Point {
  const back = pen.rows >= 2 ? 1 : 0;
  const width = pen.cols - 2 * YARD_MARGIN;
  const slots = Math.max(1, count);
  return { x: pen.x + YARD_MARGIN + (width * (index + 0.5)) / slots, y: pen.y + back + 0.15 };
}
