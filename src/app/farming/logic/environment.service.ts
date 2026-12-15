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

  /**
   * Rain does not change the schedule: a round that falls due while it rains still runs and counts as one watering.
   * Watering is free, so skipping it would gain nothing and would make the countdown end without any water.
   */
  private _advanceWatering(ms: number): void {
    this._msToWatering -= ms;
    if (this._msToWatering > 0) return;
    // After a long gap several rounds are due at once; they would all leave the same state, so one is enough.
    const { waterIntervalMs } = this._config;
    this._msToWatering = waterIntervalMs - (-this._msToWatering % waterIntervalMs);
    this._watering.waterAll();
  }

  private _startDay(): void {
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
