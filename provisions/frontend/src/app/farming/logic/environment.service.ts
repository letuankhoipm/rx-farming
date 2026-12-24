import { EnvironmentConfig, EnvironmentConfigValues } from '../config/environment.config';
import { HeatConfig, SeasonConfig, SeasonConfigValues } from '../config/season.config';
import { STORM_WEATHER } from '../config/weather.config';
import { EventBus } from '../events/planting-events';
import { ActionResult, fail, ok, TimeOfDay, Weather, WeatherState } from '../model/types';
import { Calendar, GameClock, Rng } from '../ports/ports';
import { nextDate, nextSeason, seasonBlend, SeasonDate, weatherOdds } from '../season/season-date';
import { StormService } from '../weather/storm.service';
import { chance, pickWeighted } from './chance';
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
  seasons?: SeasonConfigValues;
}

/** How a scorching day is going: the field needs `needed` watering rounds and got `done` so far. */
export interface HeatState {
  done: number;
  needed: number;
}

/**
 * Weather, time of day and the automatic watering countdown. Holds no timer: the host calls `advance` with the time
 * that passed, so pausing the game is simply not calling it. Midnight does not end the day: only
 * `GrowthService.endDay()` does, and it resets the time to the morning. The weather lasts the whole day and is rolled
 * one day ahead from the chances of the season, so the forecast always comes true. A storm lasts whole days too.
 */
export class EnvironmentService {
  private readonly _watering: WateringService;
  private readonly _storm: StormService;
  private readonly _calendar: Calendar;
  private readonly _bus: EventBus;
  private readonly _rng: Rng;
  private readonly _config: EnvironmentConfigValues;
  private readonly _seasons: SeasonConfigValues;
  private readonly _minutesPerMs: number;

  private _weather: Weather;
  private _tomorrow: Weather;
  private _minute: number;
  private _msToWatering: number;
  /** 0 = due now: the first drops of a shower water at once. */
  private _msToRainWatering = 0;
  private _rainedToday = false;
  private _wateringsToday = 0;

  constructor(deps: EnvironmentServiceDeps) {
    this._watering = deps.watering;
    this._storm = deps.storm;
    this._calendar = deps.calendar;
    this._bus = deps.bus;
    this._rng = deps.rng;
    this._config = deps.config ?? EnvironmentConfig;
    this._seasons = deps.seasons ?? SeasonConfig;
    this._minutesPerMs = MINUTES_PER_DAY / deps.clock.msPerGameDay;
    this._msToWatering = this._config.waterIntervalMs;
    this._minute = this._config.dayStartMinute;
    this._weather = this._rollWeather(this._today, false);
    if (this._weather === STORM_WEATHER) this._startStorm();
    this._tomorrow = this._rollTomorrow();
    deps.bus.on('DayEnded', () => this._startDay());
  }

  public get weather(): Weather {
    return this._weather;
  }

  /** The weather of tomorrow; it always comes true. */
  public get forecast(): Weather {
    return (this._storm.state?.daysLeft ?? 0) > 1 ? STORM_WEATHER : this._tomorrow;
  }

  /** A storm will start tomorrow: the last day to harvest or cover the crops. */
  public get stormComing(): boolean {
    return !this._storm.state && this._tomorrow === STORM_WEATHER;
  }

  /** The watering of a scorching day; `null` on any other day. */
  public get heat(): HeatState | null {
    const heat = this._heat;
    return heat ? { done: Math.min(this._wateringsToday, heat.wateringsNeeded), needed: heat.wateringsNeeded } : null;
  }

  /** Whether the weather waters the field right now, which pauses the automatic watering. */
  public get isRaining(): boolean {
    return this._config.rainWeathers.includes(this._weather);
  }

  /** The weather as plain data, for the save. */
  public get weatherState(): WeatherState {
    const { state } = this._storm;
    const storm = state && { ...state, ...(state.doomed && { doomed: state.doomed.map((crop) => ({ ...crop })) }) };
    return { weather: this._weather, storm, tomorrow: this._tomorrow };
  }

