import { LEVEL_CONFIG } from '@player/index';
import { GameModeConfig } from '../game-mode';
import { PlayerStore } from './player.store';

const mode = (unlockAll: boolean): GameModeConfig => ({ id: 'demo-farm', map: null!, saveKey: null, devTools: true, unlockAll });

describe('PlayerStore', () => {
  it('starts a new game at level 1 with no XP and 100 XP to the next level', () => {
    const store = new PlayerStore();
    expect(store.state()).toEqual(jasmine.objectContaining({ level: 1, xp: 0, xpToNext: 100 }));
    expect(store.lastLevelUp()).toBeNull();
  });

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

  it('adds XP and goes up a level each time the XP of the level is full, across the bands of the curve', () => {
    const store = new PlayerStore();
    expect(store.gainXp(130)).toBeTrue();
    expect(store.state()).toEqual(jasmine.objectContaining({ level: 2, xp: 30, xpToNext: 100 }));
    store.restoreProgress(10, 50);
    store.gainXp(50 + 150 + 20);
    expect(store.state()).toEqual(jasmine.objectContaining({ level: 12, xp: 20, xpToNext: 150 }));
    expect(store.gainXp(-1)).toBeFalse();
    expect(store.gainXp(1.5)).toBeFalse();
    expect(store.progress()).toEqual({ level: 12, xp: 20 });
  });

  it('records each level-up with the levels it went from and to, with a new id every time', () => {
    const store = new PlayerStore();
    store.gainXp(50);
    expect(store.lastLevelUp()).toBeNull();
    store.gainXp(250);
    expect(store.lastLevelUp()).toEqual({ id: 1, from: 1, to: 4 });
    store.gainXp(100);
    expect(store.lastLevelUp()).toEqual({ id: 2, from: 4, to: 5 });
  });

  it('stops at the highest level, where XP stays at 0 and the bar reads MAX (xpToNext 0)', () => {
    const store = new PlayerStore();
    store.restoreProgress(LEVEL_CONFIG.maxLevel - 1, 0);
    store.gainXp(10_000);
    expect(store.state()).toEqual(jasmine.objectContaining({ level: LEVEL_CONFIG.maxLevel, xp: 0, xpToNext: 0 }));
    store.gainXp(50);
    expect(store.state()).toEqual(jasmine.objectContaining({ level: LEVEL_CONFIG.maxLevel, xp: 0 }));
  });

  it('puts saved level and XP back made valid, keeping the current values for bad ones, without a level-up', () => {
    const store = new PlayerStore();
    store.restoreProgress(12, 40);
    expect(store.state()).toEqual(jasmine.objectContaining({ level: 12, xp: 40, xpToNext: 150 }));
    store.restoreProgress('x', -4);
    expect(store.state()).toEqual(jasmine.objectContaining({ level: 12, xp: 40 }));
    store.restoreProgress(2, 9999);
    expect(store.state()).toEqual(jasmine.objectContaining({ level: 2, xp: 99, xpToNext: 100 }));
    store.restoreProgress(999, 10);
    expect(store.state()).toEqual(jasmine.objectContaining({ level: LEVEL_CONFIG.maxLevel, xp: 0, xpToNext: 0 }));
    expect(store.lastLevelUp()).toBeNull();
  });

  it('unlocks by the player level, or opens everything in a mode that unlocks all (the demo farm)', () => {
    const store = new PlayerStore(mode(false));
    store.restoreProgress(3, 0);
    expect(store.unlockLevel()).toBe(3);
    expect(new PlayerStore().unlockLevel()).toBe(1);
    const demo = new PlayerStore(mode(true));
    expect(demo.unlockLevel()).toBe(LEVEL_CONFIG.maxLevel);
    expect(demo.state().level).toBe(1);
  });
});
