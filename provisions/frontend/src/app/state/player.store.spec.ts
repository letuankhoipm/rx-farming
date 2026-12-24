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
});
