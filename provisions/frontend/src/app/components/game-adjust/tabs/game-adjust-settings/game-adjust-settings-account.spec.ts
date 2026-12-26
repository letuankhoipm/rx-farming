import { signal } from '@angular/core';
import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { Router } from '@angular/router';
import type { SessionUser } from '@rxf/contracts';
import { FarmSaveService, SessionStore, ShopSaveService } from '@state/index';
import { GameAdjustSettingsComponent } from './game-adjust-settings.component';

describe('GameAdjustSettingsComponent: account (RXF-012)', () => {
  let fixture: ComponentFixture<GameAdjustSettingsComponent>;
  let router: jasmine.SpyObj<Router>;
  const user = signal<SessionUser | null>(null);
  let signOut: jasmine.Spy<() => Promise<void>>;
  let farmSave: jasmine.SpyObj<FarmSaveService>;
  let shopSave: jasmine.SpyObj<ShopSaveService>;

  const root = (): HTMLElement => fixture.nativeElement;
  const account = () => root().querySelector('.rxf--account')!;
  const button = (text: string) => Array.from<HTMLButtonElement>(account().querySelectorAll('button')).find((b) => b.textContent!.includes(text));

  beforeEach(async () => {
    user.set(null);
    router = jasmine.createSpyObj<Router>('Router', ['navigate', 'navigateByUrl'], { url: '/game/my-land' });
    signOut = jasmine.createSpy('signOut').and.resolveTo();
    farmSave = jasmine.createSpyObj<FarmSaveService>('FarmSaveService', ['saveNow']);
    shopSave = jasmine.createSpyObj<ShopSaveService>('ShopSaveService', ['saveNow']);
    await TestBed.configureTestingModule({
      declarations: [GameAdjustSettingsComponent],
      providers: [
        { provide: Router, useValue: router },
        {
          provide: SessionStore,
          useValue: {
            user,
            guest: signal(true),
            signOut,
            // Google (RXF-020) is not set up here; its own spec covers it.
            googleOffered: signal(false),
            googleLinked: signal(null),
            googleLinkNotice: signal(null),
            loadSignInOptions: async () => undefined,
            refreshGoogleLinked: async () => undefined,
          },
        },
        { provide: FarmSaveService, useValue: farmSave },
        { provide: ShopSaveService, useValue: shopSave },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(GameAdjustSettingsComponent);
    fixture.detectChanges();
  });

  it('tells a guest that the farm stays on this device, and offers to sign in', () => {
    expect(account().textContent).toContain('You play as a guest. Your farm is saved on this device only.');
    button('Sign in to save online')!.click();
    expect(router.navigate).toHaveBeenCalledOnceWith(['/auth/login'], { queryParams: { return: '/game/my-land' } });
  });

  it('names the signed-in player', () => {
    user.set({ id: 'u1', name: 'Ana', email: 'ana@example.test' });
    fixture.detectChanges();
    expect(account().textContent).toContain('Signed in as Ana (ana@example.test)');
  });

  it('edge case 14: signing out writes the changes still waiting first, then goes to the login screen', fakeAsync(() => {
    user.set({ id: 'u1', name: 'Ana', email: 'ana@example.test' });
    fixture.detectChanges();
    const order: string[] = [];
    farmSave.saveNow.and.callFake(() => void order.push('farm'));
    shopSave.saveNow.and.callFake(() => void order.push('shop'));
    signOut.and.callFake(async () => void order.push('signOut'));
    button('Sign out')!.click();
    tick();
    expect(order).toEqual(['farm', 'shop', 'signOut']);
    expect(router.navigateByUrl).toHaveBeenCalledOnceWith('/auth/login');
  }));
});
