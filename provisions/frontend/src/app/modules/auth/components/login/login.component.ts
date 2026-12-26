import { ChangeDetectionStrategy, Component, ElementRef, inject, OnInit, signal, ViewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { GAME_TITLE } from '@components/game-loading/game-loading.component';
import { googleErrorMessage } from '@core/api/auth.api';
import { MAX_FARMER_NAME } from '@rxf/contracts';
import { SessionStore } from '@state/index';

export type LoginMode = 'signIn' | 'signUp';

/** Where the game opens after signing in, unless the login was asked for by another game page (`?return=`). */
export const DEFAULT_GAME_URL = '/game/my-land';
export { MAX_FARMER_NAME };
export const MIN_PASSWORD = 8;
/** This screen; a failed Google sign-in comes back to it with `?error=<code>` (RXF-020). */
export const LOGIN_PATH = '/auth/login';

type Field = 'name' | 'email' | 'password';

/**
 * Login screen: key art on the left, the card on the right. Signs in or registers through the API (RXF-012), with
 * Google when the server offers it (RXF-020), or lets the player go on as a guest, whose farm stays on this device. The
 * game opens behind its own loading screen.
 */
@Component({
  selector: 'app-login',
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class LoginComponent implements OnInit {
  public readonly session = inject(SessionStore);
  private readonly _router = inject(Router);
  private readonly _route = inject(ActivatedRoute, { optional: true });

  public readonly title = GAME_TITLE;
  public readonly tagline = 'Plant. Grow. Harvest.';
  public readonly mode = signal<LoginMode>('signIn');
  public readonly name = signal('');
  public readonly email = signal('');
  public readonly password = signal('');
  public readonly invalid = signal<ReadonlySet<Field>>(new Set());
  public readonly error = signal('');
  /** The form is locked while the request runs and the game opens. */
  public readonly busy = signal(false);

  @ViewChild('nameInput') private readonly _nameInput?: ElementRef<HTMLInputElement>;
  @ViewChild('emailInput') private readonly _emailInput?: ElementRef<HTMLInputElement>;
  @ViewChild('passwordInput') private readonly _passwordInput?: ElementRef<HTMLInputElement>;

  public ngOnInit(): void {
    void this.session.loadSignInOptions();
    const code = this._route?.snapshot.queryParamMap.get('error');
    if (code) this.error.set(googleErrorMessage(code));
  }

  /** Leaves for Google; the game opens on the way back, or this screen shows why it did not. */
  public async signInWithGoogle(): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    const requested = this._requestedGameUrl();
    const errorTo = requested ? `${LOGIN_PATH}?return=${encodeURIComponent(requested)}` : LOGIN_PATH;
    const outcome = await this.session.signInWithGoogle({ returnTo: requested ?? DEFAULT_GAME_URL, errorTo });
    if (outcome.ok) return; // The page is leaving; the form stays locked.
    this.error.set(outcome.message);
    this.busy.set(false);
  }

  public isInvalid(field: Field): boolean {
    return this.invalid().has(field);
  }

  public onInput(field: Field, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    ({ name: this.name, email: this.email, password: this.password })[field].set(value);
    const next = new Set(this.invalid());
    next.delete(field);
    this.invalid.set(next);
    this.error.set('');
  }

  public switchMode(): void {
    if (this.busy()) return;
    this.mode.set(this.mode() === 'signIn' ? 'signUp' : 'signIn');
    this.invalid.set(new Set());
    this.error.set('');
  }

  /** Runs on the button and on Enter, because both submit the form. */
  public async onSubmit(event: Event): Promise<void> {
    event.preventDefault();
    if (this.busy()) return;
    const problem = this._validate();
    this.error.set(problem?.message ?? '');
    if (problem) {
      this._focus(problem.field);
      return;
    }
    this.busy.set(true);
    const email = this.email().trim();
    const outcome =
      this.mode() === 'signIn'
        ? await this.session.signIn(email, this.password())
        : await this.session.signUp(this.name().trim(), email, this.password());
    if (outcome.ok) {
      this._openGame();
      return;
    }
    this.error.set(outcome.message);
    this.busy.set(false);
  }

  public playAsGuest(): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.session.playAsGuest();
    this._openGame();
  }

  /** For a player this browser still knows: back to their farm without typing anything. */
  public continueAsUser(): void {
    if (this.busy()) return;
    this.busy.set(true);
    this._openGame();
  }

  private _openGame(): void {
    void this._router.navigateByUrl(this._requestedGameUrl() ?? DEFAULT_GAME_URL);
  }

  /** The game page that asked for the login (`?return=`); only addresses under `/game/` are followed. */
  private _requestedGameUrl(): string | null {
    const requested = this._route?.snapshot.queryParamMap.get('return');
    return requested?.startsWith('/game/') ? requested : null;
  }

  private _validate(): { field: Field; message: string } | null {
    const signUp = this.mode() === 'signUp';
    const name = this.name().trim();
    const email = this.email().trim();
    const password = this.password();
    const problems: { field: Field; message: string }[] = [];
    if (signUp && name === '') problems.push({ field: 'name', message: 'Please enter your farmer name.' });
    else if (signUp && name.length > MAX_FARMER_NAME)
      problems.push({ field: 'name', message: `The farmer name can have at most ${MAX_FARMER_NAME} characters.` });
    if (email === '') problems.push({ field: 'email', message: 'Please enter your email.' });
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) problems.push({ field: 'email', message: 'Please enter a valid email.' });
    if (password.trim() === '') problems.push({ field: 'password', message: 'Please enter your password.' });
    else if (signUp && password.length < MIN_PASSWORD)
      problems.push({ field: 'password', message: `The password needs at least ${MIN_PASSWORD} characters.` });
    this.invalid.set(new Set(problems.map((problem) => problem.field)));
    return problems[0] ?? null;
  }

  private _focus(field: Field): void {
    ({ name: this._nameInput, email: this._emailInput, password: this._passwordInput })[field]?.nativeElement.focus();
  }
}
