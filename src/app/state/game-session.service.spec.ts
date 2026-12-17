import { TestBed } from '@angular/core/testing';
import { DemoFarm } from '@modules/farm/views/maps/garden/demo-farm';
import { EnvironmentStore, FARM, GAME_STATE_PROVIDERS, GameSessionService } from './index';

describe('GameSessionService', () => {
  let session: GameSessionService;
  let environment: EnvironmentStore;
  let farm: DemoFarm;
  let now: number;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: GAME_STATE_PROVIDERS });
    session = TestBed.inject(GameSessionService);
    environment = TestBed.inject(EnvironmentStore);
    farm = TestBed.inject(FARM);
    jasmine.clock().install();
    now = 0;
    spyOn(performance, 'now').and.callFake(() => now);
    // The weather is random; rain would pause the countdown.
    setWeather('sunny');
    session.start();
  });

  afterEach(() => {
    session.stop();
    jasmine.clock().uninstall();
  });

  const setWeather = (weather: string) => ((farm.environment as any)._weather = weather);
  const pass = (ms: number): void => {
    for (let t = 0; t < ms; t += 250) {
      now += 250;
      jasmine.clock().tick(250);
    }
  };
  const setHidden = (hidden: boolean): void => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: hidden });
    document.dispatchEvent(new Event('visibilitychange'));
  };
  const plantOne = () => {
    const seedItemId = farm.registry.all()[0].seedItemId;
    farm.planting.till(0, 0);
    farm.planting.plant(0, 0, seedItemId);
    return farm.grid.get(0, 0)!;
  };

  it('waters the crops when the countdown runs out, then starts over', () => {
    const plot = plantOne();
    pass(59_000);
    expect(environment.view().wateringCountdown).toBe(1);
    expect(plot.watered).toBeFalse();
    pass(1_000);
    expect(environment.view().wateringCountdown).toBe(60);
    expect(plot.watered).toBeTrue();
  });

  it('pauses the countdown while it rains, and the rain waters instead', () => {
    const plot = plantOne();
    pass(10_000);
    setWeather('rainy');
    pass(1_000);
    expect(plot.watered).toBeTrue();
    pass(30_000);
    expect(environment.view().isRaining).toBeTrue();
    expect(environment.view().wateringCountdown).toBe(50);
  });

  it('pauses while the tab is hidden and does not count the hidden time', () => {
    pass(10_000);
    setHidden(true);
    pass(30_000);
    setHidden(false);
    delete (document as any).hidden;
    expect(environment.view().wateringCountdown).toBe(50);
    pass(5_000);
    expect(environment.view().wateringCountdown).toBe(45);
  });

  it('releases the timer and the listener when destroyed', () => {
    session.ngOnDestroy();
    pass(5_000);
    document.dispatchEvent(new Event('visibilitychange'));
    pass(5_000);
    expect(farm.environment.wateringCountdown).toBe(60);
  });

  it('moves the date on with every day that ends', () => {
    expect(environment.view().date).toEqual({ day: 1, year: 1 });
    session.endDay();
    expect(environment.view().date).toEqual({ day: 2, year: 1 });
  });

  it('dev: starts a storm at once, and only one', () => {
    session.startStorm();
    expect(environment.weather()).toBe('stormy');
    const { storm } = farm.environment.weatherState;
    session.startStorm();
    expect(farm.environment.weatherState.storm).toEqual(storm);
  });

  it('starts unloaded, and knows when the screen has loaded or failed to', () => {
    expect([session.loaded(), session.loadFailed()]).toEqual([false, false]);
    session.markLoaded();
    expect(session.loaded()).toBeTrue();
    session.markLoadFailed();
    expect(session.loadFailed()).toBeTrue();
  });

  it('keeps the same view while nothing on screen changes', () => {
    pass(250);
    const view = environment.view();
    environment.refresh();
    expect(environment.view()).toBe(view);
  });
});
