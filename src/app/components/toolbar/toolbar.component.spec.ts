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
    expect(fixture.nativeElement.querySelectorAll('button').length).toBe(5);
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
});
