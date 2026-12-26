import { signal } from '@angular/core';
import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import type { SessionUser } from '@rxf/contracts';
import { AuthOutcome, SessionStore } from '@state/index';

import { LoginSceneComponent } from '../login-scene/login-scene.component';
import { LoginComponent } from './login.component';

describe('LoginComponent', () => {
  let fixture: ComponentFixture<LoginComponent>;
  let router: jasmine.SpyObj<Router>;
  let session: jasmine.SpyObj<Pick<SessionStore, 'signIn' | 'signUp' | 'playAsGuest' | 'loadSignInOptions' | 'signInWithGoogle'>> & {
    user: ReturnType<typeof signal<SessionUser | null>>;
    googleOffered: ReturnType<typeof signal<boolean>>;
  };
  let root: HTMLElement;
  let returnUrl: string | null;
  let googleError: string | null;

  const setUp = async () => {
    await TestBed.configureTestingModule({
      declarations: [LoginComponent, LoginSceneComponent],
      providers: [
        { provide: Router, useValue: router },
        { provide: SessionStore, useValue: session },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap({ ...(returnUrl ? { return: returnUrl } : {}), ...(googleError ? { error: googleError } : {}) }),
            },
          },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();
    root = fixture.nativeElement;
  };

  beforeEach(() => {
    router = jasmine.createSpyObj<Router>('Router', ['navigateByUrl']);
    session = Object.assign(jasmine.createSpyObj('SessionStore', ['signIn', 'signUp', 'playAsGuest', 'loadSignInOptions', 'signInWithGoogle']), {
      user: signal<SessionUser | null>(null),
      googleOffered: signal(false),
    });
    session.signIn.and.resolveTo({ ok: true });
    session.signUp.and.resolveTo({ ok: true });
    session.loadSignInOptions.and.resolveTo();
    session.signInWithGoogle.and.resolveTo({ ok: true });
    returnUrl = null;
    googleError = null;
  });

  const input = (name: string) => root.querySelector<HTMLInputElement>(`input[name="${name}"]`);
  const type = (name: string, value: string): void => {
    input(name)!.value = value;
    input(name)!.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  /** A detached form does not submit on its own, so the event is sent by hand; Enter and the button both end up here. */
  const submit = (): void => {
    root.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    fixture.detectChanges();
  };
  const error = () => root.querySelector('.rxf--login-error')!.textContent!.trim();
  const buttonWith = (text: string) => Array.from(root.querySelectorAll('button')).find((button) => button.textContent!.includes(text));

  describe('signing in', () => {
    beforeEach(setUp);

    it('shows email and password, Start Farming, a link to register and Play as guest', () => {
      expect(Array.from(root.querySelectorAll('label'), (label) => label.textContent)).toEqual(['Email', 'Password']);
      expect(input('email')!.type).toBe('email');
      expect(input('password')!.autocomplete).toBe('current-password');
      expect(input('name')).toBeNull();
      expect(buttonWith('Start Farming')!.type).toBe('submit');
      expect(buttonWith('Create an account')).toBeDefined();
      expect(buttonWith('Play as guest')).toBeDefined();
      expect(router.navigateByUrl).not.toHaveBeenCalled();
    });

    it('asks for the email first when the form is empty, and marks both fields', () => {
      submit();
      expect(error()).toBe('Please enter your email.');
      expect(input('email')!.getAttribute('aria-invalid')).toBe('true');
      expect(input('password')!.getAttribute('aria-invalid')).toBe('true');
      expect(session.signIn).not.toHaveBeenCalled();
    });

    it('refuses an email without @ and puts the focus there', () => {
      document.body.appendChild(root);
      type('email', 'ana');
      type('password', 'secret12');
      submit();
      expect(error()).toBe('Please enter a valid email.');
      expect(document.activeElement).toBe(input('email'));
      root.remove();
    });

    it('does not accept a blank password', () => {
      type('email', 'ana@example.test');
      type('password', '   ');
      submit();
      expect(error()).toBe('Please enter your password.');
    });

    it('clears the error and the red border as soon as the player types', () => {
      submit();
      type('email', 'a');
      expect(error()).toBe('');
      expect(input('email')!.getAttribute('aria-invalid')).toBe('false');
    });

    it('signs in, locks the form and opens the game', fakeAsync(() => {
      let answer!: (outcome: AuthOutcome) => void;
      session.signIn.and.returnValue(new Promise((resolve) => (answer = resolve)));
      type('email', ' ana@example.test ');
      type('password', 'password1');
      submit();
      fixture.detectChanges();
      expect(input('email')!.disabled && input('password')!.disabled).toBeTrue();
      expect(buttonWith('Start Farming')!.disabled).toBeTrue();
      answer({ ok: true });
      tick();
      expect(session.signIn).toHaveBeenCalledOnceWith('ana@example.test', 'password1');
      expect(router.navigateByUrl).toHaveBeenCalledOnceWith('/game/my-land');
      expect(root.querySelector('app-game-loading')).toBeNull();
    }));

    it('shows the message of a failed sign-in and unlocks the form', fakeAsync(() => {
      session.signIn.and.resolveTo({ ok: false, message: 'Email or password is wrong.' });
      type('email', 'ana@example.test');
      type('password', 'wrong one');
      submit();
      tick();
      fixture.detectChanges();
      expect(error()).toBe('Email or password is wrong.');
      expect(input('email')!.disabled).toBeFalse();
      expect(router.navigateByUrl).not.toHaveBeenCalled();
    }));

    it('ignores a second submit while it is busy', fakeAsync(() => {
      type('email', 'ana@example.test');
      type('password', 'password1');
      submit();
      submit();
      tick();
      expect(session.signIn).toHaveBeenCalledTimes(1);
      expect(router.navigateByUrl).toHaveBeenCalledTimes(1);
    }));

    it('plays as a guest without an account', () => {
      buttonWith('Play as guest')!.click();
      expect(session.playAsGuest).toHaveBeenCalled();
      expect(router.navigateByUrl).toHaveBeenCalledOnceWith('/game/my-land');
    });
  });

  describe('creating an account', () => {
    beforeEach(async () => {
      await setUp();
      buttonWith('Create an account')!.click();
      fixture.detectChanges();
    });

    it('asks for a farmer name too, and a new password', () => {
      expect(Array.from(root.querySelectorAll('label'), (label) => label.textContent)).toEqual(['Farmer Name', 'Email', 'Password']);
      expect(input('password')!.autocomplete).toBe('new-password');
      expect(buttonWith('Create Farm')).toBeDefined();
    });

    it('asks for the farmer name first', () => {
      submit();
      expect(error()).toBe('Please enter your farmer name.');
    });

    it('needs a password of at least 8 characters', () => {
      type('name', 'Ana');
      type('email', 'ana@example.test');
      type('password', 'short');
      submit();
      expect(error()).toBe('The password needs at least 8 characters.');
      expect(session.signUp).not.toHaveBeenCalled();
    });

    it('registers with the farmer name and opens the game', fakeAsync(() => {
      type('name', ' Ana ');
      type('email', 'ana@example.test');
      type('password', 'password1');
      submit();
      tick();
      expect(session.signUp).toHaveBeenCalledOnceWith('Ana', 'ana@example.test', 'password1');
      expect(router.navigateByUrl).toHaveBeenCalledOnceWith('/game/my-land');
    }));

    it('edge case 12: shows that the email is taken', fakeAsync(() => {
      session.signUp.and.resolveTo({ ok: false, message: 'This email is already registered.' });
      type('name', 'Ana');
      type('email', 'ana@example.test');
      type('password', 'password1');
      submit();
      tick();
      fixture.detectChanges();
      expect(error()).toBe('This email is already registered.');
    }));

    it('goes back to signing in', () => {
      buttonWith('Sign in')!.click();
      fixture.detectChanges();
      expect(input('name')).toBeNull();
    });
  });

  it('offers to continue as the player this browser knows', async () => {
    session.user.set({ id: 'u1', name: 'Ana', email: 'ana@example.test' });
    await setUp();
    buttonWith('Continue as Ana')!.click();
    expect(router.navigateByUrl).toHaveBeenCalledOnceWith('/game/my-land');
  });

  it('goes back to the game page that asked for the login', async () => {
    returnUrl = '/game/demo-farm';
    await setUp();
    buttonWith('Play as guest')!.click();
    expect(router.navigateByUrl).toHaveBeenCalledOnceWith('/game/demo-farm');
  });

  it('ignores a return address outside the game', async () => {
    returnUrl = 'https://evil.example';
    await setUp();
    buttonWith('Play as guest')!.click();
    expect(router.navigateByUrl).toHaveBeenCalledOnceWith('/game/my-land');
  });

  describe('Sign in with Google (RXF-020)', () => {
    const google = () => root.querySelector<HTMLButtonElement>('.rxf--login-google');

    it('asks the server which buttons to show, and hides Google when it is not set up (edge case 8)', async () => {
      await setUp();
      expect(session.loadSignInOptions).toHaveBeenCalled();
      expect(google()).toBeNull();
    });

    it('shows Sign in with Google, and Sign up with Google when creating an account', async () => {
      session.googleOffered.set(true);
      await setUp();
      expect(google()!.textContent!.trim()).toBe('Sign in with Google');
      expect(google()!.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true');
      buttonWith('Create an account')!.click();
      fixture.detectChanges();
      expect(google()!.textContent!.trim()).toBe('Sign up with Google');
    });

    it('leaves for Google and comes back to the farm, or to this screen on failure; the form stays locked', async () => {
      session.googleOffered.set(true);
      await setUp();
      google()!.click();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(session.signInWithGoogle).toHaveBeenCalledOnceWith({ returnTo: '/game/my-land', errorTo: '/auth/login' });
      expect(google()!.disabled).toBeTrue();
      expect(input('email')!.disabled).toBeTrue();
    });

    it('keeps the game page that asked for the login on both ways back', async () => {
      returnUrl = '/game/demo-farm';
      session.googleOffered.set(true);
      await setUp();
      google()!.click();
      await fixture.whenStable();
      expect(session.signInWithGoogle).toHaveBeenCalledOnceWith({
        returnTo: '/game/demo-farm',
        errorTo: '/auth/login?return=%2Fgame%2Fdemo-farm',
      });
    });

    it('edge case 9: says why Google could not start and unlocks the form', async () => {
      session.googleOffered.set(true);
      session.signInWithGoogle.and.resolveTo({ ok: false, message: 'Cannot reach the farm right now.' });
      await setUp();
      google()!.click();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(error()).toBe('Cannot reach the farm right now.');
      expect(google()!.disabled).toBeFalse();
    });

    it('edge case 1: says a cancelled Google sign-in was cancelled', async () => {
      googleError = 'access_denied';
      await setUp();
      expect(error()).toBe('Google sign-in was cancelled.');
    });

    it('edge case 2: tells the owner of an email account to sign in with the password and link Google', async () => {
      googleError = 'account_not_linked';
      await setUp();
      expect(error()).toBe('This email already has a farm. Sign in with your password, then link Google in Settings.');
    });

    it('edge case 6: an expired or foreign sign-in asks to try again', async () => {
      googleError = 'state_mismatch';
      await setUp();
      expect(error()).toBe('Google sign-in expired. Please try again.');
    });
  });
});
