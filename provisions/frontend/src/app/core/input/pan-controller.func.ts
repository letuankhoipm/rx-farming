import { PanBounds, PanConfig, PanDirection, PanState, PanStep } from '@core/input/pan.types';

export const INITIAL_PAN_STATE: Readonly<PanState> = { offsetX: 0, offsetY: 0, heldMs: 0 };

const clampTo = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

/** Direction of the held keys as a unit vector (x right, y down): opposite keys cancel, diagonals are normalized. */
export function panVector(held: ReadonlySet<string>, config: PanConfig): { x: number; y: number } {
  const count = (direction: PanDirection): number => {
    let n = 0;
    for (const code of held) if (config.bindings[code] === direction) n++;
    return n > 0 ? 1 : 0;
  };
  const x = count('right') - count('left');
  const y = count('down') - count('up');
  const length = Math.hypot(x, y);
  return length === 0 ? { x: 0, y: 0 } : { x: x / length, y: y / length };
}

/** Linear ramp from min to max over `rampMs`. */
export function speedFactor(heldMs: number, config: PanConfig): number {
  const { minSpeedFactor: min, maxSpeedFactor: max, rampMs } = config;
  if (rampMs <= 0) return max;
  return min + (max - min) * clampTo(heldMs / rampMs, 0, 1);
}

/** True when at least one held key is bound. */
export function holdsBoundKey(held: ReadonlySet<string>, config: PanConfig): boolean {
  for (const code of held) if (code in config.bindings) return true;
  return false;
}

/**
 * One tick: pure, no clock. Speed is `viewportWidth × factor` px/s; `dtMs` is clamped to `maxDtMs`.
 * With no bound key held the hold resets, so the next hold starts slow again.
 */
export function stepPan(
  state: Readonly<PanState>,
  held: ReadonlySet<string>,
  dtMs: number,
  viewportWidth: number,
  config: PanConfig,
  bounds?: PanBounds,
): PanStep {
  if (!holdsBoundKey(held, config)) return { state: { ...state, heldMs: 0 }, dx: 0, dy: 0 };

  const dt = clampTo(Number.isFinite(dtMs) ? dtMs : 0, 0, config.maxDtMs);
  const width = Number.isFinite(viewportWidth) && viewportWidth > 0 ? viewportWidth : 0;
  const distance = (width * speedFactor(state.heldMs, config) * dt) / 1000;
  const vector = panVector(held, config);
  const sign = config.invertDirection ? -1 : 1;

  let offsetX = state.offsetX + vector.x * distance * sign;
  let offsetY = state.offsetY + vector.y * distance * sign;
  if (bounds) {
    offsetX = clampTo(offsetX, bounds.minX, bounds.maxX);
    offsetY = clampTo(offsetY, bounds.minY, bounds.maxY);
  }
  return {
    state: { offsetX, offsetY, heldMs: state.heldMs + dt },
    dx: offsetX - state.offsetX,
    dy: offsetY - state.offsetY,
  };
}

/** Typing targets keep their keys. Duck-typed so specs need no DOM element. */
export function isEditableTarget(target: unknown): boolean {
  const { tagName, isContentEditable } = (target ?? {}) as { tagName?: string; isContentEditable?: boolean };
  return isContentEditable === true || ['INPUT', 'TEXTAREA', 'SELECT'].includes((tagName ?? '').toUpperCase());
}
