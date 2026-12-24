import { ChangeDetectionStrategy, Component, EventEmitter, HostListener, Input, Output } from '@angular/core';
import { isEditableTarget } from '@core/input/pan-controller.func';
import { nextSeason, Season, SEASONS, Weather, WEATHERS } from '@farming/index';

/**
 * Dev tools of the seasons: skip days, jump to a season, change the weather. Keys: N = next day, M = next season,
 * B = next weather. It only reports what was asked for; show it in development builds only.
 */
@Component({
  selector: 'app-season-debug',
  templateUrl: './season-debug.component.html',
  styleUrls: ['./season-debug.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class SeasonDebugComponent {
  @Input({ required: true }) season!: Season;
  @Input({ required: true }) weather!: Weather;
  @Input() shortcutsEnabled = true;

  @Output() skipDays = new EventEmitter<number>();
  @Output() seasonChosen = new EventEmitter<Season>();
  @Output() weatherChosen = new EventEmitter<Weather>();

  public readonly seasons = SEASONS;
  public readonly weathers = WEATHERS;

  @HostListener('document:keydown', ['$event'])
  public onKeydown(event: KeyboardEvent): void {
    if (!this.shortcutsEnabled || event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || isEditableTarget(event.target)) return;
    if (event.code === 'KeyN') this.skipDays.emit(1);
    else if (event.code === 'KeyM') this.seasonChosen.emit(nextSeason(this.season));
    else if (event.code === 'KeyB') this.weatherChosen.emit(WEATHERS[(WEATHERS.indexOf(this.weather) + 1) % WEATHERS.length]);
    else return;
    event.preventDefault();
  }
}
