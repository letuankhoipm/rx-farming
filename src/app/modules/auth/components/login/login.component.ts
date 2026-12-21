import { ChangeDetectionStrategy, Component, ElementRef, ViewChild, signal } from '@angular/core';
import { Router } from '@angular/router';
import { GAME_TITLE } from '@components/game-loading/game-loading.component';

/** TEMPORARY hardcoded credentials until a real API exists. */
const TEMP_EMAIL = 'inspector@rxfarming.com';
const TEMP_PASSWORD = 'rfx123';

export interface LoginSession {
  username: string;
}

/** Login screen: key art on the left, the card on the right. The game opens behind its own loading screen. */
@Component({
  selector: 'app-login',
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class LoginComponent {
  public readonly title = GAME_TITLE;
  public readonly tagline = 'Plant. Grow. Harvest.';
  public readonly username = signal('');
  public readonly password = signal('');
  public readonly usernameInvalid = signal(false);
  public readonly passwordInvalid = signal(false);
  public readonly error = signal('');
  /** The form is locked while the login runs and the game opens. */
  public readonly busy = signal(false);

  @ViewChild('usernameInput') private readonly _usernameInput?: ElementRef<HTMLInputElement>;
  @ViewChild('passwordInput') private readonly _passwordInput?: ElementRef<HTMLInputElement>;

  constructor(private readonly _router: Router) {}

  public onUsername(event: Event): void {
    this.username.set((event.target as HTMLInputElement).value);
    this.usernameInvalid.set(false);
    this.error.set('');
  }

  public onPassword(event: Event): void {
    this.password.set((event.target as HTMLInputElement).value);
    this.passwordInvalid.set(false);
    this.error.set('');
  }

  /** Runs on the button and on Enter, because both submit the form. */
  public async onSubmit(event: Event): Promise<void> {
    event.preventDefault();
    if (this.busy()) return;
    const message = this._validate();
    this.error.set(message);
    if (message) {
      (this.usernameInvalid() ? this._usernameInput : this._passwordInput)?.nativeElement.focus();
      return;
    }
    this.busy.set(true);
    try {
      this.onGameReady(await this.handleLogin(this.username().trim(), this.password()));
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Login failed. Please try again.');
      this.busy.set(false);
    }
  }

  /**
   * MOCK LOGIN: replace the body with a real API call. It resolves on success and throws an `Error` on failure.
   * TODO(spec): where do the credentials go, and what does the player's session hold?
   */
  protected async handleLogin(username: string, password: string): Promise<LoginSession> {
    if (username.toLowerCase() !== TEMP_EMAIL || password !== TEMP_PASSWORD) {
      throw new Error('Wrong email or password.');
    }
    return { username };
  }

  /** Hook for the real game launch; for now it opens the my-land screen, which shows its own loading screen. */
  protected onGameReady(_session: LoginSession): void {
    void this._router.navigateByUrl('/game/my-land');
  }

  private _validate(): string {
    const noUsername = this.username().trim() === '';
    const noPassword = this.password().trim() === '';
    this.usernameInvalid.set(noUsername);
    this.passwordInvalid.set(noPassword);
    if (noUsername && noPassword) return 'Please enter your farmer name and secret key.';
    if (noUsername) return 'Please enter your farmer name.';
    if (noPassword) return 'Please enter your secret key.';
    return '';
  }
}
