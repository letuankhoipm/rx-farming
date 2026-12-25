import { Component, ElementRef, EventEmitter, HostListener, Input, OnInit, Output, QueryList, ViewChildren, ChangeDetectionStrategy } from '@angular/core';
import { isEditableTarget } from '@core/input/pan-controller.func';
import { HotkeyActionId, HotkeyStore } from '@settings/index';

export type ToolId = 'seeding' | 'harvesting' | 'remove' | 'store' | 'warehouse' | 'cursor' | 'inventory' | 'catalogue';

export interface ToolButton {
  id: ToolId;
  /** Accessible name and tooltip: the buttons show no text. */
  label: string;
  iconSrc: string;
  /** Stays on until switched off, so it reports `aria-pressed`. */
  toggle?: boolean;
}

/** A sub-tool of Harvest or Remove: `single` and `area` stay in hand, `all` is an action. */
export type SubToolId = 'single' | 'area' | 'all';
export type HarvestSubTool = SubToolId;

export interface SubToolButton {
  id: SubToolId;
  /** Accessible name and tooltip. */
  label: string;
  iconSrc: string;
  /** An action runs once when pressed; the others stay in hand until another tool is chosen. */
  action?: boolean;
}
export type HarvestSubToolButton = SubToolButton;

/** The HUD above the toolbar for the tool in hand. */
export interface SubToolSet {
  owner: 'harvesting' | 'remove';
  /** Accessible name of the HUD. */
  label: string;
  tools: readonly SubToolButton[];
}

const ICON_FOLDER = '/assets/icons/toolbar';

/** The sub-tools of Harvesting, in order. */
export const HARVEST_SUB_TOOLS: readonly SubToolButton[] = [
  { id: 'single', label: 'Harvest one crop', iconSrc: `${ICON_FOLDER}/harvest-single.svg` },
  { id: 'area', label: 'Sickle: drag to harvest an area', iconSrc: `${ICON_FOLDER}/harvest-area.svg` },
  { id: 'all', label: 'Harvest all ripe crops', iconSrc: `${ICON_FOLDER}/harvest-all.svg`, action: true },
];

/** The sub-tools of Remove, in order. */
export const REMOVE_SUB_TOOLS: readonly SubToolButton[] = [
  { id: 'single', label: 'Remove one plant', iconSrc: `${ICON_FOLDER}/remove-single.svg` },
  { id: 'area', label: 'Shovel: drag to remove an area', iconSrc: `${ICON_FOLDER}/remove-area.svg` },
  { id: 'all', label: 'Remove all plants', iconSrc: `${ICON_FOLDER}/remove-all.svg`, action: true },
];

const HARVEST_SET: SubToolSet = { owner: 'harvesting', label: 'Harvest tools', tools: HARVEST_SUB_TOOLS };
const REMOVE_SET: SubToolSet = { owner: 'remove', label: 'Remove tools', tools: REMOVE_SUB_TOOLS };

