import { LIVESTOCK_CONFIG } from '../config/livestock.config';
import { LivestockResult, LivestockState } from '../model/livestock.types';
import { newState, stateWithPen, testContext, testLand } from '../testing/livestock-test-kit';
import {
  canPlacePen,
  penAlerts,
  penAllows,
  runLivestockAction,
} from './livestock-actions';

function ok(result: LivestockResult): Extract<LivestockResult, { ok: true }> {
  if (!result.ok) throw new Error(`expected ok, got ${result.error.code}`);
  return result;
}

function code(result: LivestockResult): string | null {
  return result.ok ? null : result.error.code;
}

describe('livestock-actions', () => {
  describe('building', () => {
    it('builds a pen on free grass for its price', () => {
      const result = ok(runLivestockAction(newState(), { kind: 'build', typeId: 'chicken_coop', x: 0, y: 0 }, testContext()));
      expect(result.cost).toBe(250);
      expect(result.state.pens).toEqual([jasmine.objectContaining({ id: 1, typeId: 'chicken_coop', x: 0, y: 0, level: 0, cleanliness: 100, animals: [] })]);
      expect(result.state.nextPenId).toBe(2);
    });

    it('refuses a pen off the map, on the crop land, the house lot, another pen or a tree, or above the level', () => {
      const tree = (x: number, y: number) => x === 17 && y === 1;
      const ctx = testContext({ land: testLand(tree) });
      const state = ok(runLivestockAction(newState(), { kind: 'build', typeId: 'chicken_coop', x: 0, y: 0 }, ctx)).state;
      expect(code(runLivestockAction(state, { kind: 'build', typeId: 'chicken_coop', x: 18, y: 0 }, ctx))).toBe('badPlace');
      expect(code(runLivestockAction(state, { kind: 'build', typeId: 'chicken_coop', x: -1, y: 0 }, ctx))).toBe('badPlace');
      expect(code(runLivestockAction(state, { kind: 'build', typeId: 'chicken_coop', x: 4, y: 4 }, ctx))).toBe('badPlace');
      expect(code(runLivestockAction(state, { kind: 'build', typeId: 'chicken_coop', x: 2, y: 2 }, ctx))).toBe('badPlace');
      expect(code(runLivestockAction(state, { kind: 'build', typeId: 'chicken_coop', x: 16, y: 0 }, ctx))).toBe('badPlace');
      expect(code(runLivestockAction(state, { kind: 'build', typeId: 'cow_barn', x: 0, y: 16 }, testContext({ level: 1 })))).toBe('level');
      expect(code(runLivestockAction(state, { kind: 'build', typeId: 'chicken_coop', x: 0, y: 16 }, testContext({ coins: 10 })))).toBe('coins');
      expect(canPlacePen(state, 'chicken_coop', 0, 16, ctx)).toBeTrue();
      expect(code(runLivestockAction(state, { kind: 'build', typeId: 'chicken_coop', x: 0, y: 16 }, testContext({ land: undefined })))).toBe('badPlace');
    });

    it('upgrades a pen for coins, up to its last level', () => {
      let state = stateWithPen('chicken_coop', null);
      const first = ok(runLivestockAction(state, { kind: 'upgrade', penId: 1 }, testContext()));
      expect(first.cost).toBe(300);
      state = ok(runLivestockAction(first.state, { kind: 'upgrade', penId: 1 }, testContext())).state;
      expect(state.pens[0].level).toBe(2);
      expect(code(runLivestockAction(state, { kind: 'upgrade', penId: 1 }, testContext()))).toBe('maxLevel');
      expect(code(runLivestockAction(stateWithPen('chicken_coop', null), { kind: 'upgrade', penId: 1 }, testContext({ coins: 5 })))).toBe('coins');
    });
  });

  describe('animals', () => {
    it('buys a young animal into a pen of its type', () => {
      const result = ok(runLivestockAction(stateWithPen('chicken_coop', null), { kind: 'buyAnimal', penId: 1, speciesId: 'chicken' }, testContext()));
      expect(result.cost).toBe(60);
      expect(result.state.pens[0].animals.length).toBe(1);
      expect(result.state.pens[0].animals[0]).toEqual(jasmine.objectContaining({ speciesId: 'chicken', growth: 0, hunger: 0 }));
    });

    it('refuses to buy into a pen of another type, a full pen, or above the level, and takes nothing', () => {
      const coop = stateWithPen('chicken_coop', 'chicken', 4);
      const before = structuredClone(coop);
      expect(code(runLivestockAction(coop, { kind: 'buyAnimal', penId: 1, speciesId: 'pig' }, testContext()))).toBe('wrongPen');
      expect(code(runLivestockAction(coop, { kind: 'buyAnimal', penId: 1, speciesId: 'chicken' }, testContext()))).toBe('full');
      expect(code(runLivestockAction(stateWithPen('cow_barn', null), { kind: 'buyAnimal', penId: 1, speciesId: 'cow' }, testContext({ level: 2 })))).toBe('level');
      expect(code(runLivestockAction(stateWithPen('chicken_coop', null), { kind: 'buyAnimal', penId: 1, speciesId: 'chicken' }, testContext({ coins: 1 })))).toBe('coins');
      expect(code(runLivestockAction(coop, { kind: 'buyAnimal', penId: 9, speciesId: 'chicken' }, testContext()))).toBe('unknownPen');
      expect(coop).toEqual(before);
    });

    it('sells one animal for its value, with XP once grown', () => {
      const state = stateWithPen('cow_barn', 'cow', 2);
      state.pens[0].animals[1].growth = 1;
      const young = ok(runLivestockAction(state, { kind: 'sellAnimal', penId: 1, animalId: 1 }, testContext()));
      const grown = ok(runLivestockAction(state, { kind: 'sellAnimal', penId: 1, animalId: 2 }, testContext()));
      expect(young.xp).toBe(0);
      expect(grown.xp).toBe(30);
      expect(grown.earned).toBeGreaterThan(young.earned);
      expect(grown.state.pens[0].animals.map((animal) => animal.id)).toEqual([1]);
    });
  });

  describe('care', () => {
    it('feeds every animal that will eat, one unit per head each', () => {
      const state = stateWithPen('cow_barn', 'cow', 2);
      state.pens[0].animals.forEach((animal) => (animal.hunger = 60));
      const result = ok(runLivestockAction(state, { kind: 'feed', penId: 1 }, testContext()));
      expect(result.state.pens[0].animals.every((animal) => animal.hunger === 0)).toBeTrue();
      expect(result.state.inventory['feed:hay']).toBe(10 - 2 * 3);
    });

    it('refuses to feed a pen where no animal will eat, or without enough feed', () => {
      const full = stateWithPen('cow_barn', 'cow', 2);
      expect(code(runLivestockAction(full, { kind: 'feed', penId: 1 }, testContext()))).toBe('notHungry');
      const hungry = stateWithPen('cow_barn', 'cow', 2);
      hungry.pens[0].animals.forEach((animal) => (animal.hunger = 60));
      hungry.inventory['feed:hay'] = 5;
      const short = runLivestockAction(hungry, { kind: 'feed', penId: 1 }, testContext());
      expect(short).toEqual({ ok: false, error: { code: 'noFeed', need: 1 } });
      expect(code(runLivestockAction(stateWithPen('cow_barn', null), { kind: 'feed', penId: 1 }, testContext()))).toBe('empty');
      expect(hungry.pens[0].animals[0].hunger).toBe(60);
    });

    it('cleans a dirty pen for its price, and refuses a clean one', () => {
      const state = stateWithPen('pig_pen', 'pig', 1);
      expect(code(runLivestockAction(state, { kind: 'clean', penId: 1 }, testContext()))).toBe('notDirty');
      state.pens[0].cleanliness = 30;
      const result = ok(runLivestockAction(state, { kind: 'clean', penId: 1 }, testContext()));
      expect(result.cost).toBe(LIVESTOCK_CONFIG.tuning.cleanCost);
      expect(result.state.pens[0].cleanliness).toBe(100);
      expect(code(runLivestockAction(state, { kind: 'clean', penId: 1 }, testContext({ coins: 0 })))).toBe('coins');
    });

    it('treats every sick animal with one unit of medicine each, or refuses', () => {
      const state = stateWithPen('chicken_coop', 'chicken', 3);
      expect(code(runLivestockAction(state, { kind: 'treat', penId: 1 }, testContext()))).toBe('notSick');
      state.pens[0].animals[0].sick = true;
      state.pens[0].animals[0].health = 40;
      state.pens[0].animals[1].sick = true;
      expect(runLivestockAction(state, { kind: 'treat', penId: 1 }, testContext())).toEqual({ ok: false, error: { code: 'noMedicine', need: 1 } });
      state.inventory['med:vet'] = 2;
      const result = ok(runLivestockAction(state, { kind: 'treat', penId: 1 }, testContext()));
      expect(result.state.pens[0].animals.some((animal) => animal.sick)).toBeFalse();
      expect(result.state.pens[0].animals[0].health).toBe(80);
      expect(result.state.inventory['med:vet']).toBeUndefined();
    });

    it('brings animals into the shelter and out again, one pen or all of them', () => {
      const state = stateWithPen('cow_barn', 'cow', 1);
      const inside = ok(runLivestockAction(state, { kind: 'shelter', penId: 1, sheltered: true }, testContext())).state;
      expect(inside.pens[0].sheltered).toBeTrue();
      expect(code(runLivestockAction(inside, { kind: 'shelter', penId: 1, sheltered: true }, testContext()))).toBe('nothing');
      expect(ok(runLivestockAction(inside, { kind: 'shelterAll', sheltered: false }, testContext())).state.pens[0].sheltered).toBeFalse();
      expect(code(runLivestockAction(inside, { kind: 'shelterAll', sheltered: true }, testContext()))).toBe('nothing');
    });
  });

  describe('collecting', () => {
    it('collects the products of a pen into the barn, with their XP', () => {
      const state = stateWithPen('chicken_coop', 'chicken', 1);
      state.pens[0].storage = { 'product:egg': 5 };
      const result = ok(runLivestockAction(state, { kind: 'collect', penId: 1 }, testContext()));
      expect(result.state.inventory['product:egg']).toBe(5);
      expect(result.state.pens[0].storage).toEqual({});
      expect(result.xp).toBe(5 * 2);
      expect(code(runLivestockAction(result.state, { kind: 'collect', penId: 1 }, testContext()))).toBe('nothing');
    });

    it('shears the sheep whose fleece is full', () => {
      const state = stateWithPen('sheep_pen', 'sheep', 2);
      state.pens[0].animals[0].growth = 1;
      state.pens[0].animals[0].product = 1;
      const result = ok(runLivestockAction(state, { kind: 'collect', penId: 1 }, testContext()));
      expect(result.state.inventory['product:wool']).toBe(2);
      expect(result.state.pens[0].animals[0].product).toBe(0);
    });

    it('sells the pigs that are grown and keeps the young ones', () => {
      const state = stateWithPen('pig_pen', 'pig', 2);
      state.pens[0].animals[0].growth = 1;
      const result = ok(runLivestockAction(state, { kind: 'collect', penId: 1 }, testContext()));
      expect(result.earned).toBeGreaterThan(0);
      expect(result.xp).toBe(25);
      expect(result.state.pens[0].animals.map((animal) => animal.id)).toEqual([2]);
    });
  });

  describe('the barn', () => {
    it('buys supplies in packs', () => {
      const result = ok(runLivestockAction(newState(), { kind: 'buySupply', supplyId: 'feed:grain', packs: 2 }, testContext()));
      expect(result.cost).toBe(40);
      expect(result.state.inventory['feed:grain']).toBe(20 + 20);
      expect(code(runLivestockAction(newState(), { kind: 'buySupply', supplyId: 'feed:grain', packs: 0 }, testContext()))).toBe('quantity');
      expect(code(runLivestockAction(newState(), { kind: 'buySupply', supplyId: 'feed:caviar', packs: 1 }, testContext()))).toBe('unknownSupply');
    });

    it('sells products for their price, one kind or all of them; feed is not sold', () => {
      const state: LivestockState = { ...newState(), inventory: { 'product:egg': 3, 'product:milk': 2, 'feed:hay': 4 } };
      expect(ok(runLivestockAction(state, { kind: 'sellProduct', itemId: 'product:egg', quantity: 2 }, testContext())).earned).toBe(24);
      expect(code(runLivestockAction(state, { kind: 'sellProduct', itemId: 'product:egg', quantity: 4 }, testContext()))).toBe('stock');
      expect(code(runLivestockAction(state, { kind: 'sellProduct', itemId: 'feed:hay', quantity: 1 }, testContext()))).toBe('unknownSupply');
      const all = ok(runLivestockAction(state, { kind: 'sellAllProducts' }, testContext()));
      expect(all.earned).toBe(3 * 12 + 2 * 55);
      expect(all.state.inventory).toEqual({ 'feed:hay': 4 });
    });

    it('makes feed from crops of the farm inventory, and refuses without enough of the crop', () => {
      const crops = (itemId: string) => (itemId === 'rice' ? 5 : 0);
      const result = ok(runLivestockAction(newState(), { kind: 'makeFeed', recipeId: 'grain', cropItemId: 'rice', batches: 2 }, testContext({ crops })));
      expect(result.crops).toEqual({ rice: 4 });
      expect(result.state.inventory['feed:grain']).toBe(20 + 12);
      expect(runLivestockAction(newState(), { kind: 'makeFeed', recipeId: 'grain', cropItemId: 'rice', batches: 3 }, testContext({ crops }))).toEqual({ ok: false, error: { code: 'noCrop', need: 1 } });
      expect(code(runLivestockAction(newState(), { kind: 'makeFeed', recipeId: 'grain', cropItemId: 'apple', batches: 1 }, testContext({ crops })))).toBe('noCrop');
      expect(code(runLivestockAction(newState(), { kind: 'makeFeed', recipeId: 'caviar', cropItemId: 'rice', batches: 1 }, testContext({ crops })))).toBe('unknownRecipe');
    });
  });

  describe('what a pen shows', () => {
    it('offers an action the pen allows even when the wallet or the barn is short, and not otherwise', () => {
      const state = stateWithPen('chicken_coop', 'chicken', 2);
      state.inventory = {};
      const ctx = testContext({ coins: 0 });
      expect(penAllows(state, 1, 'buy', ctx)).toBeTrue();
      expect(penAllows(state, 1, 'feed', ctx)).toBeFalse();
      expect(penAllows(state, 1, 'clean', ctx)).toBeFalse();
      expect(penAllows(state, 1, 'treat', ctx)).toBeFalse();
      expect(penAllows(state, 1, 'collect', ctx)).toBeFalse();
      state.pens[0].animals[0].hunger = 30;
      state.pens[0].animals[0].sick = true;
      state.pens[0].cleanliness = 50;
      state.pens[0].storage = { 'product:egg': 1 };
      for (const action of ['feed', 'clean', 'treat', 'collect'] as const) expect(penAllows(state, 1, action, ctx)).withContext(action).toBeTrue();
      expect(penAllows(state, 7, 'feed', ctx)).toBeFalse();
    });

    it('shows sick, hungry, dirty and ready on its sign, in that order', () => {
      const state = stateWithPen('chicken_coop', 'chicken', 2);
      expect(penAlerts(state.pens[0], testContext())).toEqual([]);
      state.pens[0].animals[0].sick = true;
      state.pens[0].animals[1].hunger = 70;
      state.pens[0].cleanliness = 10;
      state.pens[0].storage = { 'product:egg': 1 };
      expect(penAlerts(state.pens[0], testContext())).toEqual(['sick', 'hungry', 'dirty', 'ready']);
    });
  });
});
