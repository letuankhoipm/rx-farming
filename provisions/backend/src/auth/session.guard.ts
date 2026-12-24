import { CanActivate, createParamDecorator, ExecutionContext, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import type { ApiError } from '@rxf/contracts';
import type { FastifyRequest } from 'fastify';
import { AUTH, type Auth } from './auth.js';
import { toWebHeaders } from './auth.routes.js';

/** The player a guarded request belongs to. */
export interface RequestUser {
  id: string;
  name: string;
  email: string;
}

type GuardedRequest = FastifyRequest & { rxfUser?: RequestUser };

/** Lets a request through only with a valid session cookie, and puts its player on it for `@CurrentUser()`. */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(@Inject(AUTH) private readonly _auth: Auth) {}

  public async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<GuardedRequest>();
    const session = await this._auth.api.getSession({ headers: toWebHeaders(request.headers) });
    if (!session) throw new UnauthorizedException({ error: 'unauthorized' } satisfies ApiError);
    request.rxfUser = { id: session.user.id, name: session.user.name, email: session.user.email };
    return true;
  }
}

export const CurrentUser = createParamDecorator((_data: unknown, context: ExecutionContext): RequestUser => {
  const user = context.switchToHttp().getRequest<GuardedRequest>().rxfUser;
  if (!user) throw new UnauthorizedException({ error: 'unauthorized' } satisfies ApiError);
  return user;
});
