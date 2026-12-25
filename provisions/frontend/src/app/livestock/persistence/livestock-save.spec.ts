import { AnimalFactory } from '../animals/animal-factory';
import { LIVESTOCK_CONFIG } from '../config/livestock.config';
import { stateWithPen, T0 } from '../testing/livestock-test-kit';
import { repairLivestockState } from './livestock-save';

const repair = (data: unknown, map?: { cols: number; rows: number }) => repairLivestockState(data, LIVESTOCK_CONFIG, AnimalFactory.default, T0, 3, map);

describe('livestock-save', () => {
  it('keeps a good save as it is', () => {
    const state = stateWithPen('chicken_coop', 'chicken', 2);
    state.pens[0].storage = { 'product:egg': 3 };
    expect(repair(JSON.parse(JSON.stringify(state)))).toEqual(state);
  });

  it('starts a new game from anything that is not a save', () => {
    for (const data of [null, 42, 'x', [], { version: 99 }]) expect(repair(data).pens).withContext(JSON.stringify(data)).toEqual([]);
  });

  it('repairs a save with unknown pens or species, bad numbers and overlapping pens', () => {
    const good = stateWithPen('chicken_coop', 'chicken', 2);
    const data = {
      ...good,
      seed: 'x',
      nextAnimalId: 1,
      inventory: { 'feed:grain': 3, 'product:egg': -2, 'product:caviar': 4 },
      pens: [
        {
          ...good.pens[0],
          level: 9,
          cleanliness: 500,
          storage: { 'product:egg': 999 },
          animals: [
            { ...good.pens[0].animals[0], growth: 4, hunger: -3, happiness: 'x' },
            { ...good.pens[0].animals[1], speciesId: 'pig' },
            { ...good.pens[0].animals[1], speciesId: 'dragon', id: 7 },
            'nonsense',
          ],
        },
        { ...good.pens[0], id: 2, x: 1, y: 1 },
        { ...good.pens[0], id: 3, typeId: 'castle', x: 10 },
        { ...good.pens[0], id: 4, x: 99, y: 99 },
        { ...good.pens[0], id: 5, x: 10, y: 0, animals: [] },
      ],
    };
    const state = repair(data, { cols: 20, rows: 20 });
    expect(state.pens.map((pen) => pen.id)).toEqual([1, 5]);
    const pen = state.pens[0];
    expect(pen.level).toBe(2);
    expect(pen.cleanliness).toBe(100);
    expect(pen.storage['product:egg']).toBe(LIVESTOCK_CONFIG.pens[0].levels[2].storage);
    expect(pen.animals.length).toBe(1);
    expect(pen.animals[0]).toEqual(jasmine.objectContaining({ growth: 1, hunger: 0, happiness: 80 }));
    expect(state.inventory).toEqual({ 'feed:grain': 3 });
    expect(state.seed).toBe(3);
    expect(state.nextAnimalId).toBe(2);
    expect(state.nextPenId).toBe(6);
  });

  it('restarts the clock of a save from the future now', () => {
    const state = stateWithPen('chicken_coop', null);
    expect(repair({ ...state, updatedAt: T0 + 10 ** 9 }).updatedAt).toBe(T0);
  });
});
