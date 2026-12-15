import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SeedIconModule } from '@components/seed-icon/seed-icon.module';
import { SeedIcon } from '@core/functions/seed-icon.func';
import { SeedOption } from '@core/functions/seed-option.func';
import { SeedPickerModalComponent } from './seed-picker-modal.component';

describe('SeedPickerModalComponent', () => {
  let component: SeedPickerModalComponent;
  let fixture: ComponentFixture<SeedPickerModalComponent>;
  const icon = (cropId: string, form: SeedIcon['form']): SeedIcon => ({ image: `/assets/icons/crops/${cropId}.png`, form, trunk: '#7a4a21', leaf: '#4f9d3a', leafLight: '#8fc07f', leafDark: '#397029', fruit: '#d63a2f', fruitShape: 'round' });
  const seeds: SeedOption[] = [
    { cropId: 'carrot', seedItemId: 'carrot_seed', label: 'Carrot', count: 3, icon: icon('carrot', 'sprout') },
    { cropId: 'potato', seedItemId: 'potato_seed', label: 'Potato', count: 1, icon: icon('potato', 'tree') },
  ];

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

  it('shows the title and one row per warehouse seed when open', () => {
    component.open = true;
    component.seeds = seeds;
    fixture.detectChanges();

    expect(el().querySelector('.modal-title')?.textContent).toContain('Choose the plant to seed');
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
});
