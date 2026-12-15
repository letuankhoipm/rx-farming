import { EnvironmentConfig, EnvironmentConfigValues } from '../config/environment.config';
import { EventBus } from '../events/planting-events';
import { TimeOfDay, Weather } from '../model/types';
import { Calendar, GameClock, Rng } from '../ports/ports';
import { WateringService } from './watering.service';

const MINUTES_PER_DAY = 24 * 60;

export interface EnvironmentServiceDeps {
  watering: WateringService;
  calendar: Calendar;
  clock: Pick<GameClock, 'msPerGameDay'>;
  rng: Rng;
  bus: EventBus;
  config?: EnvironmentConfigValues;
}

/**
 * Weather, time of day and the automatic watering countdown. Holds no timer: the host calls `advance` with the time
 * that passed, so pausing the game is simply not calling it. Midnight does not end the day: only
 * `GrowthService.endDay()` does, and it resets the time to the morning.
 */
export class EnvironmentService {
  private readonly _watering: WateringService;
  private readonly _calendar: Calendar;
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
    this._calendar = deps.calendar;
    this._rng = deps.rng;
    this._config = deps.config ?? EnvironmentConfig;
    this._minutesPerMs = MINUTES_PER_DAY / deps.clock.msPerGameDay;
    this._msToWatering = this._config.waterIntervalMs;
    this._minute = this._config.dayStartMinute;
    this._minutesToWeather = this._config.weatherChangeMinutes;
    this._weather = this._rollWeather();
    deps.bus.on('DayEnded', () => this._startDay());
  }

  public get weather(): Weather {
    return this._weather;
  }

  /** Whether the weather waters the field right now, which pauses the automatic watering. */
  public get isRaining(): boolean {
    return this._config.rainWeathers.includes(this._weather);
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
    this._weather = this._rollWeather();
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
    this._watering.waterAll();
    return interval - (-next % interval);
  }

  private _startDay(): void {
    // The new day starts dry, so rain has to wet the soil again straight away.
    this._msToRainWatering = 0;
    this._rainedToday = false;
    this._minute = this._config.dayStartMinute;
    this._minutesToWeather = this._config.weatherChangeMinutes;
    this._weather = this._rollWeather();
  }

  private _rollWeather(): Weather {
    const weights = Object.entries(this._config.weatherBySeason[this._calendar.currentSeason]) as [Weather, number][];
    const total = weights.reduce((sum, [, weight]) => sum + weight, 0);
    let roll = this._rng.int(1, total);
    return weights.find(([, weight]) => (roll -= weight) <= 0)![0];
  }
}