  /** Goes on with a saved weather; a storm does not hit the crops again. */
  public restoreWeather({ weather, storm, tomorrow }: WeatherState): void {
    this._storm.restore(storm);
    this._msToRainWatering = 0;
    this._changeWeather(weather);
    this._tomorrow = tomorrow ?? this._rollTomorrow();
  }

  /** Brings a storm right now (dev tools). */
  public startStorm(): ActionResult {
    if (this._storm.state) return fail('STORM_ACTIVE');
    this._msToRainWatering = 0;
    this._changeWeather(STORM_WEATHER);
    this._tomorrow = this._rollTomorrow();
    return ok();
  }

  /** Changes today's weather (dev tools); a storm starts or ends with it. */
  public forceWeather(weather: Weather): void {
    if (weather === STORM_WEATHER) {
      this.startStorm();
      return;
    }
    this._storm.stop(this._calendar.currentDay);
    this._msToRainWatering = 0;
    this._changeWeather(weather);
    this._tomorrow = this._rollTomorrow();
  }

  /** Rolls tomorrow's weather again, after the date was changed by hand (dev tools). */
  public rollForecast(): void {
    this._tomorrow = this._rollTomorrow();
  }

  /** Days of growth that today is worth: the season times the weather. `GrowthService` reads it when the day ends. */
  public get growthDays(): number {
    const { growthRate } = this._seasons.seasons[this._calendar.currentSeason];
    if (this._rainedToday) return growthRate * this._config.rainGrowthDays;
    const heat = this._heat;
    return heat && this._wateringsToday < heat.wateringsNeeded ? growthRate * heat.dryGrowthRate : growthRate;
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
    this._storm.advance(ms);
  }

  private _advanceClock(minutes: number): void {
    this._minute = (this._minute + minutes) % MINUTES_PER_DAY;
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
    this._wateringsToday += 1 + Math.floor(-next / interval);
    return interval - (-next % interval);
  }

  private _startDay(): void {
    // The new day starts dry, so rain has to wet the soil again straight away.
    this._msToRainWatering = 0;
    this._rainedToday = false;
    this._wateringsToday = 0;
    this._minute = this._config.dayStartMinute;
    this._storm.passDay(this._calendar.currentDay);
    if (!this._storm.state) this._changeWeather(this._tomorrow);
    this._tomorrow = this._rollTomorrow();
  }

  private get _today(): SeasonDate {
    return { season: this._calendar.currentSeason, dayInSeason: this._calendar.dayInSeason };
  }

  private get _heat(): HeatConfig | undefined {
    const { heat } = this._seasons.seasons[this._calendar.currentSeason];
    return heat?.weathers.includes(this._weather) ? heat : undefined;
  }

  private _changeWeather(weather: Weather): void {
    const previous = this._weather;
    this._weather = weather;
    if (weather !== previous) this._bus.emit({ type: 'WeatherChanged', weather, previous });
    if (weather === STORM_WEATHER && !this._storm.state) this._startStorm();
  }

  /** A storm does not outlast its season when the next one has no storms. */
  private _startStorm(): void {
    const { currentDay, currentSeason, dayInSeason, daysPerSeason } = this._calendar;
    const goesOn = (this._seasons.seasons[nextSeason(currentSeason)].weatherChances[STORM_WEATHER] ?? 0) > 0;
    this._storm.start(currentDay, goesOn ? undefined : daysPerSeason - dayInSeason + 1);
  }

  /** No storm right after another one: they would read as one storm that kills twice. */
  private _rollTomorrow(): Weather {
    return this._rollWeather(nextDate(this._today, this._calendar.daysPerSeason), !this._storm.state);
  }

  /** Without `allowStorm` a storm only comes up in a season that has no other weather. */
  private _rollWeather(date: SeasonDate, allowStorm: boolean): Weather {
    const blend = seasonBlend(date, this._calendar.daysPerSeason, this._seasons.transitionDays);
    const { storm, others } = weatherOdds(blend, this._seasons, STORM_WEATHER);
    return allowStorm && chance(this._rng, storm) ? STORM_WEATHER : pickWeighted(this._rng, others);
  }
}
