import { Component, ElementRef, EventEmitter, HostListener, Input, OnInit, Output, QueryList, ViewChildren, ChangeDetectionStrategy } from '@angular/core';

export type ToolId = 'seeding' | 'harvesting' | 'remove' | 'store' | 'warehouse' | 'cursor';

export interface ToolButton {
  id: ToolId;
  /** Accessible name and tooltip: the buttons show no text. */
  label: string;
  iconSrc: string;
  /** Key that presses it; also the number badge. */
  hotkey: number;
  /** Stays on until switched off, so it reports `aria-pressed`. */
  toggle?: boolean;
}

export type HarvestSubTool = 'single' | 'area' | 'all';

export interface HarvestSubToolButton {
  id: HarvestSubTool;
  /** Accessible name and tooltip. */
  label: string;
  iconSrc: string;
  /** An action runs once when pressed; the others stay in hand until another tool is chosen. */
  action?: boolean;
}

const ICON_FOLDER = '/assets/icons/toolbar';

/** The sub-tools of Harvesting, in order. */
export const HARVEST_SUB_TOOLS: readonly HarvestSubToolButton[] = [
  { id: 'single', label: 'Harvest one crop', iconSrc: `${ICON_FOLDER}/harvest-single.svg` },
  { id: 'area', label: 'Sickle: drag to harvest an area', iconSrc: `${ICON_FOLDER}/harvest-area.svg` },
  { id: 'all', label: 'Harvest all ripe crops', iconSrc: `${ICON_FOLDER}/harvest-all.svg`, action: true },
];

/** The tools in order: the position is the hotkey. */
export const TOOLS: readonly ToolButton[] = [
  { id: 'seeding', label: 'Seeding', iconSrc: `${ICON_FOLDER}/tool-seeding.svg`, hotkey: 1 },
  { id: 'harvesting', label: 'Harvesting', iconSrc: `${ICON_FOLDER}/tool-harvesting.svg`, hotkey: 2 },
  { id: 'remove', label: 'Remove', iconSrc: `${ICON_FOLDER}/tool-remove.svg`, hotkey: 3, toggle: true },
  { id: 'store', label: 'Store', iconSrc: `${ICON_FOLDER}/tool-store.svg`, hotkey: 4 },
  { id: 'warehouse', label: 'Warehouse', iconSrc: `${ICON_FOLDER}/tool-warehouse.svg`, hotkey: 5 },
  { id: 'cursor', label: 'Cursor', iconSrc: `${ICON_FOLDER}/tool-cursor.svg`, hotkey: 6, toggle: true },
];

@Component({
    selector: 'app-toolbar',
    templateUrl: './toolbar.component.html',
    styleUrls: ['./toolbar.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class ToolbarComponent implements OnInit {
  /** Items in stock, shown on the WAREHOUSE button. */
  @Input() warehouseCount = 0;
  /** Whether the remove tool is on. */
  @Input() removing = false;
  /** Whether the cursor (no tool) is on. */
  @Input() cursor = false;
  /** Whether the harvest tool is in hand; its sub-tool HUD shows above the toolbar meanwhile. */
  @Input() harvesting = false;
  /** The harvest sub-tool in hand. */
  @Input() harvestTool: Exclude<HarvestSubTool, 'all'> = 'single';
  /** Off while a dialog covers the toolbar. */
  @Input() shortcutsEnabled = true;

  @Output() $seeding = new EventEmitter<boolean>();
  @Output() $harvesting = new EventEmitter<boolean>();
  @Output() $warehouse = new EventEmitter<boolean>();
  /** Asks for a harvest sub-tool to be put in hand. */
  @Output() $harvestTool = new EventEmitter<Exclude<HarvestSubTool, 'all'>>();
  /** The "harvest all" action button was pressed. */
  @Output() $harvestAll = new EventEmitter<void>();
  /** Asks to turn the remove tool on (`true`) or off. */
  @Output() $remove = new EventEmitter<boolean>();

  public readonly tools = TOOLS;
  public readonly harvestSubTools = HARVEST_SUB_TOOLS;

  @ViewChildren('tool') private readonly _tools!: QueryList<ElementRef<HTMLButtonElement>>;

  /** Puts every tool away. */
  @Output() $cursor = new EventEmitter<boolean>();

  constructor() {}

  ngOnInit(): void {}

  /** Keys 1-9 press the tool at that position. Reads the physical key: some layouts type letters on the number row. */
  @HostListener('document:keydown', ['$event'])
  public onKeydown(event: KeyboardEvent): void {
    if (!this.shortcutsEnabled || event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    const digit = /^(?:Digit|Numpad)([1-9])$/.exec(event.code)?.[1];
    if (digit) this._tools.get(Number(digit) - 1)?.nativeElement.click();
  }

  public isActive(tool: ToolButton): boolean {
    return (tool.id === 'harvesting' && this.harvesting) || (tool.id === 'remove' && this.removing) || (tool.id === 'cursor' && this.cursor);
  }

  public run(id: ToolId): void {
    switch (id) {
      case 'seeding': return this.onSeeding();
      case 'harvesting': return this.onHarvesting();
      case 'remove': return this.onRemove();
      case 'warehouse': return this.onWarehouse();
      case 'cursor': return this.onCursor();
      // TODO(spec): the store has no behavior yet.
      case 'store': return;
    }
  }

  public runHarvest(sub: HarvestSubToolButton): void {
    if (sub.id === 'all') this.$harvestAll.emit();
    else this.$harvestTool.emit(sub.id);
  }

  public onSeeding(): void {
    this.$seeding.emit(true);
  }

  public onHarvesting(): void {
    this.$harvesting.emit(true);
  }

  public onWarehouse(): void {
    this.$warehouse.emit(true);
  }

  public onRemove(): void {
    this.$remove.emit(!this.removing);
  }

  public onCursor(): void {
    this.$cursor.emit(true);
  }
}
