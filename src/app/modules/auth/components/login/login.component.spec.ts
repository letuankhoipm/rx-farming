import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { Router } from '@angular/router';

import { LoginSceneComponent } from '../login-scene/login-scene.component';
import { LoginComponent } from './login.component';

describe('LoginComponent', () => {
  let component: LoginComponent;
  let fixture: ComponentFixture<LoginComponent>;
  let router: jasmine.SpyObj<Router>;
  let root: HTMLElement;

  beforeEach(async () => {
    router = jasmine.createSpyObj<Router>('Router', ['navigateByUrl']);
    await TestBed.configureTestingModule({
      declarations: [LoginComponent, LoginSceneComponent],
      providers: [{ provide: Router, useValue: router }],
    }).compileComponents();
    fixture = TestBed.createComponent(LoginComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    root = fixture.nativeElement;
  });

  const input = (name: string) => root.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
  const type = (name: string, value: string): void => {
    input(name).value = value;
    input(name).dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  /** A detached form does not submit on its own, so the event is sent by hand; Enter and the button both end up here. */
  const submit = (): void => {
    root.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    fixture.detectChanges();
  };
  const error = () => root.querySelector('.rxf--login-error')!.textContent!.trim();

  it('shows only a farmer name field, a secret key field and a Start Farming button', () => {
    expect(Array.from(root.querySelectorAll('label'), (label) => label.textContent)).toEqual(['Farmer Name', 'Secret Key']);
    expect(root.querySelectorAll('input').length).toBe(2);
    expect(input('username').type).toBe('text');
    expect(input('password').type).toBe('password');
    expect(input('password').autocomplete).toBe('current-password');
    expect(root.querySelectorAll('button').length).toBe(1);
    expect(root.querySelector('button')!.textContent).toContain('Start Farming');
    expect(root.querySelector('a')).toBeNull();
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });

  it('asks for both fields when the form is empty', () => {
    submit();
    expect(error()).toBe('Please enter your farmer name and secret key.');
    expect(input('username').getAttribute('aria-invalid')).toBe('true');
    expect(input('password').getAttribute('aria-invalid')).toBe('true');
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });

  it('asks for the password when only the username is filled, and puts the focus there', () => {
    document.body.appendChild(root);
    type('username', 'hero');
    submit();
    expect(error()).toBe('Please enter your secret key.');
    expect(document.activeElement).toBe(input('password'));
    root.remove();
  });

  it('asks for the username when only the password is filled', () => {
    type('password', 'secret');
    submit();
    expect(error()).toBe('Please enter your farmer name.');
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });

  it('does not accept blanks as a value', () => {
    type('username', '   ');
    type('password', 'secret');
    submit();
    expect(error()).toBe('Please enter your farmer name.');
  });

  it('clears the error and the red border as soon as the player types', () => {
    submit();
    type('username', 'h');
    expect(error()).toBe('');
    expect(input('username').getAttribute('aria-invalid')).toBe('false');
  });

  it('locks the form and opens the game, which brings its own loading screen', fakeAsync(() => {
    type('username', 'inspector@rxfarming.com');
    type('password', 'rfx123');
    submit();
    tick();
    fixture.detectChanges();
    expect(input('username').disabled && input('password').disabled).toBeTrue();
    expect(root.querySelector<HTMLButtonElement>('button')!.disabled).toBeTrue();
    expect(router.navigateByUrl).toHaveBeenCalledOnceWith('/game/my-land');
    expect(root.querySelector('app-game-loading')).toBeNull();
  }));

  it('rejects wrong credentials and stays on the login page', fakeAsync(() => {
    type('username', 'hero');
    type('password', 'secret');
    submit();
    tick();
    fixture.detectChanges();
    expect(error()).toBe('Wrong email or password.');
    expect(input('username').disabled).toBeFalse();
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  }));

  it('ignores a second submit while it is busy', fakeAsync(() => {
    type('username', 'inspector@rxfarming.com');
    type('password', 'rfx123');
    submit();
    submit();
    tick();
    expect(router.navigateByUrl).toHaveBeenCalledTimes(1);
  }));

  it('shows the message of a failed login and unlocks the form', fakeAsync(() => {
    spyOn(component as any, 'handleLogin').and.rejectWith(new Error('Invalid credentials'));
    type('username', 'hero');
    type('password', 'wrong');
    submit();
    tick();
    fixture.detectChanges();
    expect(error()).toBe('Invalid credentials');
    expect(input('username').disabled).toBeFalse();
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  }));
});
