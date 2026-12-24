import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SeedIconModule } from '@components/seed-icon/seed-icon.module';
import { SeedIcon } from '@core/functions/seed-icon.func';
import { SEED_GROUPS } from '@core/functions/seed-group.func';
import { buildSeedOptions, SeedOption } from '@core/functions/seed-option.func';
import { CropRegistry, InMemoryInventory } from '@farming/index';
import { DEFAULT_CROP_DATA } from '@farming/testing/farming-test-kit';
import { SeedPickerModalComponent } from './seed-picker-modal.component';

describe('SeedPickerModalComponent', () => {
  let component: SeedPickerModalComponent;
  let fixture: ComponentFixture<SeedPickerModalComponent>;
  const icon = (cropId: string, form: SeedIcon['form']): SeedIcon => ({ image: `/assets/icons/crops/${cropId}.png`, form, trunk: '#7a4a21', leaf: '#4f9d3a', leafLight: '#8fc07f', leafDark: '#397029', fruit: '#d63a2f', fruitShape: 'round' });
  const seeds: SeedOption[] = [
    { cropId: 'carrot', seedItemId: 'carrot_seed', label: 'Carrot', count: 3, icon: icon('carrot', 'sprout') },
    { cropId: 'potato', seedItemId: 'potato_seed', label: 'Potato', count: 1, icon: icon('potato', 'tree') },
  ];
  const stocked = (extra: CropRegistry = new CropRegistry([...DEFAULT_CROP_DATA])): SeedOption[] => {
    const inventory = new InMemoryInventory();
    extra.all().forEach((c) => inventory.add(c.seedItemId, 1));
    return buildSeedOptions(extra, inventory);
  };
  const tabs = (): HTMLElement[] => Array.from(el().querySelectorAll('[role="tab"]'));
  const cards = (): string[] => Array.from(el().querySelectorAll('.rxf--seed-picker-label')).map((n) => n.textContent?.trim() ?? '');
  const key = (index: number, k: string): void => {
    tabs()[index].dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }))
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({ declarations: [SeedPickerModalComponent], imports: [SeedIconModule] }).compileComponents();
    fixture = TestBed.createComponent(SeedPickerModalComponent);
    component = fixture.componentInstance;
  });

  const el = (): HTMLElement => fixture.nativeElement;

  it('renders nothing while closed', () => {
    fixture.detectChanges();
    expect(el().querySelector('.modal')).toBeNull();
  });

  it('shows the title "Seeding The Plant" and one row per warehouse seed when open', () => {
    component.open = true;
    component.seeds = seeds;
    fixture.detectChanges();

    expect(el().querySelector('.modal-title')?.textContent).toContain('Seeding The Plant');
    const rows = el().querySelectorAll('.rxf--seed-picker-item');
    expect(rows.length).toBe(2);
    expect(rows[0].textContent).toContain('Carrot');
    expect(rows[0].textContent).toContain('x3');
  });

  it('shows an icon, the name and the count for each seed in a grid', () => {
    component.open = true;
    component.seeds = seeds;
    fixture.detectChanges();

    const grid = el().querySelector('.rxf--seed-picker-grid') as HTMLElement;
    const cards = grid.querySelectorAll('.rxf--seed-picker-item');

    expect(getComputedStyle(grid).display).toBe('grid');
    expect(cards.length).toBe(2);
    expect(cards[0].querySelector('app-seed-icon img')?.getAttribute('src')).toBe('/assets/icons/crops/carrot.png');
    expect(cards[1].querySelector('app-seed-icon img')?.getAttribute('src')).toBe('/assets/icons/crops/potato.png');
    expect(cards[0].querySelector('.rxf--seed-picker-label')?.textContent).toContain('Carrot');
    expect(cards[0].querySelector('.rxf--seed-picker-count')?.textContent).toContain('x3');
  });

  it('highlights the selected seed', () => {
    component.open = true;
    component.seeds = seeds;
    component.selectedCropId = 'potato';
    fixture.detectChanges();

    const cards = el().querySelectorAll('.rxf--seed-picker-item');

    expect(cards[0].classList.contains('active')).toBeFalse();
    expect(cards[1].classList.contains('active')).toBeTrue();
    expect(cards[1].getAttribute('aria-pressed')).toBe('true');
  });

  it('shows an empty message when the warehouse has no seeds', () => {
    component.open = true;
    fixture.detectChanges();

    expect(el().querySelector('.rxf--seed-picker-empty')).not.toBeNull();
    expect(el().querySelectorAll('.rxf--seed-picker-item').length).toBe(0);
  });

  it('emits the clicked seed', () => {
    component.open = true;
    component.seeds = seeds;
    fixture.detectChanges();
    const picked: SeedOption[] = [];
    component.seedSelected.subscribe((s) => picked.push(s));

    (el().querySelectorAll('.rxf--seed-picker-item')[1] as HTMLElement).click();

    expect(picked).toEqual([seeds[1]]);
  });

  it('emits closed on the close button, the backdrop click and Escape', () => {
    component.open = true;
    fixture.detectChanges();
    let closes = 0;
    component.closed.subscribe(() => closes++);

    (el().querySelector('.btn-close') as HTMLElement).click();
    (el().querySelector('.modal') as HTMLElement).click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

    expect(closes).toBe(3);
  });

  it('does not close when the dialog content is clicked', () => {
    component.open = true;
    fixture.detectChanges();
    let closes = 0;
    component.closed.subscribe(() => closes++);

    (el().querySelector('.modal-content') as HTMLElement).click();

    expect(closes).toBe(0);
  });

  describe('tabs', () => {
    const open = (list: SeedOption[]): void => {
      component.open = true;
      component.seeds = list;
      fixture.detectChanges();
    };
    const labelsOf = (groupId: string): string[] => stocked().filter((o) => o.group === groupId).map((o) => o.label);

    it('renders one tab per non-empty group, in the configured order', () => {
      open(stocked());

      expect(tabs().map((t) => t.textContent?.replace(/\d+/, '').trim())).toEqual(SEED_GROUPS.map((g) => g.label));
    });

    it('hides a group with no seeds', () => {
      open(stocked().filter((o) => o.group !== 'vine'));

      expect(tabs().map((t) => t.id)).toEqual(['rxf-seed-picker-tab-tree', 'rxf-seed-picker-tab-plant', 'rxf-seed-picker-tab-decor']);
    });

    it('opens on the first non-empty tab and shows only its seeds', () => {
      open(stocked().filter((o) => o.group !== 'tree'));

      expect(tabs()[0].getAttribute('aria-selected')).toBe('true');
      expect(tabs()[0].id).toBe('rxf-seed-picker-tab-vine');
      expect(cards()).toEqual(labelsOf('vine'));
    });

    it('switching tabs changes the visible seeds', () => {
      open(stocked());
      expect(cards()).toEqual(labelsOf('tree'));

      tabs()[2].click();
      fixture.detectChanges();

      expect(cards()).toEqual(labelsOf('plant'));
      expect(el().querySelector('[role="tabpanel"]')?.getAttribute('aria-labelledby')).toBe(tabs()[2].id);
    });

    it('keeps the last used tab when the modal is reopened', () => {
      open(stocked());
      tabs()[1].click();
      fixture.detectChanges();
      fixture.componentRef.setInput('open', false);
      fixture.detectChanges();
      fixture.componentRef.setInput('open', true);
      fixture.detectChanges();

      expect(tabs()[1].getAttribute('aria-selected')).toBe('true');
    });

    it('lands a seed without a group in the default group', () => {
      open(seeds);

      expect(tabs().length).toBe(1);
      expect(tabs()[0].id).toBe('rxf-seed-picker-tab-plant');
      expect(cards()).toEqual(['Carrot', 'Potato']);
    });

    it('emits the picked seed from any tab', () => {
      const all = stocked();
      open(all);
      const picked: SeedOption[] = [];
      component.seedSelected.subscribe((s) => picked.push(s));

      tabs()[1].click();
      fixture.detectChanges();
      (el().querySelector('.rxf--seed-picker-item') as HTMLElement).click();

      expect(picked).toEqual([all.find((o) => o.group === 'vine') as SeedOption]);
    });

    it('moves between tabs with the arrow keys, Home and End, and aria-selected follows', () => {
      open(stocked());
      const selected = (): number => tabs().findIndex((t) => t.getAttribute('aria-selected') === 'true');

      key(0, 'ArrowRight');
      fixture.detectChanges();
      expect(selected()).toBe(1);
      expect(document.activeElement).toBe(tabs()[1]);

      key(1, 'End');
      fixture.detectChanges();
      expect(selected()).toBe(3);

      key(3, 'ArrowRight');
      fixture.detectChanges();
      expect(selected()).toBe(0);

      key(0, 'ArrowLeft');
      fixture.detectChanges();
      expect(selected()).toBe(3);

      key(3, 'Home');
      fixture.detectChanges();
      expect(selected()).toBe(0);
    });

    it('ignores other keys', () => {
      open(stocked());

      key(0, 'a');
      fixture.detectChanges();

      expect(tabs()[0].getAttribute('aria-selected')).toBe('true');
    });

    it('puts a crop newly added to the data in the right tab with no component change', () => {
      const [apple] = DEFAULT_CROP_DATA.filter((c) => c.id === 'apple_tree');
      const plum = { ...apple, id: 'plum_tree', displayName: 'crop.plum_tree', seedItemId: 'plum_seed', harvestItemId: 'plum' };
      open(stocked(new CropRegistry([...DEFAULT_CROP_DATA, plum])));

      expect(cards()).toContain('Plum Tree');
    });
  });
});
