import { EnvironmentConfig, EnvironmentConfigValues } from '../config/environment.config';
import { STORM_WEATHER } from '../config/weather.config';
import { EventBus } from '../events/planting-events';
import { ActionResult, fail, ok, TimeOfDay, Weather, WeatherState } from '../model/types';
import { Calendar, GameClock, Rng } from '../ports/ports';
import { StormService } from '../weather/storm.service';
import { WateringService } from './watering.service';

const MINUTES_PER_DAY = 24 * 60;

export interface EnvironmentServiceDeps {
  watering: WateringService;
  storm: StormService;
  calendar: Calendar;
  clock: Pick<GameClock, 'msPerGameDay'>;
  rng: Rng;
  bus: EventBus;
  config?: EnvironmentConfigValues;
}

/**
 * Weather, time of day and the automatic watering countdown. Holds no timer: the host calls `advance` with the time
 * that passed, so pausing the game is simply not calling it. Midnight does not end the day: only
 * `GrowthService.endDay()` does, and it resets the time to the morning. A storm only starts when a day does, and then
 * lasts whole days.
 */
export class EnvironmentService {
  private readonly _watering: WateringService;
  private readonly _storm: StormService;
  private readonly _calendar: Calendar;
  private readonly _bus: EventBus;
  private readonly _rng: Rng;
  private readonly _config: EnvironmentConfigValues;
  private readonly _minutesPerMs: number;

  private _weather: Weather;
  private _minute: number;
  private _minutesToWeather: number;
  private _msToWatering: number;
  /** 0 = due now: the first drops of a shower water at once. */
  private _msToRainWatering = 0;
  private _rainedToday = false;

  constructor(deps: EnvironmentServiceDeps) {
    this._watering = deps.watering;
    this._storm = deps.storm;
    this._calendar = deps.calendar;
    this._bus = deps.bus;
    this._rng = deps.rng;
    this._config = deps.config ?? EnvironmentConfig;
    this._minutesPerMs = MINUTES_PER_DAY / deps.clock.msPerGameDay;
    this._msToWatering = this._config.waterIntervalMs;
    this._minute = this._config.dayStartMinute;
    this._minutesToWeather = this._config.weatherChangeMinutes;
    this._weather = this._rollWeather(false);
    if (this._weather === STORM_WEATHER) this._storm.start(this._calendar.currentDay);
    deps.bus.on('DayEnded', () => this._startDay());
  }

  public get weather(): Weather {
    return this._weather;
  }

  /** Whether the weather waters the field right now, which pauses the automatic watering. */
  public get isRaining(): boolean {
    return this._config.rainWeathers.includes(this._weather);
  }

  /** The weather as plain data, for the save. */
  public get weatherState(): WeatherState {
    const { state } = this._storm;
    return { weather: this._weather, storm: state && { ...state } };
  }

  /** Goes on with a saved weather; a storm does not hit the crops again. */
  public restoreWeather({ weather, storm }: WeatherState): void {
    this._storm.restore(storm);
    this._minutesToWeather = this._config.weatherChangeMinutes;
    this._msToRainWatering = 0;
    this._changeWeather(weather);
  }

  /** Brings a storm right now (dev tools). */
  public startStorm(): ActionResult {
    if (this._storm.state) return fail('STORM_ACTIVE');
    this._msToRainWatering = 0;
    this._changeWeather(STORM_WEATHER);
    return ok();
  }

  /** Days of growth that today is worth; `GrowthService` reads it when the day ends. */
  public get growthDays(): number {
    return this._rainedToday ? this._config.rainGrowthDays : 1;
  }

  public get timeOfDay(): TimeOfDay {
    const { dayStartMinute, nightStartMinute } = this._config;
    const minute = Math.floor(this._minute);
    return {
      hour: Math.floor(minute / 60),
      minute: minute % 60,
      isNight: minute < dayStartMinute || minute >= nightStartMinute,
    };
  }

  /** Whole seconds until the next watering, from the full interval down to 1. */
  public get wateringCountdown(): number {
    return Math.ceil(this._msToWatering / 1000);
  }

  /** Seconds between two waterings. */
  public get wateringInterval(): number {
    return this._config.waterIntervalMs / 1000;
  }

  /** Moves the environment forward by `ms` of real time. */
  public advance(ms: number): void {
    if (!(ms > 0)) return;
    this._advanceClock(ms * this._minutesPerMs);
    this._advanceWatering(ms);
  }

  private _advanceClock(minutes: number): void {
    this._minute = (this._minute + minutes) % MINUTES_PER_DAY;
    this._minutesToWeather -= minutes;
    if (this._minutesToWeather > 0) return;
    this._minutesToWeather = this._config.weatherChangeMinutes;
    if (!this._storm.state) this._changeWeather(this._rollWeather(false));
  }

  /** The automatic countdown stands still while it rains and goes on from there afterwards. */
  private _advanceWatering(ms: number): void {
    const { waterIntervalMs, rainWateringRate } = this._config;
    if (this.isRaining) {
      this._rainedToday = true;
      this._msToRainWatering = this._countDown(this._msToRainWatering, ms, waterIntervalMs / rainWateringRate);
    } else {
      this._msToRainWatering = 0;
      this._msToWatering = this._countDown(this._msToWatering, ms, waterIntervalMs);
    }
  }

  /** Returns the time left until the next round, after watering if one fell due. */
  private _countDown(left: number, ms: number, interval: number): number {
    const next = left - ms;
    if (next > 0) return next;
    // After a long gap several rounds are due at once; they would all leave the same state, so one is enough.
    this._watering.waterAll(this._storm.state !== null);
    return interval - (-next % interval);
  }

  private _startDay(): void {
    // The new day starts dry, so rain has to wet the soil again straight away.
    this._msToRainWatering = 0;
    this._rainedToday = false;
    this._minute = this._config.dayStartMinute;
    this._minutesToWeather = this._config.weatherChangeMinutes;
    const stormPassed = this._storm.passDay(this._calendar.currentDay);
    // No storm right after another one: they would read as one storm that kills twice.
    if (!this._storm.state) this._changeWeather(this._rollWeather(!stormPassed));
  }

  private _changeWeather(weather: Weather): void {
    const previous = this._weather;
    this._weather = weather;
    if (weather !== previous) this._bus.emit({ type: 'WeatherChanged', weather, previous });
    if (weather === STORM_WEATHER && !this._storm.state) this._storm.start(this._calendar.currentDay);
  }

  /** Without `allowStorm` a storm only comes up in a season that has no other weather. */
  private _rollWeather(allowStorm: boolean): Weather {
    const all = Object.entries(this._config.weatherBySeason[this._calendar.currentSeason]) as [Weather, number][];
    const calm = all.filter(([weather]) => weather !== STORM_WEATHER);
    const weights = allowStorm || calm.length === 0 ? all : calm;
    const total = weights.reduce((sum, [, weight]) => sum + weight, 0);
    let roll = this._rng.int(1, total);
    return weights.find(([, weight]) => (roll -= weight) <= 0)![0];
  }
}
