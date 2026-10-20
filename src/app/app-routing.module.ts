import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { AuthLayoutsComponent } from '@layouts/auth-layouts/auth-layouts.component';

const appRoutes: Routes = [
  {
    path: 'auth',
    component: AuthLayoutsComponent,
    loadChildren: () =>
      import('@layouts/auth-layouts/auth-layouts.module').then(
        (mod) => mod.AuthLayoutsModule
      ),
  },
  {
    path: 'game',
    loadChildren: () =>
      import('@layouts/game-layouts/game-layouts.module').then(
        (mod) => mod.GameLayoutsModule
      ),
  },
  {
    path: '',
    redirectTo: 'game',
    pathMatch: 'full',
  },
];

@NgModule({
  imports: [RouterModule.forRoot(appRoutes)],
  exports: [RouterModule],
})
export class AppRoutingModule {}
