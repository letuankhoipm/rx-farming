import { ChangeDetectionStrategy, Component, ElementRef, EventEmitter, HostListener, Input, Output, QueryList, ViewChildren } from '@angular/core';
import { isEditableTarget } from '@core/input/pan-controller.func';
import { HotkeyActionId, HotkeyStore, I18nService, TranslationKey } from '@settings/index';
import { SeaCareTool, SeaDialog, SeaTileView, SeaToolId } from '@state/index';

/** The buttons of the Sea bay toolbar: the tools that stay in hand, the dialogs, and the cursor that puts tools away. */
export type SeaToolButtonId = SeaToolId | 'store' | 'tank' | 'inventory' | 'cursor';

export interface SeaToolButton {
  id: SeaToolButtonId;
  labelKey: TranslationKey;
  iconSrc: string;
  /**
   * The Farm Land shortcut slot the button answers to: the n-th button takes the n-th tool key, so the number on each
   * button is the key that presses it, as on the farm.
   */
  hotkey: HotkeyActionId;
}

export interface SeaCareButton {
  id: SeaCareTool;
  labelKey: TranslationKey;
  iconSrc: string;
}

const SEA_ICONS = '/assets/icons/sea';
const TOOL_ICONS = '/assets/icons/toolbar';

export const SEA_TOOLS: readonly SeaToolButton[] = [
  { id: 'stock', labelKey: 'sea.tool.stock', iconSrc: `${SEA_ICONS}/tool-stock.svg`, hotkey: 'tool.seeding' },
  { id: 'feed', labelKey: 'sea.tool.feed', iconSrc: `${SEA_ICONS}/tool-feed.svg`, hotkey: 'tool.harvesting' },
  { id: 'harvest', labelKey: 'sea.tool.harvest', iconSrc: `${SEA_ICONS}/tool-harvest.svg`, hotkey: 'tool.remove' },
  // The Store and the store of produce sit on the keys of the farm's Store and Warehouse.
  { id: 'store', labelKey: 'sea.tool.store', iconSrc: `${TOOL_ICONS}/tool-store.svg`, hotkey: 'tool.store' },
  { id: 'tank', labelKey: 'sea.tool.tank', iconSrc: `${SEA_ICONS}/tool-tank.svg`, hotkey: 'tool.warehouse' },
  { id: 'care', labelKey: 'sea.tool.care', iconSrc: `${SEA_ICONS}/tool-care.svg`, hotkey: 'tool.cursor' },
  { id: 'inventory', labelKey: 'sea.tool.inventory', iconSrc: `${TOOL_ICONS}/tool-inventory.svg`, hotkey: 'tool.inventory' },
  { id: 'cursor', labelKey: 'sea.tool.cursor', iconSrc: `${TOOL_ICONS}/tool-cursor.svg`, hotkey: 'tool.catalogue' },
];

export const SEA_CARE_TOOLS: readonly SeaCareButton[] = [
  { id: 'clean', labelKey: 'sea.care.clean', iconSrc: `${SEA_ICONS}/care-clean.svg` },
  { id: 'treat', labelKey: 'sea.care.treat', iconSrc: `${SEA_ICONS}/care-treat.svg` },
  { id: 'shelter', labelKey: 'sea.care.shelter', iconSrc: `${SEA_ICONS}/care-shelter.svg` },
  { id: 'aerator', labelKey: 'sea.care.aerator', iconSrc: `${SEA_ICONS}/care-aerator.svg` },
];

/**
 * The Sea bay toolbar: the Farm Land toolbar's look, layout and keys (its stylesheet and markup), with the tools of the
 * sea. The tool in hand is highlighted; Care shows its sub-tools above, as Harvest does on the farm. A tool that cannot
 * be used on the tile picked is disabled; one that only lacks coins or supplies stays on and its action says what is
 * missing. Display only: the page changes the state.
 */
@Component({
  selector: 'app-sea-toolbar',
  templateUrl: './sea-toolbar.component.html',
  styleUrls: ['../../../../../../components/toolbar/toolbar.component.scss', './sea-toolbar.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class SeaToolbarComponent {
  @Input() tool: SeaToolId | null = null;
  @Input() careTool: SeaCareTool = 'clean';
  /** The tile picked last; its allowed actions enable the tools. */
  @Input() tile: SeaTileView | null = null;
  @Input() dialog: SeaDialog | null = null;
  @Input() inventoryCount = 0;
  @Input() tankCount = 0;
  @Input() cleanCost = 0;
  /** Off while a dialog or the Underwater View covers the sea. */
  @Input() shortcutsEnabled = true;

  @Output() readonly pressed = new EventEmitter<SeaToolButtonId>();
  @Output() readonly care = new EventEmitter<SeaCareTool>();

  public readonly tools = SEA_TOOLS;
  public readonly careTools = SEA_CARE_TOOLS;

  @ViewChildren('tool') private readonly _buttons!: QueryList<ElementRef<HTMLButtonElement>>;

  constructor(
    public readonly i18n: I18nService,
    private readonly _hotkeys: HotkeyStore,
  ) {}

  public label(tool: SeaToolButton | SeaCareButton): string {
    return this.i18n.t(tool.labelKey, { cost: this.cleanCost });
  }

  public keyLabel(tool: SeaToolButton): string {
    return this._hotkeys.labelOf(tool.hotkey);
  }

  public isActive(tool: SeaToolButton): boolean {
    if (tool.id === 'store' || tool.id === 'tank' || tool.id === 'inventory') return this.dialog === tool.id;
    if (tool.id === 'stock') return this.tool === 'stock' || this.dialog === 'stock';
    if (tool.id === 'cursor') return this.tool === null && this.dialog === null;
    return this.tool === tool.id;
  }

  /** The Aqua Store is open: the toolbar rises above it so its button can close it, and the other tools wait. */
  public get overStore(): boolean {
    return this.dialog === 'store';
  }

  /** Feed, Harvest and Care are off for a tile they cannot be used on; every tool but the Store waits while it is open. */
  public isDisabled(tool: SeaToolButton): boolean {
    if (this.overStore) return tool.id !== 'store';
    if (!this.tile) return false;
    const allows = this.tile.allows;
    if (tool.id === 'feed') return !allows.feed;
    if (tool.id === 'harvest') return !allows.harvest;
    if (tool.id === 'care') return !(allows.clean || allows.treat || allows.shelter || allows.aerator);
    return false;
  }

  public isCareDisabled(care: SeaCareButton): boolean {
    return !!this.tile?.built && !this.tile.allows[care.id];
  }

  public countOf(tool: SeaToolButton): number {
    if (tool.id === 'inventory') return this.inventoryCount;
    return tool.id === 'tank' ? this.tankCount : 0;
  }

  @HostListener('document:keydown', ['$event'])
  public onKeydown(event: KeyboardEvent): void {
    if (event.defaultPrevented || !this.shortcutsEnabled || isEditableTarget(event.target) || event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    const action = this._hotkeys.actionFor(event.code);
    const index = this.tools.findIndex((tool) => tool.hotkey === action);
    if (index >= 0) this._buttons.get(index)?.nativeElement.click();
  }
}
