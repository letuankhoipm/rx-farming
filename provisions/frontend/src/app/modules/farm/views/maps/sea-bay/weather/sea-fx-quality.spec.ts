import { effectsQuality, SeaFxBudget, SLOW_FRAME_MS } from './sea-fx-quality';

describe('SeaFxBudget', () => {
  const frames = (budget: SeaFxBudget, count: number, ms: number) => {
    let stepped = false;
    for (let i = 0; i < count; i++) stepped = budget.frame(ms) || stepped;
    return stepped;
  };

  it('keeps high and low as the player chose them, even when frames run slow', () => {
    const high = new SeaFxBudget('high');
    expect(frames(high, 300, SLOW_FRAME_MS * 2)).toBeFalse();
    expect(high.quality).toBe('high');
    expect(new SeaFxBudget('low').quality).toBe('low');
  });

  it('starts auto high and keeps it while frames are quick', () => {
    const budget = new SeaFxBudget('auto');
    expect(frames(budget, 300, 16)).toBeFalse();
    expect(budget.quality).toBe('high');
  });

  it('steps auto down to low for good once frames run slow', () => {
    const budget = new SeaFxBudget('auto');
    expect(frames(budget, 120, 33)).toBeTrue();
    expect(budget.quality).toBe('low');
    frames(budget, 300, 8);
    expect(budget.quality).toBe('low');
  });

  it('takes a long pause (another tab) for a pause, not a slow device', () => {
    const budget = new SeaFxBudget('auto');
    frames(budget, 120, 1000);
    expect(budget.quality).toBe('high');
  });

  it('reads the setting, taking anything unknown for auto', () => {
    expect(effectsQuality('low')).toBe('low');
    expect(effectsQuality('high')).toBe('high');
    expect(effectsQuality('ultra')).toBe('auto');
    expect(effectsQuality(3)).toBe('auto');
  });
});
