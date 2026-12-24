import { Easings, TweenManager } from '@render/core/tween-manager';

describe('TweenManager', () => {
  it('runs a tween to exactly 1 and calls onDone once', () => {
    const tm = new TweenManager();
    const values: number[] = [];
    let done = 0;
    tm.start('a', 100, (v) => values.push(v), Easings.linear, () => done++);
    tm.update(50);
    tm.update(60);
    expect(values[values.length - 1]).toBe(1);
    expect(done).toBe(1);
    expect(tm.activeCount).toBe(0);
  });

  it('completes the old tween with the same key before starting a new one', () => {
    const tm = new TweenManager();
    let first = 0;
    tm.start('tile', 100, (v) => (first = v));
    tm.update(30);
    expect(first).toBeCloseTo(0.3);
    tm.start('tile', 100, () => undefined);
    expect(first).toBe(1);
    expect(tm.activeCount).toBe(1);
  });

  it('applies the final state immediately when disabled (reduced motion)', () => {
    const tm = new TweenManager(false);
    let value = 0;
    let done = false;
    tm.start('a', 500, (v) => (value = v), Easings.easeOutBack, () => (done = true));
    expect(value).toBe(1);
    expect(done).toBeTrue();
    expect(tm.activeCount).toBe(0);
  });

  it('disabling mid-flight completes all running tweens', () => {
    const tm = new TweenManager();
    let value = 0;
    tm.start('a', 500, (v) => (value = v));
    tm.update(100);
    tm.enabled = false;
    expect(value).toBe(1);
    expect(tm.activeCount).toBe(0);
  });

  it('cancel drops a tween without applying the final state', () => {
    const tm = new TweenManager();
    let value = 0;
    tm.start('a', 100, (v) => (value = v));
    tm.update(10);
    tm.cancel('a');
    tm.update(1000);
    expect(value).toBeCloseTo(0.1);
  });

  it('easeOutBack overshoots then settles at 1', () => {
    expect(Easings.easeOutBack(0)).toBeCloseTo(0);
    expect(Easings.easeOutBack(0.6)).toBeGreaterThan(1);
    expect(Easings.easeOutBack(1)).toBeCloseTo(1);
  });

  it('holds a delayed tween at its start, then runs it for the full duration', () => {
    const tm = new TweenManager();
    const values: number[] = [];
    tm.start('a', 100, (v) => values.push(v), Easings.linear, undefined, 200);
    expect(values).toEqual([0]);
    tm.update(150);
    expect(values).toEqual([0]);
    tm.update(100);
    expect(values[values.length - 1]).toBeCloseTo(0.5);
    tm.update(100);
    expect(values[values.length - 1]).toBe(1);
    expect(tm.activeCount).toBe(0);
  });

  it('completing a tween that is still in its delay applies the final state', () => {
    const tm = new TweenManager();
    let value = 0;
    let done = false;
    tm.start('a', 100, (v) => (value = v), Easings.linear, () => (done = true), 500);
    tm.complete('a');
    expect(value).toBe(1);
    expect(done).toBeTrue();
  });

  it('ignores the delay when disabled', () => {
    const tm = new TweenManager(false);
    let value = 0;
    tm.start('a', 100, (v) => (value = v), Easings.linear, undefined, 500);
    expect(value).toBe(1);
  });

  it('treats a zero duration as instant', () => {
    const tm = new TweenManager();
    let value = 0;
    tm.start('a', 0, (v) => (value = v));
    expect(value).toBe(1);
  });
});
