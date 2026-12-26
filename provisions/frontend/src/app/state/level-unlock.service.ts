import { Inject, Injectable } from '@angular/core';
import { buildShopItems } from '@modules/shop/shop-catalog.func';
import { DemoFarm } from '@modules/farm/views/maps/garden/demo-farm';
import { LevelUnlock, unlocksBetween } from '@player/index';
import { AquacultureStore } from './aquaculture.store';
import { FARM } from './farm.token';
import { LivestockStore } from './livestock.store';
import { SeaFarmStore } from './sea-farm.store';

/**
 * Everything that needs a level, read from the content of each part of the game (RXF-019): seeds (the shop's unlock
 * level, else the crop's `requiredFarmingLevel`), pens, animals, Sea Bay species and the regions of the world map. A new
 * crop, pen or species is listed with no code change.
 */
@Injectable()
export class LevelUnlockService {
  private _all: readonly LevelUnlock[] | null = null;

  constructor(
    @Inject(FARM) private readonly _farm: DemoFarm,
    private readonly _livestock: LivestockStore,
    private readonly _sea: SeaFarmStore,
    private readonly _world: AquacultureStore,
  ) {}

  /** What opens above level `from` up to level `to`, lowest level first. */
  public between(from: number, to: number): LevelUnlock[] {
    return unlocksBetween(this.all(), from, to);
  }

  /** Every unlock, read once: the content does not change while a game runs. */
  public all(): readonly LevelUnlock[] {
    return (this._all ??= this._read());
  }

  private _read(): LevelUnlock[] {
    const seeds = buildShopItems(this._farm.registry, 0)
      .filter((item) => item.tab === 'seeds' && item.unlockLevel !== undefined)
      .map((item): LevelUnlock => ({ kind: 'seed', id: item.id, name: item.name, level: item.unlockLevel! }));
    const pens = this._livestock.config.pens.map((pen): LevelUnlock => ({ kind: 'pen', id: pen.id, name: pen.name, level: pen.unlockLevel }));
    const animals = this._livestock.factory.catalog
      .all()
      .map((species): LevelUnlock => ({ kind: 'animal', id: species.id, name: species.name, level: species.unlockLevel }));
    const seafood = this._sea.factory.catalog
      .all()
      .map((species): LevelUnlock => ({ kind: 'seafood', id: species.id, name: species.name, level: species.unlockLevel }));
    const regions = this._world.config.regions
      .filter((region) => region.unlock !== null)
      .map((region): LevelUnlock => ({ kind: 'region', id: region.id, name: region.name, level: region.unlock!.level }));
    return [...seeds, ...pens, ...animals, ...seafood, ...regions];
  }
}
