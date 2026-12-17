import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';

import { GameLoadingComponent } from './game-loading.component';

describe('GameLoadingComponent', () => {
  let component: GameLoadingComponent;
  let fixture: ComponentFixture<GameLoadingComponent>;
  let finished: jasmine.Spy;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ declarations: [GameLoadingComponent] }).compileComponents();
    fixture = TestBed.createComponent(GameLoadingComponent);
    component = fixture.componentInstance;
    component.title = 'RxFarming';
    finished = jasmine.createSpy('finished');
    component.finished.subscribe(finished);
  });

  const text = (selector: string) => fixture.nativeElement.querySelector(selector).textContent.trim();
  const bar = () => fixture.nativeElement.querySelector('[role="progressbar"]') as HTMLElement;
  const set = (name: 'ready' | 'failed' | 'durationMs' | 'messages', value: unknown) => fixture.componentRef.setInput(name, value);

  it('starts at 0% with the first status and the game title', () => {
    fixture.detectChanges();
    expect(text('.rxf--loading-sign')).toBe('RxFarming');
    expect(text('.rxf--loading-percent')).toBe('0%');
    expect(bar().getAttribute('aria-valuenow')).toBe('0');
    expect(text('.rxf--loading-meta span')).toBe('Plowing the fields...');
    expect(fixture.nativeElement.querySelectorAll('.rxf--loading-block').length).toBe(10);
    expect(fixture.nativeElement.querySelectorAll('.rxf--on').length).toBe(0);
    fixture.destroy();
  });

  it('fills the bar and moves through the status messages', fakeAsync(() => {
    set('durationMs', 2000);
    fixture.detectChanges();
    tick(1000);
    fixture.detectChanges();
    expect(component.percent()).toBeGreaterThan(40);
    expect(component.percent()).toBeLessThan(60);
    expect(bar().getAttribute('aria-valuenow')).toBe(String(component.percent()));
    expect(text('.rxf--loading-meta span')).toBe('Feeding the chickens...');
    tick(900);
    fixture.detectChanges();
    expect(text('.rxf--loading-meta span')).toBe('Harvest time!');
    tick(200);
  }));

  it('lights one block for every 10% and grows a seed into a sprout and then a rice plant', fakeAsync(() => {
    set('durationMs', 2000);
    const plant = () => fixture.nativeElement.querySelector('.rxf--loading-plant').dataset['stage'];
    fixture.detectChanges();
    expect(plant()).toBe('seed');
    tick(1000);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.rxf--on').length).toBe(component.filled());
    expect(component.filled()).toBe(Math.floor(component.percent() / 10));
    expect(plant()).toBe('sprout');
    tick(1100);
    fixture.detectChanges();
    expect(plant()).toBe('rice');
    expect(fixture.nativeElement.querySelectorAll('.rxf--on').length).toBe(10);
  }));

  it('stays for at least its duration even when the game is ready at once', fakeAsync(() => {
    fixture.detectChanges();
    tick(3900);
    expect(finished).not.toHaveBeenCalled();
    tick(200);
    fixture.detectChanges();
    expect(text('.rxf--loading-percent')).toBe('100%');
    expect(finished).toHaveBeenCalledTimes(1);
    tick(1000);
    expect(finished).toHaveBeenCalledTimes(1);
  }));

  it('waits at 90% while the game is not ready, and finishes once it is', fakeAsync(() => {
    set('ready', false);
    fixture.detectChanges();
    tick(10_000);
    expect(component.percent()).toBe(90);
    expect(finished).not.toHaveBeenCalled();
    set('ready', true);
    tick(100);
    expect(component.percent()).toBe(100);
    expect(finished).toHaveBeenCalledTimes(1);
  }));

  it('does not skip the minimum time when the game becomes ready early', fakeAsync(() => {
    set('ready', false);
    fixture.detectChanges();
    tick(500);
    set('ready', true);
    tick(1000);
    expect(finished).not.toHaveBeenCalled();
    tick(2600);
    expect(finished).toHaveBeenCalledTimes(1);
  }));

  it('stops and asks for a reload when loading failed', fakeAsync(() => {
    set('ready', false);
    fixture.detectChanges();
    tick(500);
    set('failed', true);
    tick(10_000);
    fixture.detectChanges();
    expect(text('.rxf--loading-meta span')).toBe('The farm would not load. Please reload the page.');
    expect(component.percent()).toBeLessThan(90);
    expect(finished).not.toHaveBeenCalled();
  }));

  it('takes its duration and messages from the inputs', fakeAsync(() => {
    set('durationMs', 500);
    set('messages', ['One', 'Two']);
    fixture.detectChanges();
    tick(300);
    expect(component.status()).toBe('Two');
    tick(300);
    expect(finished).toHaveBeenCalledTimes(1);
  }));

  it('keeps the keys from the screens behind it, and lets them through again once it is gone', fakeAsync(() => {
    const behind = jasmine.createSpy('behind');
    document.addEventListener('keydown', behind);
    fixture.detectChanges();
    document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit1', bubbles: true }));
    expect(behind).not.toHaveBeenCalled();
    fixture.destroy();
    document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit1', bubbles: true }));
    expect(behind).toHaveBeenCalledTimes(1);
    document.removeEventListener('keydown', behind);
  }));

  it('stops counting when it is destroyed before the end', fakeAsync(() => {
    fixture.detectChanges();
    tick(500);
    fixture.destroy();
    tick(5000);
    expect(finished).not.toHaveBeenCalled();
  }));
});
