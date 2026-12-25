import { LIVESTOCK_CONFIG } from '../config/livestock.config';
import { LivestockResult, LivestockState } from '../model/livestock.types';
import { newState, stateWithPen, testContext, testLand } from '../testing/livestock-test-kit';
import {
  buildPen,
  buyAnimal,
  buySupply,
  canPlacePen,
  cleanPen,
  collectPen,
  feedPen,
  makeFeed,
  penAlerts,
  penAllows,
  sellAllProducts,
  sellAnimal,
  sellProduct,
  setShelter,
  shelterAll,
  treatPen,
  upgradePen,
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
      const result = ok(buildPen(newState(), 'chicken_coop', 0, 0, testContext()));
      expect(result.cost).toBe(250);
      expect(result.state.pens).toEqual([jasmine.objectContaining({ id: 1, typeId: 'chicken_coop', x: 0, y: 0, level: 0, cleanliness: 100, animals: [] })]);
      expect(result.state.nextPenId).toBe(2);
    });

    it('refuses a pen off the map, on the crop land, the house lot, another pen or a tree, or above the level', () => {
      const tree = (x: number, y: number) => x === 17 && y === 1;
      const ctx = testContext({ land: testLand(tree) });
      const state = ok(buildPen(newState(), 'chicken_coop', 0, 0, ctx)).state;
      expect(code(buildPen(state, 'chicken_coop', 18, 0, ctx))).toBe('badPlace');
      expect(code(buildPen(state, 'chicken_coop', -1, 0, ctx))).toBe('badPlace');
      expect(code(buildPen(state, 'chicken_coop', 4, 4, ctx))).toBe('badPlace');
      expect(code(buildPen(state, 'chicken_coop', 2, 2, ctx))).toBe('badPlace');
      expect(code(buildPen(state, 'chicken_coop', 16, 0, ctx))).toBe('badPlace');
      expect(code(buildPen(state, 'cow_barn', 0, 16, testContext({ level: 1 })))).toBe('level');
      expect(code(buildPen(state, 'chicken_coop', 0, 16, testContext({ coins: 10 })))).toBe('coins');
      expect(canPlacePen(state, 'chicken_coop', 0, 16, ctx)).toBeTrue();
      expect(code(buildPen(state, 'chicken_coop', 0, 16, testContext({ land: undefined })))).toBe('badPlace');
    });

    it('upgrades a pen for coins, up to its last level', () => {
      let state = stateWithPen('chicken_coop', null);
      const first = ok(upgradePen(state, 1, testContext()));
      expect(first.cost).toBe(300);
      state = ok(upgradePen(first.state, 1, testContext())).state;
      expect(state.pens[0].level).toBe(2);
      expect(code(upgradePen(state, 1, testContext()))).toBe('maxLevel');
      expect(code(upgradePen(stateWithPen('chicken_coop', null), 1, testContext({ coins: 5 })))).toBe('coins');
    });
  });

  describe('animals', () => {
    it('buys a young animal into a pen of its type', () => {
      const result = ok(buyAnimal(stateWithPen('chicken_coop', null), 1, 'chicken', testContext()));
      expect(result.cost).toBe(60);
      expect(result.state.pens[0].animals.length).toBe(1);
      expect(result.state.pens[0].animals[0]).toEqual(jasmine.objectContaining({ speciesId: 'chicken', growth: 0, hunger: 0 }));
    });

    it('refuses to buy into a pen of another type, a full pen, or above the level, and takes nothing', () => {
      const coop = stateWithPen('chicken_coop', 'chicken', 4);
      const before = structuredClone(coop);
      expect(code(buyAnimal(coop, 1, 'pig', testContext()))).toBe('wrongPen');
      expect(code(buyAnimal(coop, 1, 'chicken', testContext()))).toBe('full');
      expect(code(buyAnimal(stateWithPen('cow_barn', null), 1, 'cow', testContext({ level: 2 })))).toBe('level');
      expect(code(buyAnimal(stateWithPen('chicken_coop', null), 1, 'chicken', testContext({ coins: 1 })))).toBe('coins');
      expect(code(buyAnimal(coop, 9, 'chicken', testContext()))).toBe('unknownPen');
      expect(coop).toEqual(before);
    });

    it('sells one animal for its value, with XP once grown', () => {
      const state = stateWithPen('cow_barn', 'cow', 2);
      state.pens[0].animals[1].growth = 1;
      const young = ok(sellAnimal(state, 1, 1, testContext()));
      const grown = ok(sellAnimal(state, 1, 2, testContext()));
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
      const result = ok(feedPen(state, 1, testContext()));
      expect(result.state.pens[0].animals.every((animal) => animal.hunger === 0)).toBeTrue();
      expect(result.state.inventory['feed:hay']).toBe(10 - 2 * 3);
    });

    it('refuses to feed a pen where no animal will eat, or without enough feed', () => {
      const full = stateWithPen('cow_barn', 'cow', 2);
      expect(code(feedPen(full, 1, testContext()))).toBe('notHungry');
      const hungry = stateWithPen('cow_barn', 'cow', 2);
      hungry.pens[0].animals.forEach((animal) => (animal.hunger = 60));
      hungry.inventory['feed:hay'] = 5;
      const short = feedPen(hungry, 1, testContext());
      expect(short).toEqual({ ok: false, error: { code: 'noFeed', need: 1 } });
      expect(code(feedPen(stateWithPen('cow_barn', null), 1, testContext()))).toBe('empty');
      expect(hungry.pens[0].animals[0].hunger).toBe(60);
    });

    it('cleans a dirty pen for its price, and refuses a clean one', () => {
      const state = stateWithPen('pig_pen', 'pig', 1);
      expect(code(cleanPen(state, 1, testContext()))).toBe('notDirty');
      state.pens[0].cleanliness = 30;
      const result = ok(cleanPen(state, 1, testContext()));
      expect(result.cost).toBe(LIVESTOCK_CONFIG.tuning.cleanCost);
      expect(result.state.pens[0].cleanliness).toBe(100);
      expect(code(cleanPen(state, 1, testContext({ coins: 0 })))).toBe('coins');
    });

    it('treats every sick animal with one unit of medicine each, or refuses', () => {
      const state = stateWithPen('chicken_coop', 'chicken', 3);
      expect(code(treatPen(state, 1, testContext()))).toBe('notSick');
      state.pens[0].animals[0].sick = true;
      state.pens[0].animals[0].health = 40;
      state.pens[0].animals[1].sick = true;
      expect(treatPen(state, 1, testContext())).toEqual({ ok: false, error: { code: 'noMedicine', need: 1 } });
      state.inventory['med:vet'] = 2;
      const result = ok(treatPen(state, 1, testContext()));
      expect(result.state.pens[0].animals.some((animal) => animal.sick)).toBeFalse();
      expect(result.state.pens[0].animals[0].health).toBe(80);
      expect(result.state.inventory['med:vet']).toBeUndefined();
    });

    it('brings animals into the shelter and out again, one pen or all of them', () => {
      const state = stateWithPen('cow_barn', 'cow', 1);
      const inside = ok(setShelter(state, 1, true)).state;
      expect(inside.pens[0].sheltered).toBeTrue();
      expect(code(setShelter(inside, 1, true))).toBe('nothing');
      expect(ok(shelterAll(inside, false)).state.pens[0].sheltered).toBeFalse();
      expect(code(shelterAll(inside, true))).toBe('nothing');
    });
  });

  describe('collecting', () => {
    it('collects the products of a pen into the barn, with their XP', () => {
      const state = stateWithPen('chicken_coop', 'chicken', 1);
      state.pens[0].storage = { 'product:egg': 5 };
      const result = ok(collectPen(state, 1, testContext()));
      expect(result.state.inventory['product:egg']).toBe(5);
      expect(result.state.pens[0].storage).toEqual({});
      expect(result.xp).toBe(5 * 2);
      expect(code(collectPen(result.state, 1, testContext()))).toBe('nothing');
    });

    it('shears the sheep whose fleece is full', () => {
      const state = stateWithPen('sheep_pen', 'sheep', 2);
      state.pens[0].animals[0].growth = 1;
      state.pens[0].animals[0].product = 1;
      const result = ok(collectPen(state, 1, testContext()));
      expect(result.state.inventory['product:wool']).toBe(2);
      expect(result.state.pens[0].animals[0].product).toBe(0);
    });

    it('sells the pigs that are grown and keeps the young ones', () => {
      const state = stateWithPen('pig_pen', 'pig', 2);
      state.pens[0].animals[0].growth = 1;
      const result = ok(collectPen(state, 1, testContext()));
      expect(result.earned).toBeGreaterThan(0);
      expect(result.xp).toBe(25);
      expect(result.state.pens[0].animals.map((animal) => animal.id)).toEqual([2]);
    });
  });

  describe('the barn', () => {
    it('buys supplies in packs', () => {
      const result = ok(buySupply(newState(), 'feed:grain', 2, testContext()));
      expect(result.cost).toBe(40);
      expect(result.state.inventory['feed:grain']).toBe(20 + 20);
      expect(code(buySupply(newState(), 'feed:grain', 0, testContext()))).toBe('quantity');
      expect(code(buySupply(newState(), 'feed:caviar', 1, testContext()))).toBe('unknownSupply');
    });

    it('sells products for their price, one kind or all of them; feed is not sold', () => {
      const state: LivestockState = { ...newState(), inventory: { 'product:egg': 3, 'product:milk': 2, 'feed:hay': 4 } };
      expect(ok(sellProduct(state, 'product:egg', 2, testContext())).earned).toBe(24);
      expect(code(sellProduct(state, 'product:egg', 4, testContext()))).toBe('stock');
      expect(code(sellProduct(state, 'feed:hay', 1, testContext()))).toBe('unknownSupply');
      const all = ok(sellAllProducts(state, testContext()));
      expect(all.earned).toBe(3 * 12 + 2 * 55);
      expect(all.state.inventory).toEqual({ 'feed:hay': 4 });
    });

    it('makes feed from crops of the farm inventory, and refuses without enough of the crop', () => {
      const crops = (itemId: string) => (itemId === 'rice' ? 5 : 0);
      const result = ok(makeFeed(newState(), 'grain', 'rice', 2, testContext({ crops })));
      expect(result.crops).toEqual({ rice: 4 });
      expect(result.state.inventory['feed:grain']).toBe(20 + 12);
      expect(makeFeed(newState(), 'grain', 'rice', 3, testContext({ crops }))).toEqual({ ok: false, error: { code: 'noCrop', need: 1 } });
      expect(code(makeFeed(newState(), 'grain', 'apple', 1, testContext({ crops })))).toBe('noCrop');
      expect(code(makeFeed(newState(), 'caviar', 'rice', 1, testContext({ crops })))).toBe('unknownRecipe');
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
