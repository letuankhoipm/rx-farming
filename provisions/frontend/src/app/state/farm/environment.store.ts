import { computed, Inject, Injectable, signal } from '@angular/core';
import { calendarDate, CalendarDate, HeatState, SeasonBlend, SeasonDate, TimeOfDay, Weather } from '@farming/index';
import { DemoFarm } from '@state/farm/demo-farm';
import { FARM } from './farm.token';

/** What the HUD shows of the environment. */
export interface EnvironmentView {
  date: CalendarDate;
  /** Where the year stands, and how long a season is. */
  season: SeasonDate & { days: number };
  /** How far the look has turned into the next season. */
  blend: SeasonBlend;
  weather: Weather;
  tomorrow: Weather;
  /** A storm starts tomorrow; `uncovered` crops are still at risk. */
  stormComing: boolean;
  uncovered: number;
  /** Watering of a scorching day; `null` on any other. */
  heat: HeatState | null;
  isRaining: boolean;
  timeOfDay: TimeOfDay;
  wateringCountdown: number;
  wateringInterval: number;
}

/** Date, weather, time of day and watering countdown, copied from the domain by `refresh()`. */
@Injectable()
export class EnvironmentStore {
  private readonly _view;

  public readonly view;
  private readonly _weather = computed(() => this._view().weather);
  private readonly _isRaining = computed(() => this._view().isRaining);
  private readonly _isNight = computed(() => this._view().timeOfDay.isNight);
  private readonly _blend = computed(() => this._view().blend, { equal: (a, b) => a.from === b.from && a.to === b.to && a.t === b.t });

  public weather(): Weather {
    return this._weather();
  }

  public isRaining(): boolean {
    return this._isRaining();
  }

  public isNight(): boolean {
    return this._isNight();
  }

  /** Changes once a day at most: a new object every refresh would redraw the seasons all the time. */
  public blend(): SeasonBlend {
    return this._blend();
  }

  constructor(@Inject(FARM) private readonly _farm: DemoFarm) {
    // A refresh that changes nothing on screen notifies nobody.
    this._view = signal(this._read(), { equal: (a, b) => JSON.stringify(a) === JSON.stringify(b) });
    this.view = this._view.asReadonly();
  }

  public refresh(): void {
    this._view.set(this._read());
  }

  private _read(): EnvironmentView {
    const { environment, calendar, covers } = this._farm;
    const { weather, forecast, stormComing, heat, isRaining, timeOfDay, wateringCountdown, wateringInterval } = environment;
    return {
      date: calendarDate(calendar.currentDay),
      season: { season: calendar.currentSeason, dayInSeason: calendar.dayInSeason, days: calendar.daysPerSeason },
      blend: calendar.blend,
      weather,
      tomorrow: forecast,
      stormComing,
      uncovered: stormComing ? covers.uncoveredCount : 0,
      heat,
      isRaining,
      timeOfDay,
      wateringCountdown,
      wateringInterval,
    };
  }
}
