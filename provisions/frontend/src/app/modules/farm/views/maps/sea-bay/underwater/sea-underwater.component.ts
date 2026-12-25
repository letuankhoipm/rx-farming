import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  EventEmitter,
  HostListener,
  Input,
  NgZone,
  OnChanges,
  OnDestroy,
  Output,
  SimpleChanges,
  ViewChild,
} from '@angular/core';
import { SeaFarmConfig, SeaTileStatus } from '@aquaculture/index';
import { EffectsQuality, I18nService, TranslationKey } from '@settings/index';
import { SeaTileView } from '@state/index';
import { formatCoins, localText } from '../../aqua-shared/aqua-format';
import { SeaFxBudget } from '../weather/sea-fx-quality';
import { SeaWeatherMix } from '../weather/sea-weather-look';
import { UnderwaterScene } from './underwater-scene';

const STATUS_KEYS: Record<SeaTileStatus, TranslationKey> = {
  locked: 'sea.status.locked',
  empty: 'sea.status.empty',
  growing: 'sea.status.growing',
  molting: 'sea.status.molting',
  hungry: 'sea.status.hungry',
  sick: 'sea.status.sick',
  ready: 'sea.status.ready',
};

/** A bar of the info card: what it measures and how full it is. */
interface Meter {
  key: TranslationKey;
  value: number;
  /** Low is bad (health) or high is bad (hunger). */
  warn: boolean;
}

/**
 * The Underwater View of one tile, over the Sea bay: the scene (`UnderwaterScene`), what lives there and in what water,
 * and the actions the tile allows. It reads the same `SeaTileView` as the grid. An empty tile shows the bare seabed and
 * offers to stock it. The scene shows the weather of the bay (`mix`) and draws at the effects quality of the settings.
 * The animation runs outside the Angular zone, and not at all for players who reduce motion.
 */
@Component({
  selector: 'app-sea-underwater',
  templateUrl: './sea-underwater.component.html',
  styleUrls: ['./sea-underwater.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class SeaUnderwaterComponent implements AfterViewInit, OnChanges, OnDestroy {
  @Input({ required: true }) view!: SeaTileView;
  @Input({ required: true }) config!: SeaFarmConfig;
  /** The weather of the bay, the same mix as the sea surface: the view opens on the weather it shows. */
  @Input() mix: SeaWeatherMix | null = null;
  @Input() quality: EffectsQuality = 'auto';

  @Output() readonly feed = new EventEmitter<void>();
  @Output() readonly clean = new EventEmitter<void>();
  @Output() readonly treat = new EventEmitter<void>();
  @Output() readonly harvest = new EventEmitter<void>();
  @Output() readonly stock = new EventEmitter<void>();
  @Output() readonly closed = new EventEmitter<void>();

  @ViewChild('scene', { static: true }) private readonly _canvas!: ElementRef<HTMLCanvasElement>;
  @ViewChild('backButton', { static: true }) private readonly _back!: ElementRef<HTMLButtonElement>;
  private _scene: UnderwaterScene | null = null;
  private readonly _budget = new SeaFxBudget();

  constructor(
    public readonly i18n: I18nService,
    private readonly _zone: NgZone,
  ) {}

  public get scene(): UnderwaterScene | null {
    return this._scene;
  }

  public ngAfterViewInit(): void {
    this._scene = new UnderwaterScene(this._canvas.nativeElement, () => Date.now(), this.mix ?? new SeaWeatherMix());
    this._budget.setSetting(this.quality);
    this._scene.setBudget(this._budget);
    this._scene.setView(this.view);
    this._scene.step(0);
    this._back.nativeElement.focus();
    if (this._reducedMotion()) {
      this._scene.draw();
      return;
    }
    this._zone.runOutsideAngular(() => this._scene?.start());
  }

  public ngOnChanges(changes: SimpleChanges): void {
    if (!this._scene) return;
    if (changes['mix'] && this.mix) this._scene.setMix(this.mix);
    if (changes['quality']) {
      this._budget.setSetting(this.quality);
      this._scene.setBudget(this._budget);
    }
    this._scene.setView(this.view);
    if (!this._scene.running) {
      this._scene.step(0);
      this._scene.draw();
    }
  }

  public ngOnDestroy(): void {
    this._scene?.stop();
  }

  public get title(): string {
    return this.view.species ? this.i18n.t('sea.uw.title', { name: localText(this.view.species.name, this.i18n) }) : this.i18n.t('sea.uw.titleEmpty');
  }

  public get meters(): Meter[] {
    const view = this.view;
    return [
      { key: 'sea.growth', value: Math.floor(view.growth * 100), warn: false },
      { key: 'sea.uw.health', value: Math.round(view.health), warn: view.health < 50 },
      { key: 'sea.uw.hunger', value: Math.round(view.hunger), warn: view.hungry },
    ];
  }

  public get stage(): string {
    return this.view.stage ? localText(this.view.stage.name, this.i18n) : '';
  }

  public get statusText(): string {
    return this.i18n.t(STATUS_KEYS[this.view.status]);
  }

  /** The water lines, each marked when it is outside what the species likes. */
  public get water(): { text: string; off: boolean }[] {
    const { water, species } = this.view;
    const lines: { text: string; off: boolean }[] = [];
    const salinity = Math.round(water.salinity * 10) / 10;
    const temperature = Math.round(water.temperature * 10) / 10;
    if (species) {
      const [sa, sb] = species.idealSalinity;
      const [ta, tb] = species.idealTemperature;
      lines.push({ text: this.i18n.t('sea.uw.salinity', { v: salinity, a: sa, b: sb }), off: salinity < sa || salinity > sb });
      lines.push({ text: this.i18n.t('sea.uw.temperature', { v: temperature, a: ta, b: tb }), off: temperature < ta || temperature > tb });
    }
    lines.push({ text: this.i18n.t('sea.uw.oxygen', { v: Math.round(water.oxygen) }), off: water.oxygen < this.config.tuning.oxygenLow });
    lines.push({ text: this.i18n.t('sea.uw.cleanliness', { v: Math.round(water.cleanliness) }), off: water.cleanliness < 60 });
    return lines;
  }

  public get gear(): string {
    return this.view.equipment.map((supply) => localText(supply.name, this.i18n)).join(', ');
  }

  public get grade(): string {
    const grade = this.view.grade ? this.config.grades[this.view.grade] : null;
    return grade ? localText(grade.name, this.i18n) : (this.view.grade ?? '');
  }

  public get feedLabel(): string {
    const feed = this.view.feed;
    return feed ? this.i18n.t('sea.uw.feed', { n: this.view.feedUnits, name: localText(feed.name, this.i18n) }) : this.i18n.t('seaErr.noFeeding');
  }

  public get cleanLabel(): string {
    return this.i18n.t('sea.uw.clean', { n: formatCoins(this.config.tuning.cleanCost, this.i18n) });
  }

  public close(): void {
    this.closed.emit();
  }

  @HostListener('document:keydown.escape')
  public onEscape(): void {
    this.close();
  }

  private _reducedMotion(): boolean {
    return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
}
