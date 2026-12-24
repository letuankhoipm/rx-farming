import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { LoginComponent } from './login.component';
import { LoginSceneComponent } from '../login-scene/login-scene.component';

@NgModule({
  declarations: [LoginComponent, LoginSceneComponent],
  imports: [CommonModule],
  exports: [LoginComponent],
})
export class LoginModule {}
