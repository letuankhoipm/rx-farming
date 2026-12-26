import { Controller, Get, Inject } from '@nestjs/common';
import type { AuthOptionsResponse } from '@rxf/contracts';
import { AUTH, type Auth } from './auth.js';

/** Public: which sign-in buttons the login screen shows (RXF-020). Says nothing about any account. */
@Controller('auth-options')
export class AuthOptionsController {
  constructor(@Inject(AUTH) private readonly _auth: Auth) {}

  @Get()
  public get(): AuthOptionsResponse {
    return { google: this._auth.options.socialProviders?.google !== undefined };
  }
}
