import { DEFAULT_PAN_CONFIG, repairPanConfig } from './pan.config';
import { INITIAL_PAN_STATE, isEditableTarget, panVector, speedFactor, stepPan } from './pan-controller.func';
import { PanConfig, PanState } from '@interfaces/pan.types';

describe('pan-controller.func', () => {
  const free = repairPanConfig({ maxDtMs: 10_000, minSpeedFactor: 1, maxSpeedFactor: 1, invertDirection: false });
  const keys = (...codes: string[]) => new Set(codes);
  const run = (held: Set<string>, dtMs: number, width = 1000, config: PanConfig = free, state: PanState = INITIAL_PAN_STATE) =>
    stepPan(state, held, dtMs, width, config);

  it('with invertDirection off, A moves the content left, D right, W up, S down', () => {
    expect(run(keys('KeyA'), 1000)).toEqual(jasmine.objectContaining({ dx: -1000, dy: 0 }));
    expect(run(keys('KeyD'), 1000)).toEqual(jasmine.objectContaining({ dx: 1000, dy: 0 }));
    expect(run(keys('KeyW'), 1000)).toEqual(jasmine.objectContaining({ dx: 0, dy: -1000 }));
    expect(run(keys('KeyS'), 1000)).toEqual(jasmine.objectContaining({ dx: 0, dy: 1000 }));
  });

  it('moves the opposite way by default (camera style)', () => {
    const byDefault = repairPanConfig({ maxDtMs: 10_000, minSpeedFactor: 1, maxSpeedFactor: 1 });
    expect(run(keys('KeyA'), 1000, 1000, byDefault).dx).toBe(1000);
    expect(run(keys('KeyS'), 1000, 1000, byDefault).dy).toBe(-1000);
  });

  it('invertDirection flips every direction', () => {
    const inverted = repairPanConfig({ ...free, invertDirection: true });
    expect(run(keys('KeyA'), 1000, 1000, inverted).dx).toBe(1000);
    expect(run(keys('KeyW'), 1000, 1000, inverted).dy).toBe(1000);
  });

  it('speed is viewportWidth × factor px/s', () => {
    const config = repairPanConfig({ ...free, minSpeedFactor: 0.6, maxSpeedFactor: 0.6 });
    expect(run(keys('KeyD'), 1000, 800, config).dx).toBeCloseTo(480);
    expect(run(keys('KeyD'), 1000, 1920, config).dx).toBeCloseTo(1152);
  });

  it('ramps the factor from min to max over rampMs, and resets after release', () => {
    const config = repairPanConfig({ ...DEFAULT_PAN_CONFIG, rampMs: 600 });
    expect(speedFactor(0, config)).toBeCloseTo(0.6);
    expect(speedFactor(300, config)).toBeCloseTo(0.9);
    expect(speedFactor(600, config)).toBeCloseTo(1.2);
    expect(speedFactor(5000, config)).toBeCloseTo(1.2);

    const held = stepPan(INITIAL_PAN_STATE, keys('KeyD'), 50, 1000, config);
    expect(held.state.heldMs).toBe(50);
    expect(stepPan(held.state, keys(), 16, 1000, config).state.heldMs).toBe(0);
  });

  it('min === max gives a constant speed', () => {
    const config = repairPanConfig({ ...free, minSpeedFactor: 0.8, maxSpeedFactor: 0.8 });
    expect(speedFactor(0, config)).toBe(0.8);
    expect(speedFactor(900, config)).toBe(0.8);
  });

  it('opposite keys cancel', () => {
    expect(run(keys('KeyA', 'KeyD'), 1000)).toEqual(jasmine.objectContaining({ dx: 0, dy: 0 }));
    expect(run(keys('KeyW', 'KeyS'), 1000)).toEqual(jasmine.objectContaining({ dx: 0, dy: 0 }));
    expect(run(keys('KeyA', 'KeyD', 'KeyW'), 1000)).toEqual(jasmine.objectContaining({ dx: 0, dy: -1000 }));
  });

  it('diagonal speed equals straight speed', () => {
    const { dx, dy } = run(keys('KeyW', 'KeyD'), 1000);
    expect(Math.hypot(dx, dy)).toBeCloseTo(1000);
    expect(panVector(keys('KeyW', 'KeyD'), free).x).toBeCloseTo(Math.SQRT1_2);
  });

  it('is frame-rate independent: 2 × 500 ms equals 1 × 1000 ms', () => {
    const once = run(keys('KeyD'), 1000);
    const half = run(keys('KeyD'), 500);
    const twice = run(keys('KeyD'), 500, 1000, free, half.state);
    expect(twice.state.offsetX).toBeCloseTo(once.state.offsetX);
  });

  it('clamps a large dtMs', () => {
    const config = repairPanConfig({ minSpeedFactor: 1, maxSpeedFactor: 1, maxDtMs: 50, invertDirection: false });
    expect(run(keys('KeyD'), 5000, 1000, config).dx).toBeCloseTo(50);
  });

  it('a viewport resize mid-hold changes the speed on the next tick', () => {
    const first = run(keys('KeyD'), 100, 800);
    const second = run(keys('KeyD'), 100, 1600, free, first.state);
    expect(second.dx).toBeCloseTo(first.dx * 2);
  });

  it('ignores unknown keys', () => {
    expect(run(keys('KeyQ'), 1000)).toEqual(jasmine.objectContaining({ dx: 0, dy: 0 }));
  });

  it('stays inside the bounds when given', () => {
    const step = stepPan(INITIAL_PAN_STATE, keys('KeyD'), 1000, 1000, free, { minX: -10, maxX: 10, minY: 0, maxY: 0 });
    expect(step.state.offsetX).toBe(10);
    expect(step.dx).toBe(10);
  });

  it('repairs a bad config instead of throwing', () => {
    const bad = repairPanConfig({ minSpeedFactor: -1, maxSpeedFactor: NaN, rampMs: -5, maxDtMs: 0 });
    expect(bad.minSpeedFactor).toBe(0.6);
    expect(bad.maxSpeedFactor).toBe(1.2);
    expect(bad.rampMs).toBe(600);
    expect(bad.maxDtMs).toBe(50);

    const swapped = repairPanConfig({ minSpeedFactor: 2, maxSpeedFactor: 1 });
    expect([swapped.minSpeedFactor, swapped.maxSpeedFactor]).toEqual([1, 2]);

    const keysRepaired = repairPanConfig({ bindings: { KeyX: 'left', KeyY: 'sideways' as never } });
    expect(keysRepaired.bindings).toEqual({ KeyX: 'left' });
  });

  it('recognises typing targets', () => {
    expect(isEditableTarget({ tagName: 'INPUT' })).toBeTrue();
    expect(isEditableTarget({ tagName: 'textarea' })).toBeTrue();
    expect(isEditableTarget({ tagName: 'SELECT' })).toBeTrue();
    expect(isEditableTarget({ tagName: 'DIV', isContentEditable: true })).toBeTrue();
    expect(isEditableTarget({ tagName: 'DIV' })).toBeFalse();
    expect(isEditableTarget(null)).toBeFalse();
  });
});
