import { ChangeDetectionStrategy, Component, EventEmitter, Inject, Output, signal, WritableSignal } from '@angular/core';
import { firstBlocks, GameMapConfig, PlotBlock, resolveMapLayout, TileAccess } from '@farming/index';
import { DemoFarm } from '@modules/farm/views/maps/garden/demo-farm';
import { removeKey, writeJson } from '@settings/safe-storage';
import { I18nService, TranslationKey } from '@settings/index';
import { DevToolsStore, FARM, FarmSaveService, FarmUiStore, LandStore, PlayerStore } from '@state/index';
import { GAME_STORAGE_KEYS } from '../../game-core/game-modes.config';
import { DemoFarmReloader } from '../demo-farm-reloader';
import { DEV_GIFTS, DEV_TOOLS_KEY } from '../demo-farm.config';

/** The map parameters the tools can change; the playable area stays centred. */
export interface MapDraft {
  worldCols: number;
  worldRows: number;
  playableCols: number;
  playableRows: number;
  blockSize: number;
  starterBlocks: number;
}

export const MAP_FIELDS: readonly { key: keyof MapDraft; labelKey: TranslationKey; max: number }[] = [
  { key: 'worldCols', labelKey: 'dev.map.worldCols', max: 256 },
  { key: 'worldRows', labelKey: 'dev.map.worldRows', max: 256 },
  { key: 'playableCols', labelKey: 'dev.map.playableCols', max: 256 },
  { key: 'playableRows', labelKey: 'dev.map.playableRows', max: 256 },
  { key: 'blockSize', labelKey: 'dev.map.blockSize', max: 64 },
  { key: 'starterBlocks', labelKey: 'dev.map.starterBlocks', max: 256 },
];

/** The config a draft stands for: the starter blocks are the first ones, row by row. */
export function mapConfigOf(draft: MapDraft): GameMapConfig {
  const base: GameMapConfig = { ...draft, playableOrigin: 'center', starterBlocks: [] };
  const { blockCols, blockRows } = resolveMapLayout(base);
  return { ...base, starterBlocks: firstBlocks(draft.starterBlocks, blockCols, blockRows) };
}

/**
 * Debug tools of the demo farm: tile grid, FPS, the tile under the pointer, the blocks of land, test items, the map and a
 * reset. A dev panel, so it changes the game through the stores itself instead of only showing inputs.
 */
@Component({
  selector: 'app-dev-toolbar',
  templateUrl: './dev-toolbar.component.html',
  styleUrls: ['./dev-toolbar.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class DevToolbarComponent {
  @Output() closed = new EventEmitter<void>();

  public readonly gifts = DEV_GIFTS;
  public readonly toggleKey = DEV_TOOLS_KEY.label;
  public readonly mapFields = MAP_FIELDS;
  /** The map form, as typed; nothing changes before "Apply". */
  public readonly draft: WritableSignal<MapDraft>;

  constructor(
    public readonly dev: DevToolsStore,
    public readonly land: LandStore,
    public readonly i18n: I18nService,
    @Inject(FARM) private readonly _farm: DemoFarm,
    private readonly _player: PlayerStore,
    private readonly _save: FarmSaveService,
    private readonly _ui: FarmUiStore,
    private readonly _reloader: DemoFarmReloader,
  ) {
    const { worldCols, worldRows, playable, blockSize, starterBlocks } = _farm.blocks.layout;
    this.draft = signal<MapDraft>({ worldCols, worldRows, playableCols: playable.cols, playableRows: playable.rows, blockSize, starterBlocks: starterBlocks.length });
  }

  /** The tile under the pointer as text, with whether it can be used. */
  public hoverText(): string {
    const tile = this.dev.hoverTile();
    if (!tile) return this.i18n.t('dev.hoverNone');
    const access: TileAccess = this.land.tileAccess(tile.x, tile.y);
    return this.i18n.t('dev.hoverTile', { x: tile.x, y: tile.y, access: this.i18n.t(`dev.access.${access}`) });
  }

  public toggleBlock(block: Readonly<PlotBlock>): void {
    if (block.status === 'unlocked') {
      const result = this.land.lock(block.id);
      if (!result.ok && result.reason === 'BLOCK_NOT_EMPTY') this._ui.showNotice(this.i18n.t('dev.lockRefused'));
    } else {
      this.land.unlock(block.id);
    }
  }

  public giveSeeds(): void {
    for (const crop of this._farm.registry.all()) this._farm.inventory.add(crop.seedItemId, DEV_GIFTS.seeds);
  }

  public giveProduce(): void {
    for (const crop of this._farm.registry.all()) this._farm.inventory.add(crop.harvestItemId, DEV_GIFTS.produce);
  }

  public giveMoney(): void {
    this._player.update({ silver: this._player.state().silver + DEV_GIFTS.silver });
  }

  public setDraft(key: keyof MapDraft, value: number): void {
    if (Number.isFinite(value)) this.draft.update((draft) => ({ ...draft, [key]: Math.floor(value) }));
  }

  /** Keeps the new map for the demo farm only, then starts it again on that map with a new save. */
  public applyMap(): void {
    writeJson(GAME_STORAGE_KEYS.demoMap, mapConfigOf(this.draft()));
    this._restart();
  }

  /** Back to the map of the player's land. */
  public defaultMap(): void {
    removeKey(GAME_STORAGE_KEYS.demoMap);
    this._restart();
  }

  /** A new demo game on the same map. */
  public reset(): void {
    this._restart();
  }

  public blockLabel(block: Readonly<PlotBlock>): string {
    return this.i18n.t('dev.block', { col: block.col, row: block.row });
  }

  private _restart(): void {
    this._save.clear();
    this._reloader.reload();
  }
}
