import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ToolbarComponent } from './toolbar.component';

describe('ToolbarComponent', () => {
  let component: ToolbarComponent;
  let fixture: ComponentFixture<ToolbarComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [ ToolbarComponent ]
    })
    .compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(ToolbarComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('has no watering button: crops are watered automatically', () => {
    expect(fixture.nativeElement.textContent).not.toMatch(/water/i);
    expect(fixture.nativeElement.querySelectorAll('button').length).toBe(6);
  });

  it('emits $seeding when the SEEDING button is clicked', () => {
    let emitted: boolean | undefined;
    component.$seeding.subscribe((v) => (emitted = v));

    const button = Array.from<HTMLButtonElement>(fixture.nativeElement.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('SEEDING'),
    );
    button?.click();
    expect(emitted).toBeTrue();
  });

  it('emits $harvesting when the HARVESTING button is clicked', () => {
    let emitted = false;
    component.$harvesting.subscribe((v) => (emitted = v));
    Array.from<HTMLButtonElement>(fixture.nativeElement.querySelectorAll('button')).find((b) => b.textContent?.includes('HARVESTING'))!.click();
    expect(emitted).toBeTrue();
  });

  it('toggles the remove tool and shows whether it is on', () => {
    const emitted: boolean[] = [];
    component.$remove.subscribe((v) => emitted.push(v));
    const button = Array.from<HTMLButtonElement>(fixture.nativeElement.querySelectorAll('button')).find((b) => b.textContent?.includes('REMOVE'))!;
    expect(button.getAttribute('aria-pressed')).toBe('false');
    button.click();
    fixture.componentRef.setInput('removing', true);
    fixture.detectChanges();
    expect(button.getAttribute('aria-pressed')).toBe('true');
    button.click();
    expect(emitted).toEqual([true, false]);
  });

  it('opens the warehouse and shows how many items are in stock', () => {
    const button = Array.from<HTMLButtonElement>(fixture.nativeElement.querySelectorAll('button')).find((b) => b.textContent?.includes('WAREHOUSE'))!;
    expect(button.querySelector('.rxf--tool-count')).toBeNull();
    fixture.componentRef.setInput('warehouseCount', 12);
    fixture.detectChanges();
    expect(button.querySelector('.rxf--tool-count')!.textContent).toBe('12');

    let emitted = false;
    component.$warehouse.subscribe((v) => (emitted = v));
    button.click();
    expect(emitted).toBeTrue();
  });
});
