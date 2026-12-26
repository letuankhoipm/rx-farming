import { Injectable, NgZone } from '@angular/core';
import { LivestockResult } from '@livestock/index';
import { FarmRenderer } from '@render/index';
import { I18nService, TranslationKey } from '@settings/index';
import { FarmUiStore, LivestockStore, LivestockToolId, LivestockUiStore } from '@state/index';
import { livestockCoins, livestockErrorText, livestockText } from './livestock-format';

/** Colour of the pen under the pointer while a livestock tool is in hand. */
const PEN_TINT = 0xffe27a;

/** The tools that act on the pen clicked. */
type PenTool = Exclude<LivestockToolId, 'build'>;

/**
 * Turns clicks and hover on the farm map into livestock actions (RXF-018), for the farm page. In Livestock mode it takes
 * every click; in Crops mode only a click on a pen, which opens its detail view. Crop tiles are never its business.
 */
@Injectable()
export class LivestockController {
  /** A footprint is drawn on the map; only then is there one to take away. */
  private _previewShown = false;

  constructor(
    private readonly _store: LivestockStore,
    private readonly _ui: LivestockUiStore,
    private readonly _farmUi: FarmUiStore,
    private readonly _i18n: I18nService,
    private readonly _zone: NgZone,
  ) {}

  /**
   * The pointer moved over `tile` (outside the zone, straight from the renderer). Returns whether livestock drew the
   * hover, so the farm's own hover stays away.
   */
  public hover(tile: { x: number; y: number } | null, renderer: FarmRenderer): boolean {
    if (!this._ui.isLivestock()) {
      this.clearPreview(renderer);
      return false;
    }
    const typeId = this._ui.buildType();
    if (this._ui.tool() === 'build' && typeId) {
      renderer.clearHover();
      const type = this._store.penType(typeId);
      if (!tile || !type) {
        this.clearPreview(renderer);
        return true;
      }
      const origin = this._origin(typeId, tile.x, tile.y);
      renderer.setPenPreview({ ...origin, cols: type.cols, rows: type.rows, valid: this._store.canPlace(typeId, origin.x, origin.y) });
      this._previewShown = true;
      return true;
    }
    this.clearPreview(renderer);
    if (tile && this._store.isPenTile(tile.x, tile.y)) renderer.setHoverTile(tile.x, tile.y, this._ui.tool() ? PEN_TINT : undefined);
    else renderer.clearHover();
    return true;
  }

  /** Takes the footprint of the pen to build off the map, if one is drawn. */
  public clearPreview(renderer: FarmRenderer | undefined): void {
    if (!this._previewShown) return;
    this._previewShown = false;
    renderer?.setPenPreview(null);
  }

  /** A left click on `(x, y)`. Returns whether livestock took it. */
  public click(x: number, y: number, renderer?: FarmRenderer): boolean {
    const pen = this._store.penAt(x, y);
    if (!this._ui.isLivestock()) {
      if (!pen) return false;
      this._ui.openDialog('pen', pen.pen.id);
      return true;
    }
    const tool = this._ui.tool();
    if (tool === 'build') {
      this._build(x, y, renderer);
      return true;
    }
    if (!pen) {
      if (tool) renderer?.nudgeTile(x, y);
      return true;
    }
    this._ui.select(pen.pen.id);
    if (!tool) this._ui.openDialog('pen', pen.pen.id);
    else this.usePenTool(tool, pen.pen.id);
    return true;
  }

  /** Runs a tool on a pen, from the map or from the detail view, and tells the player how it went. */
  public usePenTool(tool: PenTool, penId: number): LivestockResult | null {
    switch (tool) {
      case 'buy': {
        const speciesId = this._ui.buySpecies();
        if (!speciesId) {
          this._ui.openDialog('buy', penId);
          return null;
        }
        return this.report(this._store.run({ kind: 'buyAnimal', penId, speciesId }), 'livestock.done.buy', { name: this._speciesName(speciesId) });
      }
      case 'feed':
        return this.report(this._store.run({ kind: 'feed', penId }), 'livestock.done.feed');
      case 'clean':
        return this.report(this._store.run({ kind: 'clean', penId }), 'livestock.done.clean');
      case 'treat':
        return this.report(this._store.run({ kind: 'treat', penId }), 'livestock.done.treat');
      case 'collect':
        return this.report(this._store.run({ kind: 'collect', penId }), 'livestock.done.collect');
    }
  }

  /** Shows what an action did, or why it was refused. */
  public report(result: LivestockResult, doneKey: TranslationKey, params: Record<string, string | number> = {}): LivestockResult {
    const text = result.ok
      ? this._i18n.t(doneKey, { ...params, cost: livestockCoins(result.cost, this._i18n), earned: livestockCoins(result.earned, this._i18n) })
      : livestockErrorText(result.error, this._i18n);
    this._zone.run(() => this._farmUi.showNotice(text));
    return result;
  }

  private _build(x: number, y: number, renderer?: FarmRenderer): void {
    const typeId = this._ui.buildType();
    const type = this._store.penType(typeId);
    if (!typeId || !type) {
      this._ui.openDialog('build');
      return;
    }
    const origin = this._origin(typeId, x, y);
    const result = this.report(this._store.run({ kind: 'build', typeId, x: origin.x, y: origin.y }), 'livestock.done.build', { name: livestockText(type.name, this._i18n) });
    if (!result.ok) {
      renderer?.nudgeTile(x, y);
      return;
    }
    this.clearPreview(renderer);
    this._ui.setTool(null);
  }

  /** The pen's top-left tile for the pointer at `(x, y)`: the pointer sits in the middle of the footprint. */
  private _origin(typeId: string, x: number, y: number): { x: number; y: number } {
    const type = this._store.penType(typeId);
    return type ? { x: x - Math.floor(type.cols / 2), y: y - Math.floor(type.rows / 2) } : { x, y };
  }

  private _speciesName(speciesId: string): string {
    const species = this._store.species(speciesId);
    return species ? livestockText(species.name, this._i18n) : speciesId;
  }
}
