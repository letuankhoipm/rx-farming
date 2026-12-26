import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnChanges, Output } from '@angular/core';
import { SeaTileAction } from '@aquaculture/index';
import { RenderConfig } from '@render/config/render.config';
import { createProjection } from '@render/core/projection.func';
import { I18nService, TranslationKey } from '@settings/index';
import { SeaCareTool, SeaTileView, SeaToolId } from '@state/index';
import { localText } from '../../aqua-shared/aqua-format';
import { NetPenKind, netPenImage } from '../../aqua-shared/art/net-pen-painter';
import { seafoodIcon } from '../../aqua-shared/art/seafood-painter';

/** Where a tile sits in the grid box, in % of its width and height. */
interface TilePlace {
  left: number;
  top: number;
  depth: number;
}

export type SeaAlert = 'sick' | 'hungry' | 'ready' | 'soft';

const ALERT_LABELS: Record<SeaAlert, TranslationKey> = {
  sick: 'sea.alert.sick',
  hungry: 'sea.alert.hungry',
  ready: 'sea.alert.ready',
  soft: 'sea.alert.soft',
};

const ALERT_ICONS: Record<SeaAlert, string> = {
  sick: '/assets/icons/sea/alert-sick.svg',
  hungry: '/assets/icons/sea/alert-hungry.svg',
  ready: '/assets/icons/sea/alert-ready.svg',
  soft: '/assets/icons/sea/alert-soft.svg',
};

/**
 * The tiles of the Sea bay, laid out with the farm's isometric projection (`createProjection`, the squash of
 * `RenderConfig`): a painted net pen on each built diamond (a marked slot of sea on the others, both see-through so
 * the waves show under them), each with its species icon, growth bar and alerts. Display only: a pick goes up
 * to the page, which opens the Underwater View or applies the tool in hand.
 */
@Component({
  selector: 'app-sea-grid',
  templateUrl: './sea-grid.component.html',
  styleUrls: ['./sea-grid.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class SeaGridComponent implements OnChanges {
  @Input({ required: true }) tiles: readonly SeaTileView[] = [];
  @Input({ required: true }) cols = 1;
  @Input({ required: true }) rows = 1;
  @Input() tool: SeaToolId | null = null;
  @Input() careTool: SeaCareTool = 'clean';
  @Input() selected: number | null = null;
  @Input() buildCost = 0;

  @Output() readonly picked = new EventEmitter<number>();

  public places: TilePlace[] = [];
  /** Width over height of the grid box. */
  public ratio = 2;
  /** A tile's size in % of the box. */
  public tileW = 0;
  public tileH = 0;

  constructor(public readonly i18n: I18nService) {}

  public ngOnChanges(): void {
    const size = 100;
    const squash = RenderConfig.isoSquash;
    const projection = createProjection('isometric', this.cols, this.rows, size, squash);
    const { width, height } = projection.bounds;
    this.ratio = width / height;
    this.tileW = ((2 * size) / width) * 100;
    this.tileH = ((2 * size * squash) / height) * 100;
    this.places = [];
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        // The top corner of tile (x, y); the diamond hangs from it.
        const top = projection.toScreen(x * size, y * size);
        this.places[y * this.cols + x] = { left: ((top.x - size) / width) * 100, top: (top.y / height) * 100, depth: projection.depth(x, y) };
      }
    }
  }

  /** Which pen picture a tile shows. */
  public penKind(tile: SeaTileView): NetPenKind {
    if (!tile.built) return 'slot';
    if (tile.water.cleanliness < 60) return 'dirty';
    return tile.species ? 'stocked' : 'empty';
  }

  /** The pen picture as a css `url()`, for the tile's `--pen`. */
  public pen(tile: SeaTileView): string {
    return `url("${netPenImage(this.penKind(tile))}")`;
  }

  public icon(tile: SeaTileView): string | null {
    return tile.species ? seafoodIcon(tile.species) : null;
  }

  /** The alert shown on the tile, worst first. */
  public alert(tile: SeaTileView): SeaAlert | null {
    if (tile.sick) return 'sick';
    if (tile.hungry) return 'hungry';
    if (tile.ready) return 'ready';
    return tile.details.softShell ? 'soft' : null;
  }

  public alertIcon(alert: SeaAlert): string {
    return ALERT_ICONS[alert];
  }

  public alertLabel(alert: SeaAlert): string {
    return this.i18n.t(ALERT_LABELS[alert]);
  }

  /** The action of the tool in hand on this tile, if a tool is in hand. */
  public action(): SeaTileAction | null {
    if (this.tool === null) return null;
    return this.tool === 'care' ? this.careTool : this.tool;
  }

  public valid(tile: SeaTileView): boolean | null {
    const action = this.action();
    return action === null ? null : tile.built && tile.allows[action];
  }

  public label(tile: SeaTileView): string {
    const at = { x: tile.x + 1, y: tile.y + 1 };
    if (!tile.built) return this.i18n.t('sea.tile.locked', { ...at, cost: this.buildCost });
    if (!tile.species) return this.i18n.t('sea.tile.empty', at);
    const alert = this.alert(tile);
    const text = this.i18n.t('sea.tile.batch', { ...at, count: tile.count, name: localText(tile.species.name, this.i18n), growth: Math.floor(tile.growth * 100) });
    return alert ? `${text}. ${this.alertLabel(alert)}` : text;
  }

  public percent(tile: SeaTileView): number {
    return Math.floor(tile.growth * 100);
  }
}
