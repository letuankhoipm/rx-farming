import { ChangeDetectionStrategy, Component, ElementRef, EventEmitter, HostListener, Input, Output, QueryList, ViewChildren } from '@angular/core';
import { isEditableTarget } from '@core/input/pan-controller.func';
import { HotkeyActionId, HotkeyStore, I18nService, TranslationKey } from '@settings/index';
import { LivestockDialog, LivestockToolId, PenDetailView } from '@state/index';

/** The buttons of the livestock toolbar: the tools that stay in hand, the barn, and the cursor that puts tools away. */
export type LivestockToolButtonId = LivestockToolId | 'barn' | 'cursor';

export interface LivestockToolButton {
  id: LivestockToolButtonId;
  labelKey: TranslationKey;
  iconSrc: string;
  /** The Farm Land shortcut slot the button answers to: the n-th button takes the n-th tool key, as on the farm. */
  hotkey: HotkeyActionId;
}

const ICONS = '/assets/icons/livestock';
const SEA_ICONS = '/assets/icons/sea';
const TOOL_ICONS = '/assets/icons/toolbar';

export const LIVESTOCK_TOOLS: readonly LivestockToolButton[] = [
  { id: 'build', labelKey: 'livestock.tool.build', iconSrc: `${ICONS}/tool-build.svg`, hotkey: 'tool.seeding' },
  { id: 'buy', labelKey: 'livestock.tool.buy', iconSrc: `${ICONS}/tool-buy.svg`, hotkey: 'tool.harvesting' },
  { id: 'feed', labelKey: 'livestock.tool.feed', iconSrc: `${SEA_ICONS}/tool-feed.svg`, hotkey: 'tool.remove' },
  { id: 'clean', labelKey: 'livestock.tool.clean', iconSrc: `${SEA_ICONS}/care-clean.svg`, hotkey: 'tool.store' },
  { id: 'treat', labelKey: 'livestock.tool.treat', iconSrc: `${SEA_ICONS}/care-treat.svg`, hotkey: 'tool.warehouse' },
  { id: 'collect', labelKey: 'livestock.tool.collect', iconSrc: `${ICONS}/tool-collect.svg`, hotkey: 'tool.cursor' },
  { id: 'barn', labelKey: 'livestock.tool.barn', iconSrc: `${TOOL_ICONS}/tool-inventory.svg`, hotkey: 'tool.inventory' },
  { id: 'cursor', labelKey: 'livestock.tool.cursor', iconSrc: `${TOOL_ICONS}/tool-cursor.svg`, hotkey: 'tool.catalogue' },
];

/** The tools that work on a pen, by the action the pen allows. */
const PEN_TOOLS: Partial<Record<LivestockToolButtonId, keyof PenDetailView['allows']>> = { buy: 'buy', feed: 'feed', clean: 'clean', treat: 'treat', collect: 'collect' };

/**
 * The livestock toolbar (RXF-018): the Farm Land toolbar's look, layout and keys (its stylesheet and markup), with the
 * tools of the pens. The tool in hand is highlighted. With no pen built, only Build, the barn and the cursor work; with a
 * pen picked, a tool it cannot use there is disabled. Display only: the page changes the state.
 */
@Component({
  selector: 'app-livestock-toolbar',
  templateUrl: './livestock-toolbar.component.html',
  styleUrls: ['../../../../../../../components/toolbar/toolbar.component.scss', './livestock-toolbar.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class LivestockToolbarComponent {
  @Input() tool: LivestockToolId | null = null;
  @Input() dialog: LivestockDialog | null = null;
  /** The pen picked last; its allowed actions enable the tools. */
  @Input() pen: PenDetailView | null = null;
  @Input() penCount = 0;
  @Input() barnCount = 0;
  @Input() cleanCost = 0;
  /** Off while a dialog covers the farm. */
  @Input() shortcutsEnabled = true;

  @Output() readonly pressed = new EventEmitter<LivestockToolButtonId>();

  public readonly tools = LIVESTOCK_TOOLS;

  @ViewChildren('tool') private readonly _buttons!: QueryList<ElementRef<HTMLButtonElement>>;

  constructor(
    public readonly i18n: I18nService,
    private readonly _hotkeys: HotkeyStore,
  ) {}

  public label(tool: LivestockToolButton): string {
    return this.i18n.t(tool.labelKey, { cost: this.cleanCost });
  }

  public keyLabel(tool: LivestockToolButton): string {
    return this._hotkeys.labelOf(tool.hotkey);
  }

  public isActive(tool: LivestockToolButton): boolean {
    if (tool.id === 'barn') return this.dialog === 'barn';
    if (tool.id === 'build' || tool.id === 'buy') return this.tool === tool.id || this.dialog === tool.id;
    if (tool.id === 'cursor') return this.tool === null && this.dialog === null;
    return this.tool === tool.id;
  }

  public isDisabled(tool: LivestockToolButton): boolean {
    const action = PEN_TOOLS[tool.id];
    if (!action) return false;
    if (this.penCount === 0) return true;
    // Buy Animals opens the list of species, which needs no pen picked.
    if (!this.pen || tool.id === 'buy') return false;
    return !this.pen.allows[action];
  }

  public countOf(tool: LivestockToolButton): number {
    return tool.id === 'barn' ? this.barnCount : 0;
  }

  @HostListener('document:keydown', ['$event'])
  public onKeydown(event: KeyboardEvent): void {
    if (event.defaultPrevented || !this.shortcutsEnabled || isEditableTarget(event.target) || event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    const action = this._hotkeys.actionFor(event.code);
    const index = this.tools.findIndex((tool) => tool.hotkey === action);
    if (index >= 0) this._buttons.get(index)?.nativeElement.click();
  }
}
