import { SeasonConfig, SeasonConfigValues } from '../config/season.config';
import { EventBus, PlantingEventOf } from '../events/planting-events';
import { Season, SeasonState } from '../model/types';
import { Calendar } from '../ports/ports';
import { nextDate, nextSeason, SeasonBlend, seasonBlend } from './season-date';

export interface SeasonManagerDeps {
  bus: EventBus;
  config?: SeasonConfigValues;
  /** Where the game starts; day 1 of spring when left out. */
  start?: SeasonState;
}

/**
 * The game's calendar: spring → summer → autumn → winter, `daysPerSeason` days each, over and over. Only
 * `GrowthService.endDay()` moves it on. Once that day is settled it announces `DayChanged` and, on the first day of a
 * season, `SeasonChanged`, on the bus; `onDayChanged` and `onSeasonChanged` are shorthands for listening to them.
 */
export class SeasonManager implements Calendar {
  private readonly _bus: EventBus;
  private readonly _config: SeasonConfigValues;
  private _state: SeasonState;

  constructor({ bus, config = SeasonConfig, start = { day: 1, season: 'spring', dayInSeason: 1 } }: SeasonManagerDeps) {
    this._bus = bus;
    this._config = config;
    this._state = { ...start };
    bus.on('DayEnded', ({ seasonChanged, season }) => {
      this._bus.emit({ type: 'DayChanged', ...this._state });
      if (seasonChanged) this._bus.emit({ type: 'SeasonChanged', season, previous: this._previous(season) });
    });
  }

  public get currentDay(): number {
    return this._state.day;
  }

  public get currentSeason(): Season {
    return this._state.season;
  }

  public get dayInSeason(): number {
    return this._state.dayInSeason;
  }

  public get daysPerSeason(): number {
    return this._config.daysPerSeason;
  }

  /** How far the look of today has already turned into the next season. */
  public get blend(): SeasonBlend {
    return seasonBlend(this._state, this.daysPerSeason, this._config.transitionDays);
  }

  /** The date as plain data, for the save. */
  public get state(): SeasonState {
    return { ...this._state };
  }

  /** Goes on from a saved date. A season that became shorter since then is on its last day. */
  public restore(state: SeasonState): void {
    this._state = { ...state, dayInSeason: Math.min(state.dayInSeason, this.daysPerSeason) };
  }

  public advanceDay(): void {
    this._state = { day: this._state.day + 1, ...nextDate(this._state, this.daysPerSeason) };
  }

  /**
   * Dev tools: moves the date, with nothing happening on the skipped days, to the eve of the next `season`, so that
   * ending the day starts it like any other.
   */
  public skipToEveOf(season: Season): void {
    while (this.dayInSeason !== this.daysPerSeason || nextSeason(this.currentSeason) !== season) this.advanceDay();
  }

  /** Returns an unsubscribe function. */
  public onDayChanged(handler: (event: PlantingEventOf<'DayChanged'>) => void): () => void {
    return this._bus.on('DayChanged', handler);
  }

  /** Returns an unsubscribe function. */
  public onSeasonChanged(handler: (event: PlantingEventOf<'SeasonChanged'>) => void): () => void {
    return this._bus.on('SeasonChanged', handler);
  }

  private _previous(season: Season): Season {
    let previous = season;
    while (nextSeason(previous) !== season) previous = nextSeason(previous);
    return previous;
  }
}
