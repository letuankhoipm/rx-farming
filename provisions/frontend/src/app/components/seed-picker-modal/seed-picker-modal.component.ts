import { ChangeDetectionStrategy, Component, EventEmitter, HostListener, Input, Output } from '@angular/core';
import { groupSeeds, SeedGroup, SeedGroupId } from '@core/functions/seed-group.func';
import { SeedOption } from '@core/functions/seed-option.func';

@Component({
  selector: 'app-seed-picker-modal',
  templateUrl: './seed-picker-modal.component.html',
  styleUrls: ['./seed-picker-modal.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class SeedPickerModalComponent {
  public readonly title = 'Seeding The Plant';

  @Input() open = false;
  @Input() seeds: readonly SeedOption[] = [];
  @Input() selectedCropId: string | null = null;

  @Output() readonly seedSelected = new EventEmitter<SeedOption>();
  @Output() readonly closed = new EventEmitter<void>();

  /** Last tab the player used; reopening restores it while it still has seeds, else the first non-empty tab opens. */
  private _activeGroup: SeedGroupId | null = null;
  private _source: readonly SeedOption[] | null = null;
  private _groups: SeedGroup<SeedOption>[] = [];

  public get groups(): SeedGroup<SeedOption>[] {
    if (this._source !== this.seeds) {
      this._source = this.seeds;
      this._groups = groupSeeds(this.seeds);
    }
    return this._groups;
  }

  public get activeGroup(): SeedGroup<SeedOption> | undefined {
    return this.groups.find((g) => g.id === this._activeGroup) ?? this.groups[0];
  }

  public selectGroup(id: SeedGroupId): void {
    this._activeGroup = id;
  }

  public onTabKeydown(event: KeyboardEvent, index: number): void {
    const last = this.groups.length - 1;
    const target = { ArrowLeft: index === 0 ? last : index - 1, ArrowRight: index === last ? 0 : index + 1, Home: 0, End: last }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    this.selectGroup(this.groups[target].id);
    (event.currentTarget as HTMLElement).parentElement?.querySelectorAll<HTMLElement>('[role="tab"]')[target]?.focus();
  }

  @HostListener('document:keydown.escape')
  public onEscape(): void {
    if (this.open) this.close();
  }

  public select(seed: SeedOption): void {
    this.seedSelected.emit(seed);
  }

  public close(): void {
    this.closed.emit();
  }
}
