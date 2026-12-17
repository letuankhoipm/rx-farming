import { ChangeDetectionStrategy, Component, computed, EventEmitter, Input, OnDestroy, OnInit, Output, signal } from '@angular/core';

/** The game title shown on the signboards. */
export const GAME_TITLE = 'RxFarming';

const DEFAULT_MESSAGES: readonly string[] = ['Plowing the fields...', 'Watering the crops...', 'Feeding the chickens...', 'Harvest time!'];
const FAILED_MESSAGE = 'The farm would not load. Please reload the page.';

/** The bar is made of this many blocks. */
const BLOCK_COUNT = 10;
/** Where the bar waits while the game is still loading, so that 100% only ever means "ready". */
const WAITING_AT = 0.9;

export type GrowthStage = 'seed' | 'sprout' | 'rice';

/**
 * Full-screen loading screen that covers the game while it loads. A plant grows from a seed to a golden rice plant while
 * a bar of blocks fills for at least `durationMs`, but never past 90% before `ready` is true. It then emits `finished`,
 * once, and the owner removes it.
 */
@Component({
  selector: 'app-game-loading',
  templateUrl: './game-loading.component.html',
  styleUrls: ['./game-loading.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
  host: { role: 'status', 'aria-live': 'polite' },
})
export class GameLoadingComponent implements OnInit, OnDestroy {
  @Input() title = '';
  /** The least time the screen stays, so that it does not flash when the game loads at once. */
  @Input() durationMs = 4000;
  @Input() messages: readonly string[] = DEFAULT_MESSAGES;
  /** The game has what it needs. Read on every frame, so it may turn true at any time. */
  @Input() ready = true;
  /** Loading went wrong: the bar stops and the message asks for a reload. */
  @Input() failed = false;

  /** Emitted once, when the bar is full. */
  @Output() readonly finished = new EventEmitter<void>();

  public readonly blocks: readonly number[] = Array.from({ length: BLOCK_COUNT }, (_, n) => n);
  public readonly percent = signal(0);
  /** Blocks that are lit. */
  public readonly filled = computed(() => Math.floor((this.percent() / 100) * BLOCK_COUNT));
  public readonly stage = computed<GrowthStage>(() => (this.percent() < 34 ? 'seed' : this.percent() < 67 ? 'sprout' : 'rice'));
  public readonly status = computed(() => {
    const last = this.messages.length - 1;
    return this.messages[Math.min(Math.floor((this.percent() / 100) * this.messages.length), last)] ?? '';
  });

  private _frame = 0;

  /** Capture phase on the document, so the shortcuts of the toolbar behind this screen never see the key. */
  private readonly _blockKeys = (event: KeyboardEvent): void => event.stopPropagation();

  /** The line under the bar; a failure replaces the rotating one. */
  public get message(): string {
    return this.failed ? FAILED_MESSAGE : this.status();
  }

  public ngOnInit(): void {
    document.addEventListener('keydown', this._blockKeys, true);
    const start = Date.now();
    const step = (): void => {
      if (this.failed) return;
      const elapsed = Math.min((Date.now() - start) / Math.max(1, this.durationMs), 1);
      const done = Math.min(elapsed, this.ready ? 1 : WAITING_AT);
      this.percent.set(Math.round(done * 100));
      if (done < 1) this._frame = requestAnimationFrame(step);
      else this.finished.emit();
    };
    this._frame = requestAnimationFrame(step);
  }

  public ngOnDestroy(): void {
    document.removeEventListener('keydown', this._blockKeys, true);
    cancelAnimationFrame(this._frame);
  }
}
