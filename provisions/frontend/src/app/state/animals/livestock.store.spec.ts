import { TestBed } from '@angular/core/testing';
import { firstBlocks, GameMapConfig } from '@farming/index';
import { LivestockState } from '@livestock/index';
import { AQUA_CLOCK, AQUA_SEED } from './aquaculture.store';
import { FARM } from '../farm/farm.token';
import { GAME_MODE } from '../game-mode';
import { GAME_STATE_PROVIDERS } from '../index';
import { InventoryStore } from '../player/inventory.store';
import { LivestockStore } from './livestock.store';
import { PlayerStore } from '../player/player.store';

const MINUTE = 60_000;
const T0 = 1_700_000_000_000;

/** Crop land in the middle of the world, with grass around it for the pens. */
const ORIGIN = { x: 20, y: 6 };

const PEN_MAP: GameMapConfig = {
  worldCols: 40,
  worldRows: 30,
  playableCols: 16,
  playableRows: 16,
  blockSize: 8,
  pathWidth: 0,
  playableOrigin: ORIGIN,
  starterBlocks: firstBlocks(4, 2, 2),
};

describe('LivestockStore', () => {
  let now: number;
  let store: LivestockStore;
  let player: PlayerStore;

  function game(): LivestockStore {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        ...GAME_STATE_PROVIDERS,
        { provide: GAME_MODE, useValue: { id: 'demo-farm', map: PEN_MAP, saveKey: null, devTools: false } },
        { provide: AQUA_CLOCK, useValue: () => now },
        { provide: AQUA_SEED, useValue: () => 7 },
      ],
    });
    player = TestBed.inject(PlayerStore);
    player.update({ level: 99, xp: 0, xpToNext: 100_000, silver: 1_000_000 });
    return TestBed.inject(LivestockStore);
  }

  /** The first tile, row by row, where a pen of `typeId` may stand. */
  function freeSpot(typeId: string): { x: number; y: number } {
    for (let y = 0; y < PEN_MAP.worldRows; y++) {
      for (let x = 0; x < PEN_MAP.worldCols; x++) if (store.canPlace(typeId, x, y)) return { x, y };
    }
    throw new Error(`no room for ${typeId}`);
  }

  function build(typeId: string): number {
    const spot = freeSpot(typeId);
    expect(store.run({ kind: 'build', typeId, x: spot.x, y: spot.y }).ok).withContext(typeId).toBeTrue();
    return store.penAt(spot.x, spot.y)!.pen.id;
  }

  /** Looks after a pen the way a player would, a minute at a time; stops when `done` says so. */
  function tend(penId: number, done: () => boolean, maxMinutes = 600): void {
    for (let minute = 0; minute < maxMinutes && !done(); minute++) {
      now += MINUTE;
      store.tick();
      const pen = store.pen(penId);
      if (!pen) return;
      if (pen.allows.treat) {
        if ((store.state().inventory['med:vet'] ?? 0) === 0) expect(store.run({ kind: 'buySupply', supplyId: 'med:vet', packs: 1 }).ok).toBeTrue();
        expect(store.run({ kind: 'treat', penId }).ok).toBeTrue();
      }
      if (pen.allows.feed) {
        for (const need of pen.feed) if (need.owned < need.units) expect(store.run({ kind: 'buySupply', supplyId: need.supply.id, packs: 2 }).ok).toBeTrue();
        expect(store.run({ kind: 'feed', penId }).ok).toBeTrue();
      }
      if (pen.allows.clean) expect(store.run({ kind: 'clean', penId }).ok).toBeTrue();
    }
  }

  beforeEach(() => {
    now = T0;
    store = game();
  });

  afterEach(() => store.stop());

  it('lists its pens, then its animals, as level unlocks', () => {
    const kinds = store.levelUnlocks().map((unlock) => `${unlock.kind}:${unlock.id}@${unlock.level}`);
    expect(kinds).toEqual([
      ...store.config.pens.map((pen) => `pen:${pen.id}@${pen.unlockLevel}`),
      ...store.factory.allSpecies().map((species) => `animal:${species.id}@${species.unlockLevel}`),
    ]);
  });

  it('builds pens only on the grass around the crop land, never on it', () => {
    const farm = TestBed.inject(FARM);
    const inside = { x: ORIGIN.x + 2, y: ORIGIN.y + 2 };
    expect(store.canPlace('chicken_coop', inside.x, inside.y)).toBeFalse();
    const result = store.run({ kind: 'build', typeId: 'chicken_coop', x: inside.x, y: inside.y });
    expect(result.ok).toBeFalse();
    const penId = build('chicken_coop');
    const pen = store.pen(penId)!.pen;
    expect(farm.blocks.tileAccess(pen.x, pen.y)).toBe('locked');
    // No ornamental tree may go on a pen.
    expect(farm.grid.isPlaceable(pen.x, pen.y)).toBeFalse();
    expect(store.penSource.isPenTile(pen.x, pen.y)).toBeTrue();
  });

  it('pays with the player coins, and a refused action takes nothing and changes nothing', () => {
    const before = player.state().silver;
    const penId = build('chicken_coop');
    const type = store.penType('chicken_coop')!;
    expect(player.state().silver).toBe(before - type.buildCost);

    expect(store.run({ kind: 'buyAnimal', penId, speciesId: 'chicken' }).ok).toBeTrue();
    expect(player.state().silver).toBe(before - type.buildCost - 60);

    player.update({ silver: 10 });
    const state = store.state();
    const revision = store.revision();
    const refused = store.run({ kind: 'buyAnimal', penId, speciesId: 'chicken' });
    expect(refused.ok).toBeFalse();
    if (!refused.ok) expect(refused.error.code).toBe('coins');
    expect(player.state().silver).toBe(10);
    expect(store.state()).toBe(state);
    expect(store.revision()).toBe(revision);

    // A cow does not go into a coop.
    player.update({ silver: 1_000_000 });
    const wrong = store.run({ kind: 'buyAnimal', penId, speciesId: 'cow' });
    expect(wrong.ok).toBeFalse();
    if (!wrong.ok) expect(wrong.error.code).toBe('wrongPen');
  });

  it('runs the full cycle of every species, from purchase to sale', () => {
    for (const species of store.factory.allSpecies()) {
      const penId = build(species.pen);
      expect(store.run({ kind: 'buyAnimal', penId, speciesId: species.id }).ok).withContext(species.id).toBeTrue();
      const startCoins = player.state().silver;

      if (species.product) {
        const itemId = species.product.itemId;
        tend(penId, () => (store.pen(penId)?.allows.collect ?? false) && store.pen(penId)!.animals.every((animal) => animal.grown));
        expect(store.pen(penId)!.animals[0].grown).withContext(species.id).toBeTrue();
        expect(store.run({ kind: 'collect', penId }).ok).withContext(species.id).toBeTrue();
        const collected = store.state().inventory[itemId] ?? 0;
        expect(collected).withContext(`${species.id} product`).toBeGreaterThan(0);
        expect(store.run({ kind: 'sellProduct', itemId, quantity: collected }).ok).toBeTrue();
        expect(store.state().inventory[itemId] ?? 0).toBe(0);
        const animalId = store.pen(penId)!.animals[0].animal.id;
        expect(store.run({ kind: 'sellAnimal', penId, animalId }).ok).withContext(species.id).toBeTrue();
      } else {
        // Raised for meat: Collect sells it once it is grown.
        tend(penId, () => store.pen(penId)?.animals[0]?.grown ?? false);
        expect(store.pen(penId)!.allows.collect).withContext(species.id).toBeTrue();
        expect(store.run({ kind: 'collect', penId }).ok).toBeTrue();
      }
      expect(store.pen(penId)!.pen.animals.length).withContext(species.id).toBe(0);
      expect(player.state().silver).withContext(`${species.id} earned more than its care cost`).toBeGreaterThan(startCoins);
    }
  });

  it('makes feed at the feed mill from crops of the farm inventory', () => {
    const inventory = TestBed.inject(InventoryStore);
    inventory.add('rice', 4);
    const grain = store.state().inventory['feed:grain'] ?? 0;
    expect(store.run({ kind: 'makeFeed', recipeId: 'grain', cropItemId: 'rice', batches: 1 }).ok).toBeTrue();
    expect(inventory.count('rice')).toBe(2);
    expect(store.state().inventory['feed:grain']).toBeGreaterThan(grain);
  });

  it('keeps pens, animals, products and the barn after a restart, with the time the game was closed', () => {
    const penId = build('chicken_coop');
    expect(store.run({ kind: 'buyAnimal', penId, speciesId: 'chicken' }).ok).toBeTrue();
    tend(penId, () => store.pen(penId)?.animals[0]?.grown ?? false);
    expect(store.run({ kind: 'buySupply', supplyId: 'feed:grain', packs: 3 }).ok).toBeTrue();
    const saved = JSON.parse(JSON.stringify(store.toSave())) as LivestockState;
    const storedBefore = store.pen(penId)!.storageUsed;
    const barn = { ...store.state().inventory };
    store.stop();

    // Closed for a few minutes: the hen lays while nobody watches.
    now += 4 * MINUTE;
    store = game();
    expect(store.restore(saved)).toBeTrue();
    const pen = store.pen(penId)!;
    expect(pen.pen.animals.length).toBe(1);
    expect(pen.animals[0].grown).toBeTrue();
    expect(pen.storageUsed).toBeGreaterThan(storedBefore);
    expect(store.state().inventory['feed:grain']).toBe(barn['feed:grain']);
    expect(store.state().updatedAt).toBe(now - (now % 10_000));
  });

  it('repairs a broken save instead of failing', () => {
    expect(store.restore({ version: 1, pens: [{ id: 1, typeId: 'castle', x: -4, y: 0 }], inventory: { 'feed:grain': -5, gold: 3 } })).toBeTrue();
    expect(store.state().pens).toEqual([]);
    expect(store.state().inventory['feed:grain'] ?? 0).toBe(0);
    expect(store.restore('nonsense')).toBeFalse();
  });

  it('tells the map when a pen changes, and only then', () => {
    let calls = 0;
    const off = store.penSource.onChange(() => calls++);
    build('pig_pen');
    expect(calls).toBe(1);
    expect(store.penSource.pens().length).toBe(1);
    store.tick();
    expect(calls).toBe(1);
    off();
  });
});
