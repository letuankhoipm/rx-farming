import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Routes } from '@angular/router';
import { LoginComponent } from '@modules/auth/components/login/login.component';
import { LoginModule } from '@modules/auth/components/login/login.module';
import { AuthLayoutsComponent } from './auth-layouts.component';

// The parent route in app-routing.module.ts is `auth`, so these resolve to /auth and /auth/login.
const routes: Routes = [
  { path: '', redirectTo: 'login', pathMatch: 'full' },
  { path: 'login', component: LoginComponent },
];

@NgModule({
  declarations: [AuthLayoutsComponent],
  imports: [CommonModule, RouterModule.forChild(routes), LoginModule],
})
export class AuthLayoutsModule {}
