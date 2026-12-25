import { PlayerStore } from './player.store';

describe('PlayerStore', () => {
  it('changes only the given fields', () => {
    const store = new PlayerStore();
    const before = store.state();
    store.update({ gold: before.gold + 1 });
    expect(store.state()).toEqual({ ...before, gold: before.gold + 1 });
  });

  it('adds earned money, and refuses an amount that is not a whole number of at least 0', () => {
    const store = new PlayerStore();
    const before = store.state().silver;
    expect(store.earn('silver', 5)).toBeTrue();
    expect(store.state().silver).toBe(before + 5);
    expect(store.earn('silver', -1)).toBeFalse();
    expect(store.earn('silver', 1.5)).toBeFalse();
    expect(store.state().silver).toBe(before + 5);
  });

  it('adds XP and goes up a level each time the XP of the level is full (level × 100)', () => {
    const store = new PlayerStore();
    store.update({ level: 5, xp: 320, xpToNext: 500 });
    expect(store.gainXp(180)).toBeTrue();
    expect(store.state()).toEqual(jasmine.objectContaining({ level: 6, xp: 0, xpToNext: 600 }));
    store.gainXp(600 + 700 + 50);
    expect(store.state()).toEqual(jasmine.objectContaining({ level: 8, xp: 50, xpToNext: 800 }));
    expect(store.gainXp(-1)).toBeFalse();
    expect(store.gainXp(1.5)).toBeFalse();
    expect(store.progress()).toEqual({ level: 8, xp: 50 });
  });

  it('puts saved level and XP back, keeping the current values for bad ones', () => {
    const store = new PlayerStore();
    store.restoreProgress(10, 250);
    expect(store.state()).toEqual(jasmine.objectContaining({ level: 10, xp: 250, xpToNext: 1000 }));
    store.restoreProgress('x', -4);
    expect(store.state()).toEqual(jasmine.objectContaining({ level: 10, xp: 250 }));
    store.restoreProgress(2, 9999);
    expect(store.state()).toEqual(jasmine.objectContaining({ level: 2, xp: 199, xpToNext: 200 }));
  });
});
