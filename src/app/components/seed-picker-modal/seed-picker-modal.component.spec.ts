import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SeedOption } from '@core/functions/seed-option.func';
import { SeedPickerModalComponent } from './seed-picker-modal.component';

describe('SeedPickerModalComponent', () => {
  let component: SeedPickerModalComponent;
  let fixture: ComponentFixture<SeedPickerModalComponent>;
  const seeds: SeedOption[] = [
    { cropId: 'carrot', seedItemId: 'carrot_seed', label: 'Carrot', count: 3 },
    { cropId: 'potato', seedItemId: 'potato_seed', label: 'Potato', count: 1 },
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({ declarations: [SeedPickerModalComponent] }).compileComponents();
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