export const TOOLS: readonly ToolButton[] = [
  { id: 'seeding', label: 'Seeding', iconSrc: `${ICON_FOLDER}/tool-seeding.svg` },
  { id: 'harvesting', label: 'Harvesting', iconSrc: `${ICON_FOLDER}/tool-harvesting.svg` },
  { id: 'remove', label: 'Remove', iconSrc: `${ICON_FOLDER}/tool-remove.svg`, toggle: true },
  { id: 'store', label: 'Store', iconSrc: `${ICON_FOLDER}/tool-store.svg` },
  { id: 'warehouse', label: 'Warehouse', iconSrc: `${ICON_FOLDER}/tool-warehouse.svg` },
  { id: 'cursor', label: 'Cursor', iconSrc: `${ICON_FOLDER}/tool-cursor.svg`, toggle: true },
  { id: 'inventory', label: 'Inventory', iconSrc: `${ICON_FOLDER}/tool-inventory.svg` },
  { id: 'catalogue', label: 'Catalogue', iconSrc: `${ICON_FOLDER}/tool-catalogue.svg` },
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
  /** Fertilizer and pesticide in stock, shown on the INVENTORY button. */
  @Input() inventoryCount = 0;
  /** The inventory is open, or one of its supplies is in hand. */
  @Input() inventoryActive = false;
  /** The catalogue is open. */
  @Input() catalogueOpen = false;
  /** Whether the remove tool is on. */
  @Input() removing = false;
  /** Whether the cursor (no tool) is on. */
  @Input() cursor = false;
  /** Whether the harvest tool is in hand; its sub-tool HUD shows above the toolbar meanwhile. */
  @Input() harvesting = false;
  /** The harvest sub-tool in hand. */
  @Input() harvestTool: Exclude<SubToolId, 'all'> = 'single';
  /** The remove sub-tool in hand; the HUD shows while `removing` is on. */
  @Input() removeTool: Exclude<SubToolId, 'all'> = 'single';
  /** The shop is open: the Store button turns it off again, and the other tools wait. */
  @Input() shopOpen = false;
  /** Off while a dialog covers the toolbar. */
  @Input() shortcutsEnabled = true;

  @Output() $seeding = new EventEmitter<boolean>();
  @Output() $harvesting = new EventEmitter<boolean>();
  @Output() $warehouse = new EventEmitter<boolean>();
  /** The Inventory button (or its key) was pressed: opens the inventory, or closes it when it is open. */
  @Output() $inventory = new EventEmitter<void>();
  /** The Catalogue button (or its key) was pressed: opens the catalogue, or closes it when it is open. */
  @Output() $catalogue = new EventEmitter<void>();
  /** The Store button (or its key) was pressed: opens the shop, or closes it when it is open. */
  @Output() $shop = new EventEmitter<void>();
  /** Asks for a harvest sub-tool to be put in hand. */
  @Output() $harvestTool = new EventEmitter<Exclude<SubToolId, 'all'>>();
  /** Asks for a remove sub-tool to be put in hand. */
  @Output() $removeTool = new EventEmitter<Exclude<SubToolId, 'all'>>();
  /** The "remove all" action button was pressed. */
  @Output() $removeAll = new EventEmitter<void>();
  /** The "harvest all" action button was pressed. */
  @Output() $harvestAll = new EventEmitter<void>();
  /** Asks to turn the remove tool on (`true`) or off. */
  @Output() $remove = new EventEmitter<boolean>();

  public readonly tools = TOOLS;

  /** The HUD of the tool in hand, if it has one. */
  public get subTools(): SubToolSet | null {
    if (this.harvesting) return HARVEST_SET;
    return this.removing ? REMOVE_SET : null;
  }

  /** The sub-tool in hand for the HUD shown. */
  public get subToolInHand(): SubToolId {
    return this.harvesting ? this.harvestTool : this.removeTool;
  }

  @ViewChildren('tool') private readonly _tools!: QueryList<ElementRef<HTMLButtonElement>>;

  /** Puts every tool away. */
  @Output() $cursor = new EventEmitter<boolean>();

  constructor(private readonly _hotkeys: HotkeyStore) {}

  ngOnInit(): void {}

  /** The key cap of a tool (the number badge) and its shortcut for assistive tech; the player can rebind both. */
  public keyLabel(id: ToolId): string {
    return this._hotkeys.labelOf(`tool.${id}`);
  }

  /** The key bound to a tool presses it. Reads the physical key: some layouts type letters on the number row. */
  @HostListener('document:keydown', ['$event'])
  public onKeydown(event: KeyboardEvent): void {
    if (!this.shortcutsEnabled || isEditableTarget(event.target) || event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    const action: HotkeyActionId | null = this._hotkeys.actionFor(event.code);
    if (!action?.startsWith('tool.')) return;
    const index = this.tools.findIndex((tool) => `tool.${tool.id}` === action);
    if (index >= 0) this._tools.get(index)?.nativeElement.click();
  }

  public isActive(tool: ToolButton): boolean {
    return (tool.id === 'store' && this.shopOpen) || (tool.id === 'inventory' && this.inventoryActive) || (tool.id === 'catalogue' && this.catalogueOpen) || (tool.id === 'harvesting' && this.harvesting) || (tool.id === 'remove' && this.removing) || (tool.id === 'cursor' && this.cursor);
  }

  public run(id: ToolId): void {
    switch (id) {
      case 'seeding': return this.onSeeding();
      case 'harvesting': return this.onHarvesting();
      case 'remove': return this.onRemove();
      case 'warehouse': return this.onWarehouse();
      case 'cursor': return this.onCursor();
      case 'store': return this.$shop.emit();
      case 'inventory': return this.$inventory.emit();
      case 'catalogue': return this.$catalogue.emit();
    }
  }

  /** The stock badge of a tool, if it has one: produce on WAREHOUSE, supplies on INVENTORY. */
  public countOf(id: ToolId): number {
    if (id === 'warehouse') return this.warehouseCount;
    return id === 'inventory' ? this.inventoryCount : 0;
  }

  public runSubTool(set: SubToolSet, sub: SubToolButton): void {
    if (sub.id === 'all') (set.owner === 'harvesting' ? this.$harvestAll : this.$removeAll).emit();
    else (set.owner === 'harvesting' ? this.$harvestTool : this.$removeTool).emit(sub.id);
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
