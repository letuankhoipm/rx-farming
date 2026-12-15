import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { toRoman } from '@core/functions/roman.func';
import { CalendarDate, TimeOfDay, Weather } from '@farming/index';

const ICON_FOLDER = '/assets/icons/env';
const URGENT_SECONDS = 10;

interface EnvIcon {
  src: string;
  label: string;
}

const icon = (name: string, label: string): EnvIcon => ({ src: `${ICON_FOLDER}/${name}.png`, label });

const WEATHER_ICONS: Readonly<Record<Weather, EnvIcon>> = {
  sunny: icon('sunny', 'Sunny'),
  cloudy: icon('cloudy', 'Cloudy'),
  rainy: icon('rainy', 'Rainy'),
  stormy: icon('stormy', 'Stormy'),
  snowy: icon('snowy', 'Snowy'),
};
const CLEAR_NIGHT = icon('clear', 'Clear');
const DAY = icon('day', 'Day');
const NIGHT = icon('night', 'Night');

/** HUD with the date, the weather, the time of day and the countdown to the next automatic watering. Display only. */
@Component({
  selector: 'env-control',
  templateUrl: './env-control.component.html',
  styleUrls: ['./env-control.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
  host: { id: 'env-control', role: 'group', 'aria-label': 'Environment', '[class.env-control--night]': 'timeOfDay.isNight' },
})
export class EnvControlComponent {
  @Input({ required: true }) date!: CalendarDate;
  @Input({ required: true }) weather!: Weather;
  @Input({ required: true }) timeOfDay!: TimeOfDay;
  /** Seconds until the next watering. */
  @Input({ required: true }) wateringCountdown!: number;
  /** Seconds between two waterings: the full length of the bar. */
  @Input({ required: true }) wateringInterval!: number;

  /** It rains: the countdown stands still and the rain waters instead. */
  @Input() wateringPaused = false;

  public readonly waterIcon = icon('water', 'Next watering');

  /** "Day 1, I A.D", "Days 2, I A.D": the day in Arabic numerals, the year in Roman ones. */
  public get dateLabel(): string {
    const { day, year } = this.date;
    return `${day === 1 ? 'Day' : 'Days'} ${day}, ${toRoman(year)} A.D`;
  }

  /** A cloudless sky has no sun at night. */
  public get weatherIcon(): EnvIcon {
    return this.weather === 'sunny' && this.timeOfDay.isNight ? CLEAR_NIGHT : WEATHER_ICONS[this.weather];
  }

  public get dayIcon(): EnvIcon {
    return this.timeOfDay.isNight ? NIGHT : DAY;
  }

  public get clock(): string {
    return `${pad(this.timeOfDay.hour)}:${pad(this.timeOfDay.minute)}`;
  }

  public get countdown(): string {
    if (this.wateringPaused) return 'Paused';
    return `${Math.floor(this.wateringCountdown / 60)}:${pad(this.wateringCountdown % 60)}`;
  }

  public get isUrgent(): boolean {
    return !this.wateringPaused && this.wateringCountdown <= URGENT_SECONDS;
  }

  public get remainingPercent(): number {
    return Math.min(100, Math.max(0, (this.wateringCountdown / this.wateringInterval) * 100));
  }
}

function pad(value: number): string {
  return `${value}`.padStart(2, '0');
}
