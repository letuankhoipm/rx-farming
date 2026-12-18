import { Inject, Injectable, NgZone, OnDestroy, signal } from '@angular/core';
import { Season, Weather } from '@farming/index';
import { DemoFarm } from '@modules/farm/views/maps/garden/demo-farm';
import { EnvironmentStore } from './environment.store';
import { FARM } from './farm.token';

/** How often the environment clock moves; short enough that each second of the countdown shows on time. */
const CLOCK_TICK_MS = 250;

/** Runs the game: moves the environment clock and ends days, then brings `EnvironmentStore` up to date. */
@Injectable()
export class GameSessionService implements OnDestroy {
  private _clockTimer: ReturnType<typeof setInterval> | null = null;
  private _lastTick = 0;
  private readonly _loaded = signal(false);
  private readonly _loadFailed = signal(false);
  private readonly _paused = signal(false);

  /** The screen has loaded what it draws with (the farm view reports it); the loading screen waits for this. */
  public readonly loaded = this._loaded.asReadonly();
  public readonly loadFailed = this._loadFailed.asReadonly();
  /** The player paused the game (the control panel is open); like a hidden tab, the paused time does not count. */
  public readonly paused = this._paused.asReadonly();

  constructor(
    @Inject(FARM) private readonly _farm: DemoFarm,
    private readonly _environment: EnvironmentStore,
    private readonly _zone: NgZone,
  ) {}

  public start(): void {
    // Outside the zone, so a tick that changes nothing on screen costs no change detection; a signal that changes asks for it itself.
    this._zone.runOutsideAngular(() => {
      document.addEventListener('visibilitychange', this._onVisibility);
      this._onVisibility();
    });
  }

  public setPaused(paused: boolean): void {
    this._paused.set(paused);
    this._zone.runOutsideAngular(() => this._onVisibility());
  }

  public markLoaded(): void {
    this._loaded.set(true);
  }

  public markLoadFailed(): void {
    this._loadFailed.set(true);
  }

  public stop(): void {
    document.removeEventListener('visibilitychange', this._onVisibility);
    this._stopClock();
  }

  public ngOnDestroy(): void {
    this.stop();
  }

  public endDay(): void {
    this._farm.growth.endDay();
    this._environment.refresh();
  }

  /** Dev only: a storm right away instead of waiting for one. */
  public startStorm(): void {
    this._farm.environment.startStorm();
    this._environment.refresh();
  }

  /** Dev only: lets days pass at once; each gets the watering it needs, so the crops live on. */
  public skipDays(days: number): void {
    const { environment, growth } = this._farm;
    for (let i = 0; i < days; i++) {
      environment.advance(environment.wateringInterval * 1000 * (environment.heat?.needed ?? 1));
      growth.endDay();
    }
    this._environment.refresh();
  }

  /** Dev only: jumps ahead to the first day of `season`. The days in between do not happen. */
  public skipToSeason(season: Season): void {
    this._farm.calendar.skipToEveOf(season);
    this._farm.environment.rollForecast();
    this.skipDays(1);
  }

  /** Dev only: changes today's weather. */
  public forceWeather(weather: Weather): void {
    this._farm.environment.forceWeather(weather);
    this._environment.refresh();
  }

  /** A hidden tab pauses the game: the timer is released and the hidden time does not count. */
  private readonly _onVisibility = (): void => {
    if (document.hidden || this._paused()) this._stopClock();
    else this._startClock();
  };

  private _startClock(): void {
    if (this._clockTimer !== null) return;
    this._lastTick = performance.now();
    this._clockTimer = setInterval(() => this._tickClock(), CLOCK_TICK_MS);
  }

  private _stopClock(): void {
    if (this._clockTimer === null) return;
    clearInterval(this._clockTimer);
    this._clockTimer = null;
  }

  private _tickClock(): void {
    const now = performance.now();
    this._farm.environment.advance(now - this._lastTick);
    this._lastTick = now;
    this._environment.refresh();
  }
}
