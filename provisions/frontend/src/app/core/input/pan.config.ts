import { PanConfig, PanDirection } from '@core/input/pan.types';

// TODO(spec): camera-style panning: A reveals the left side, so the content moves right. Set invertDirection to false for the literal reading.
// TODO(spec): "0.6 to 1.2" is read as a ramp over rampMs; set min === max for a constant speed.
// TODO(spec): the map is clamped by the renderer camera; the controller itself is unbounded unless given PanBounds.
export const DEFAULT_PAN_CONFIG: Readonly<PanConfig> = {
  bindings: { KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down' },
  minSpeedFactor: 0.6,
  maxSpeedFactor: 1.2,
  rampMs: 600,
  invertDirection: true,
  maxDtMs: 50,
};

const DIRECTIONS: readonly PanDirection[] = ['left', 'right', 'up', 'down'];

const nonNegative = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;

/** Fills gaps and repairs bad values (negative or NaN numbers, min above max, unknown directions); never throws. */
export function repairPanConfig(input: Partial<PanConfig> = {}): PanConfig {
  const defaults = DEFAULT_PAN_CONFIG;
  let min = nonNegative(input.minSpeedFactor, defaults.minSpeedFactor);
  let max = nonNegative(input.maxSpeedFactor, defaults.maxSpeedFactor);
  if (min > max) [min, max] = [max, min];

  const source = input.bindings && typeof input.bindings === 'object' ? input.bindings : defaults.bindings;
  const bindings: Record<string, PanDirection> = {};
  for (const [code, direction] of Object.entries(source)) {
    if (DIRECTIONS.includes(direction)) bindings[code] = direction;
  }

  const maxDtMs = nonNegative(input.maxDtMs, defaults.maxDtMs);
  return {
    bindings,
    minSpeedFactor: min,
    maxSpeedFactor: max,
    rampMs: nonNegative(input.rampMs, defaults.rampMs),
    invertDirection: typeof input.invertDirection === 'boolean' ? input.invertDirection : defaults.invertDirection,
    maxDtMs: maxDtMs > 0 ? maxDtMs : defaults.maxDtMs,
  };
}
