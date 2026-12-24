import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HudCurrencyComponent } from './hud-currency.component';

describe('HudCurrencyComponent', () => {
  let fixture: ComponentFixture<HudCurrencyComponent>;
  let el: HTMLElement;

  const render = (amount: number): HTMLElement => {
    fixture.componentRef.setInput('amount', amount);
    fixture.detectChanges();
    return el.querySelector('.rxf--currency-amount')!;
  };

  const animation = (amount: HTMLElement): string => getComputedStyle(amount).animationName;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ declarations: [HudCurrencyComponent] }).compileComponents();
    fixture = TestBed.createComponent(HudCurrencyComponent);
    fixture.componentRef.setInput('name', 'Denarius');
    fixture.componentRef.setInput('icon', '/assets/icons/currency/silver.png');
    el = fixture.nativeElement;
  });

  it('shows the icon and the short amount', () => {
    expect(render(1250).textContent).toBe('1,25K');
    expect(el.querySelector('img')!.getAttribute('src')).toBe('/assets/icons/currency/silver.png');
  });

  it('has the full amount and the name in the tooltip and the accessible name', () => {
    render(3_400_000);
    expect(el.title).toBe('3.400.000 Denarius');
    expect(el.getAttribute('aria-label')).toBe('3.400.000 Denarius');
  });

  it('reads 0 for NaN and undefined', () => {
    expect(render(NaN).textContent).toBe('0');
    expect(render(undefined as unknown as number).textContent).toBe('0');
    expect(el.title).toBe('0 Denarius');
  });

  it('shows a negative amount with its sign', () => {
    expect(render(-1250).textContent).toBe('-1,25K');
  });

  it('does not animate the first amount', () => {
    expect(animation(render(5))).toBe('none');
  });

  it('animates every change from the start', () => {
    render(5);
    const names = [6, 7, 8].map((amount) => animation(render(amount)));
    expect(names).not.toContain('none');
    // The browser restarts an animation only when its name changes.
    expect(names[1]).not.toBe(names[0]);
    expect(names[2]).not.toBe(names[1]);
  });

  it('does not animate when the amount stays the same', () => {
    render(5);
    expect(animation(render(5))).toBe('none');
  });
});
