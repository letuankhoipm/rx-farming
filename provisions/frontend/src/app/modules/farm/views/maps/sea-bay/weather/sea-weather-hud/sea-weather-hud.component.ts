import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { SeaWeather } from '@aquaculture/index';
import { I18nService, TranslationKey } from '@settings/index';
import { SeaWeatherView } from '@state/index';

const ICON_FOLDER = '/assets/icons/env';

/** The farm's weather icons (`env-control`), one per weather of the bay. */
const WEATHER_ICONS: Readonly<Record<SeaWeather, string>> = {
  clear: `${ICON_FOLDER}/sunny.png`,
  rain: `${ICON_FOLDER}/rainy.png`,
  storm: `${ICON_FOLDER}/stormy.png`,
};

/**
 * The weather of the Sea bay on the HUD, where the farm shows `env-control`: the weather now and the forecast with the
 * time left until it comes, or "Held" while the dev tools hold a weather. There are no seasons at sea. Display only.
 */
@Component({
  selector: 'app-sea-weather-hud',
  templateUrl: './sea-weather-hud.component.html',
  styleUrls: ['./sea-weather-hud.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
  host: { role: 'group', '[attr.aria-label]': 'label', '[attr.data-weather]': 'weather.now' },
})
export class SeaWeatherHudComponent {
  @Input({ required: true }) weather!: SeaWeatherView;
  /** Time now, on the clock of the sea farm. */
  @Input({ required: true }) now = 0;

  constructor(public readonly i18n: I18nService) {}

  public icon(weather: SeaWeather): string {
    return WEATHER_ICONS[weather];
  }

  public name(weather: SeaWeather): string {
    return this.i18n.t(`seaWx.${weather}` as TranslationKey);
  }

  /** Time left until the forecast comes, as m:ss. */
  public get countdown(): string {
    const seconds = Math.max(0, Math.ceil((this.weather.changesAt - this.now) / 1000));
    return `${Math.floor(seconds / 60)}:${`${seconds % 60}`.padStart(2, '0')}`;
  }

  public get label(): string {
    return this.i18n.t('seaWx.label', { weather: this.name(this.weather.now), next: this.name(this.weather.next), time: this.countdown });
  }
}
