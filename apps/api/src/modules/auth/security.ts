import {
  Injectable,
  SetMetadata,
  createParamDecorator,
  type ExecutionContext,
  type CanActivate,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import type { Request, Response } from 'express';
import { DatabaseService } from '../../infrastructure/database/database.service';
import type { Environment } from '../../config/environment';
import { authError } from './errors';
import { RateLimitService } from './rate-limit.service';
export const Public = () => SetMetadata('auth:public', true);
export const AllowUnverified = () => SetMetadata('auth:unverified', true);
export type Identity = { userId: string; sessionId: string };
export type AuthRequest = Request & { identity?: Identity };
export const CurrentIdentity = createParamDecorator(
  (_value: unknown, context: ExecutionContext): Identity =>
    context.switchToHttp().getRequest<AuthRequest>().identity!,
);
const claimsSchema = z.object({
  sub: z.uuid(),
  sid: z.uuid(),
  iss: z.literal('relay-chat'),
  aud: z.literal('relay-web'),
  exp: z.number(),
  iat: z.number(),
});
export const readCookie = (request: Request, name: string): string | undefined =>
  request.headers.cookie
    ?.split(';')
    .map((item) => item.trim())
    .find((item) => item.startsWith(`${name}=`))
    ?.slice(name.length + 1);
@Injectable()
export class CookieService {
  constructor(private readonly config: ConfigService<Environment, true>) {}
  get secure() {
    return this.config.get('NODE_ENV') === 'production';
  }
  get refreshName() {
    return this.secure ? '__Secure-relay_refresh' : 'relay_refresh';
  }
  get csrfName() {
    return this.secure ? '__Host-relay_csrf' : 'relay_csrf';
  }
  refresh(request: Request) {
    return readCookie(request, this.refreshName);
  }
  setRefresh(response: Response, token: string, expiresAt: Date) {
    response.cookie(this.refreshName, token, {
      httpOnly: true,
      secure: this.secure,
      sameSite: 'lax',
      path: '/api/v1/auth',
      expires: expiresAt,
    });
  }
  clearRefresh(response: Response) {
    response.clearCookie(this.refreshName, {
      httpOnly: true,
      secure: this.secure,
      sameSite: 'lax',
      path: '/api/v1/auth',
    });
  }
  csrf(request: Request, response: Response) {
    const current = readCookie(request, this.csrfName);
    const token =
      current && /^[A-Za-z0-9_-]{43}$/.test(current)
        ? current
        : randomBytes(32).toString('base64url');
    response.cookie(this.csrfName, token, {
      httpOnly: true,
      secure: this.secure,
      sameSite: 'lax',
      path: '/',
      maxAge: 30 * 86400000,
    });
    return token;
  }
}
@Injectable()
export class AccessService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService<Environment, true>,
  ) {}
  issue(userId: string, sessionId: string, generation: number) {
    return {
      accessToken: this.jwt.sign(
        { sid: sessionId },
        {
          subject: userId,
          issuer: 'relay-chat',
          audience: 'relay-web',
          algorithm: 'HS256',
          expiresIn: 900,
          secret: this.config.get('JWT_ACCESS_SECRET'),
        },
      ),
      expiresIn: 900,
      sessionId,
      generation,
    };
  }
  async verify(token: string) {
    try {
      return claimsSchema.parse(
        await this.jwt.verifyAsync(token, {
          secret: this.config.get('JWT_ACCESS_SECRET'),
          issuer: 'relay-chat',
          audience: 'relay-web',
          algorithms: ['HS256'],
        }),
      );
    } catch {
      throw authError('SESSION_INVALID');
    }
  }
}
@Injectable()
export class SecurityGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly db: DatabaseService,
    private readonly access: AccessService,
    private readonly cookies: CookieService,
    private readonly config: ConfigService<Environment, true>,
    private readonly limits: RateLimitService,
  ) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthRequest>();
    if (request.path.startsWith('/api/v1'))
      await this.limits.consume('rest-ip', request.ip ?? 'unknown', 120, 60000);
    const safe = ['GET', 'HEAD', 'OPTIONS'].includes(request.method);
    if (!safe) {
      if (
        !request.headers.origin ||
        !this.config.get('CORS_ORIGINS').includes(request.headers.origin)
      )
        throw authError('ORIGIN_REJECTED', 403);
      const cookie = readCookie(request, this.cookies.csrfName);
      const header = request.headers['x-csrf-token'];
      if (
        !cookie ||
        typeof header !== 'string' ||
        !/^[A-Za-z0-9_-]{43}$/.test(header) ||
        !/^[A-Za-z0-9_-]{43}$/.test(cookie) ||
        header.length !== cookie.length ||
        !timingSafeEqual(Buffer.from(cookie), Buffer.from(header))
      )
        throw authError('CSRF_REJECTED', 403);
    }
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>('auth:public', targets)) return true;
    const bearer = request.headers.authorization;
    if (!bearer?.startsWith('Bearer ')) throw authError('UNAUTHORIZED');
    const claims = await this.access.verify(bearer.slice(7));
    const session = await this.db.session.findFirst({
      where: {
        id: claims.sid,
        userId: claims.sub,
        revokedAt: null,
        expiresAt: { gt: new Date() },
        user: { deletedAt: null },
      },
      include: { user: true },
    });
    if (!session) throw authError('SESSION_INVALID');
    if (
      !session.user.emailVerifiedAt &&
      !this.reflector.getAllAndOverride<boolean>('auth:unverified', targets)
    )
      throw authError('EMAIL_NOT_VERIFIED', 403);
    request.identity = { userId: claims.sub, sessionId: claims.sid };
    await this.limits.consume('rest', claims.sub, 120, 60000);
    return true;
  }
}
