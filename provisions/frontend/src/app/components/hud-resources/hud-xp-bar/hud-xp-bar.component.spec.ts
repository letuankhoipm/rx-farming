import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HudXpBarComponent } from './hud-xp-bar.component';

describe('HudXpBarComponent', () => {
  let fixture: ComponentFixture<HudXpBarComponent>;
  let el: HTMLElement;

  const render = (xp: number, xpToNext: number): void => {
    fixture.componentRef.setInput('xp', xp);
    fixture.componentRef.setInput('xpToNext', xpToNext);
    fixture.detectChanges();
  };
  const textOf = (selector: string): string | undefined => el.querySelector(selector)?.textContent;
  const expectPercent = (percent: number): void => {
    expect(el.querySelector<HTMLElement>('.rxf--xp-fill')!.style.width).toBe(`${percent}%`);
    expect(el.getAttribute('aria-valuenow')).toBe(`${percent}`);
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({ declarations: [HudXpBarComponent] }).compileComponents();
    fixture = TestBed.createComponent(HudXpBarComponent);
    el = fixture.nativeElement;
  });

  it('is a progress bar with the full XP in the tooltip and the accessible value', () => {
    render(1250, 5000);
    expect(el.getAttribute('role')).toBe('progressbar');
    expect(el.getAttribute('aria-valuemin')).toBe('0');
    expect(el.getAttribute('aria-valuemax')).toBe('100');
    expectPercent(25);
    expect(textOf('.rxf--xp-text')).toBe('1,25K / 5K');
    expect(el.getAttribute('aria-valuetext')).toBe('1.250 / 5.000 XP');
    expect(el.title).toBe('1.250 / 5.000 XP');
  });

  it('is empty at 0 XP', () => {
    render(0, 500);
    expectPercent(0);
  });

  it('is full when the XP reaches what the level takes', () => {
    render(500, 500);
    expectPercent(100);
  });

  it('stops at 100% when the XP goes beyond it', () => {
    render(620, 500);
    expectPercent(100);
  });

  it('stops at 0% for negative XP', () => {
    render(-20, 500);
    expectPercent(0);
  });

  it('is full and reads MAX at the highest level (xpToNext = 0), without dividing by 0', () => {
    render(0, 0);
    expectPercent(100);
    expect(textOf('.rxf--xp-max')).toBe('MAX');
    expect(textOf('.rxf--xp-text')).toBeUndefined();
    expect(el.getAttribute('aria-valuetext')).toBe('MAX');
  });

  it('is empty, not MAX, for NaN and undefined', () => {
    render(NaN, undefined as unknown as number);
    expectPercent(0);
    expect(textOf('.rxf--xp-text')).toBe('0 / 0');
  });
});
