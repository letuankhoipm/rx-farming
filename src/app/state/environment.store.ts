import { computed, Inject, Injectable, signal } from '@angular/core';
import { calendarDate, CalendarDate, TimeOfDay, Weather } from '@farming/index';
import { DemoFarm } from '@modules/farm/views/maps/garden/demo-farm';
import { FARM } from './farm.token';

/** What the HUD shows of the environment. */
export interface EnvironmentView {
  date: CalendarDate;
  weather: Weather;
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
  public readonly weather = computed(() => this._view().weather);
  public readonly isRaining = computed(() => this._view().isRaining);

  constructor(@Inject(FARM) private readonly _farm: DemoFarm) {
    // A refresh that changes nothing on screen notifies nobody.
    this._view = signal(this._read(), { equal: (a, b) => JSON.stringify(a) === JSON.stringify(b) });
    this.view = this._view.asReadonly();
  }

  public refresh(): void {
    this._view.set(this._read());
  }

  private _read(): EnvironmentView {
    const { environment, calendar } = this._farm;
    const { weather, isRaining, timeOfDay, wateringCountdown, wateringInterval } = environment;
    return { date: calendarDate(calendar.currentDay), weather, isRaining, timeOfDay, wateringCountdown, wateringInterval };
  }
}
