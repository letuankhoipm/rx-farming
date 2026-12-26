import { LevelUnlock, unlocksBetween } from './level-unlocks';

const unlock = (id: string, level: number): LevelUnlock => ({ kind: 'seed', id, name: { en: id, vi: id }, level });

describe('unlocksBetween', () => {
  const all = [unlock('pear', 4), unlock('apple', 2), unlock('cow', 4), unlock('corn', 1), unlock('reef', 10)];

  it('lists what opens above the old level up to the new one, lowest level first, keeping the order within a level', () => {
    expect(unlocksBetween(all, 1, 4).map((u) => u.id)).toEqual(['apple', 'pear', 'cow']);
  });

  it('leaves out what was open already and what needs a higher level', () => {
    expect(unlocksBetween(all, 2, 3)).toEqual([]);
    expect(unlocksBetween(all, 4, 9)).toEqual([]);
  });

  it('lists nothing when the new level is not above the old one', () => {
    expect(unlocksBetween(all, 4, 4)).toEqual([]);
    expect(unlocksBetween(all, 10, 2)).toEqual([]);
  });
});
