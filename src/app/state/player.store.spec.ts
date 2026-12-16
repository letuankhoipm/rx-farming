import { PlayerStore } from './player.store';

describe('PlayerStore', () => {
  it('changes only the given fields', () => {
    const store = new PlayerStore();
    const before = store.state();
    store.update({ gold: before.gold + 1 });
    expect(store.state()).toEqual({ ...before, gold: before.gold + 1 });
  });
});
