import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { LevelUnlock } from '@player/index';
import { HudLevelUpComponent, LEVEL_UP_BANNER_MS, LevelUpNotice } from './hud-level-up.component';

const unlock = (id: string): LevelUnlock => ({ kind: 'seed', id, name: { en: id, vi: id }, level: 2 });

describe('HudLevelUpComponent', () => {
  let fixture: ComponentFixture<HudLevelUpComponent>;
  let el: HTMLElement;

  const show = (notice: LevelUpNotice | null): void => {
    fixture.componentRef.setInput('notice', notice);
    fixture.detectChanges();
  };
  const textOf = (selector: string): string | undefined => el.querySelector(selector)?.textContent?.trim();

  beforeEach(async () => {
    await TestBed.configureTestingModule({ declarations: [HudLevelUpComponent] }).compileComponents();
    fixture = TestBed.createComponent(HudLevelUpComponent);
    el = fixture.nativeElement;
  });

  it('shows nothing before the first level-up, in a polite live region', () => {
    show(null);
    expect(el.querySelector('.rxf--level-up')).toBeNull();
    expect(el.getAttribute('role')).toBe('status');
    expect(el.getAttribute('aria-live')).toBe('polite');
  });

  it('shows the new level and what it unlocked', fakeAsync(() => {
    show({ id: 1, level: 2, unlocks: [unlock('Carrot'), unlock('Cow pen')] });
    expect(textOf('.rxf--level-up-title')).toBe('Level 2!');
    expect(textOf('.rxf--level-up-unlocks')).toBe('Unlocked: Carrot, Cow pen');
    tick(LEVEL_UP_BANNER_MS);
  }));

  it('leaves out the unlock line when the level opened nothing', fakeAsync(() => {
    show({ id: 1, level: 7, unlocks: [] });
    expect(textOf('.rxf--level-up-title')).toBe('Level 7!');
    expect(el.querySelector('.rxf--level-up-unlocks')).toBeNull();
    tick(LEVEL_UP_BANNER_MS);
  }));

  it('names four unlocks and counts the rest', fakeAsync(() => {
    show({ id: 1, level: 3, unlocks: ['A', 'B', 'C', 'D', 'E', 'F'].map(unlock) });
    expect(textOf('.rxf--level-up-unlocks')).toBe('Unlocked: A, B, C, D +2 more');
    tick(LEVEL_UP_BANNER_MS);
  }));

  it('goes away after a while, and shows the next level-up again', fakeAsync(() => {
    show({ id: 1, level: 2, unlocks: [] });
    tick(LEVEL_UP_BANNER_MS - 1);
    fixture.detectChanges();
    expect(el.querySelector('.rxf--level-up')).not.toBeNull();
    tick(1);
    fixture.detectChanges();
    expect(el.querySelector('.rxf--level-up')).toBeNull();
    show({ id: 2, level: 3, unlocks: [] });
    expect(textOf('.rxf--level-up-title')).toBe('Level 3!');
    tick(LEVEL_UP_BANNER_MS);
  }));

  it('replaces a banner still on screen with a newer level-up and keeps it for the full time', fakeAsync(() => {
    show({ id: 1, level: 2, unlocks: [] });
    tick(LEVEL_UP_BANNER_MS / 2);
    show({ id: 2, level: 3, unlocks: [] });
    expect(textOf('.rxf--level-up-title')).toBe('Level 3!');
    tick(LEVEL_UP_BANNER_MS - 1);
    fixture.detectChanges();
    expect(el.querySelector('.rxf--level-up')).not.toBeNull();
    tick(1);
  }));
});
