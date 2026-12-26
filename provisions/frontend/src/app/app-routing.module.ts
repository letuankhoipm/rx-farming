import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { AuthLayoutsComponent } from '@modules/layouts/auth-layouts/auth-layouts.component';

const appRoutes: Routes = [
  {
    path: 'auth',
    component: AuthLayoutsComponent,
    loadChildren: () =>
      import('@modules/layouts/auth-layouts/auth-layouts.module').then(
        (mod) => mod.AuthLayoutsModule
      ),
  },
  {
    path: 'game',
    loadChildren: () =>
      import('@modules/layouts/game-layouts/game-layouts.module').then(
        (mod) => mod.GameLayoutsModule
      ),
  },
  {
    path: '',
    redirectTo: 'auth',
    pathMatch: 'full',
  },
];

@NgModule({
  imports: [RouterModule.forRoot(appRoutes)],
  exports: [RouterModule],
})
export class AppRoutingModule {}
