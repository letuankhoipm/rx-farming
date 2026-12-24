import { SeasonConfig } from '../config/season.config';
import { SEASONS, Season } from '../model/types';
import { nextDate } from '../season/season-date';
import { Calendar, GameClock, Inventory, PlayerStats, Rng } from './ports';

/** Minimal inventory; `maxPerItem` is the stack limit used by `canAdd`. */
export class InMemoryInventory implements Inventory {
  private readonly _items = new Map<string, number>();

  constructor(private readonly _maxPerItem: number = Number.POSITIVE_INFINITY) {}

  public count(itemId: string): number {
    return this._items.get(itemId) ?? 0;
  }

  public remove(itemId: string, n: number): void {
    this._items.set(itemId, Math.max(0, this.count(itemId) - n));
  }

  public canAdd(itemId: string, n: number): boolean {
    return this.count(itemId) + n <= this._maxPerItem;
  }

  public add(itemId: string, n: number): void {
    this._items.set(itemId, this.count(itemId) + n);
  }
}

export class InMemoryPlayerStats implements PlayerStats {
  public xp = 0;

  constructor(
    public energy: number = 100,
    public farmingLevel: number = 1,
  ) {}

  public spendEnergy(n: number): void {
    this.energy -= n;
  }

  public addFarmingXp(n: number): void {
    this.xp += n;
  }
}

export interface InMemoryCalendarOptions {
  day?: number;
  season?: Season;
  /** 1-based position inside the current season. */
  dayInSeason?: number;
  daysPerSeason?: number;
}

export class InMemoryCalendar implements Calendar {
  public currentDay: number;
  public currentSeason: Season;
  public dayInSeason: number;
  public readonly daysPerSeason: number;

  constructor(options: InMemoryCalendarOptions = {}) {
    this.currentDay = options.day ?? 1;
    this.currentSeason = options.season ?? SEASONS[0];
    this.dayInSeason = options.dayInSeason ?? 1;
    this.daysPerSeason = options.daysPerSeason ?? SeasonConfig.daysPerSeason;
  }

  public advanceDay(): void {
    this.currentDay++;
    const next = nextDate({ season: this.currentSeason, dayInSeason: this.dayInSeason }, this.daysPerSeason);
    this.currentSeason = next.season;
    this.dayInSeason = next.dayInSeason;
  }
}

/** Seedable RNG (mulberry32) so tests and replays are deterministic. */
export class SeededRng implements Rng {
  private _state: number;

  constructor(seed: number = 1) {
    this._state = seed >>> 0;
  }

  public int(minInclusive: number, maxInclusive: number): number {
    return minInclusive + Math.floor(this._next() * (maxInclusive - minInclusive + 1));
  }

  private _next(): number {
    this._state = (this._state + 0x6d2b79f5) >>> 0;
    let t = this._state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
}

/** Real-time clock: 1 game day = 20 minutes real-time (1_200_000ms). */
export class RealTimeGameClock implements GameClock {
  public readonly msPerGameDay = 1_200_000; // 20 minutes

  public get now(): number {
    return performance.now();
  }
}

/** Frozen clock for testing: always returns a fixed timestamp. */
export class FrozenGameClock implements GameClock {
  public readonly msPerGameDay = 3600000;

  constructor(private _now: number = 0) {}

  public get now(): number {
    return this._now;
  }

  public advance(ms: number): void {
    this._now += ms;
  }
}
