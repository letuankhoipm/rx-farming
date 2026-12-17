import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { AuthLayoutsComponent } from './auth-layouts.component';

describe('auth route', () => {
  beforeEach(() => {
    // The same shape as the `auth` route of AppRoutingModule.
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: 'auth',
            component: AuthLayoutsComponent,
            loadChildren: () => import('./auth-layouts.module').then((mod) => mod.AuthLayoutsModule),
          },
        ]),
      ],
    });
  });

  it('shows the login screen at /auth/login', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/auth/login');
    expect(harness.routeNativeElement!.querySelector('app-login')).not.toBeNull();
  });

  it('sends /auth to the login screen', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/auth');
    expect(TestBed.inject(Router).url).toBe('/auth/login');
    expect(harness.routeNativeElement!.querySelector('app-login')).not.toBeNull();
  });
});
