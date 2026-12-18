import { Body, Controller, Get, Post, Patch, HttpCode, Req, Res } from '@nestjs/common';
import {
  ApiTags,
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiResponse,
  type SchemaObject,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { z } from 'zod';
import {
  apiResponseSchema,
  accessSchema,
  successSchema,
  csrfSchema,
  apiErrorSchema,
  registerSchema,
  loginSchema,
  tokenInputSchema,
  emailInputSchema,
  resetPasswordSchema,
  changePasswordSchema,
} from '@relay/contracts';
import { respond } from '../../common/http-result';
import { AuthService } from './auth.service';
import { SessionsService } from '../sessions/sessions.service';
import {
  AccessService,
  CookieService,
  Public,
  AllowUnverified,
  CurrentIdentity,
  type Identity,
} from './security';
import { RateLimitService } from './rate-limit.service';
const bodySchema = (schema: z.ZodType) => ({
  schema: z.toJSONSchema(schema, {
    target: 'openapi-3.0',
    io: 'input',
    unrepresentable: 'any',
  }) as SchemaObject,
});
@ApiResponse({ status: 401, ...bodySchema(apiErrorSchema) })
@ApiResponse({ status: 403, ...bodySchema(apiErrorSchema) })
@ApiResponse({ status: 422, ...bodySchema(apiErrorSchema) })
@ApiResponse({ status: 429, ...bodySchema(apiErrorSchema) })
@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly sessions: SessionsService,
    private readonly access: AccessService,
    private readonly cookies: CookieService,
    private readonly limits: RateLimitService,
  ) {}
  @Public()
  @ApiResponse({ status: 200, ...bodySchema(apiResponseSchema(csrfSchema)) })
  @Get('csrf')
  @ApiOperation({ summary: 'Issue CSRF header token; cookie remains HttpOnly' })
  csrf(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    res.setHeader('Cache-Control', 'no-store');
    return respond({ csrfToken: this.cookies.csrf(req, res) });
  }
  @Public()
  @ApiResponse({ status: 201, ...bodySchema(apiResponseSchema(successSchema)) })
  @Post('register')
  @ApiBody(bodySchema(registerSchema))
  register(@Body() body: unknown, @Req() req: Request) {
    return this.auth.register(registerSchema.parse(body), req.ip ?? 'unknown').then(respond);
  }
  @Public()
  @ApiResponse({ status: 200, ...bodySchema(apiResponseSchema(accessSchema)) })
  @Post('login')
  @HttpCode(200)
  @ApiBody(bodySchema(loginSchema))
  async login(
    @Body() body: unknown,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.login(loginSchema.parse(body), {
      ipAddress: req.ip ?? '127.0.0.1',
      userAgent: req.headers['user-agent'],
    });
    const access = this.access.issue(result.session.userId, result.session.id, result.generation);
    this.cookies.setRefresh(res, result.refreshToken, result.session.expiresAt);
    return respond(access);
  }
  @Public()
  @ApiResponse({ status: 200, ...bodySchema(apiResponseSchema(accessSchema)) })
  @Post('refresh')
  @HttpCode(200)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.limits.consume('refresh', req.ip ?? 'unknown', 120, 60000);
    const result = await this.sessions.rotate(this.cookies.refresh(req));
    const access = this.access.issue(result.session.userId, result.session.id, result.generation);
    this.cookies.setRefresh(res, result.refreshToken, result.session.expiresAt);
    return respond(access);
  }
  @AllowUnverified()
  @ApiResponse({ status: 200, ...bodySchema(apiResponseSchema(successSchema)) })
  @ApiBearerAuth()
  @Post('logout')
  @HttpCode(200)
  async logout(@CurrentIdentity() identity: Identity, @Res({ passthrough: true }) res: Response) {
    await this.sessions.revoke(identity.userId, identity.sessionId);
    this.cookies.clearRefresh(res);
    return respond({ success: true });
  }
  @AllowUnverified()
  @ApiResponse({ status: 200, ...bodySchema(apiResponseSchema(successSchema)) })
  @ApiBearerAuth()
  @Post('logout-all')
  @HttpCode(200)
  async logoutAll(
    @CurrentIdentity() identity: Identity,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.sessions.revoke(identity.userId);
    this.cookies.clearRefresh(res);
    return respond({ success: true });
  }
  @Public()
  @ApiResponse({ status: 200, ...bodySchema(apiResponseSchema(successSchema)) })
  @Post('verify-email')
  @HttpCode(200)
  @ApiBody(bodySchema(tokenInputSchema))
  async verify(@Body() body: unknown, @Req() req: Request) {
    await this.limits.consume('verify', req.ip ?? 'unknown', 20, 60000);
    return respond(await this.auth.verifyEmail(tokenInputSchema.parse(body).token));
  }
  @AllowUnverified()
  @ApiResponse({ status: 200, ...bodySchema(apiResponseSchema(successSchema)) })
  @ApiBearerAuth()
  @Post('resend-verification')
  @HttpCode(200)
  async resend(@CurrentIdentity() identity: Identity) {
    return respond(await this.auth.resend(identity.userId));
  }
  @Public()
  @ApiResponse({ status: 200, ...bodySchema(apiResponseSchema(successSchema)) })
  @Post('forgot-password')
  @HttpCode(200)
  @ApiBody(bodySchema(emailInputSchema))
  async forgot(@Body() body: unknown, @Req() req: Request) {
    return respond(await this.auth.forgot(emailInputSchema.parse(body).email, req.ip ?? 'unknown'));
  }
  @Public()
  @ApiResponse({ status: 200, ...bodySchema(apiResponseSchema(successSchema)) })
  @Post('reset-password')
  @HttpCode(200)
  @ApiBody(bodySchema(resetPasswordSchema))
  async reset(@Body() body: unknown, @Req() req: Request) {
    await this.limits.consume('reset', req.ip ?? 'unknown', 10, 60000);
    const input = resetPasswordSchema.parse(body);
    return respond(await this.auth.resetPassword(input.token, input.password));
  }
  @ApiResponse({ status: 200, ...bodySchema(apiResponseSchema(successSchema)) })
  @ApiBearerAuth()
  @Patch('password')
  @ApiBody(bodySchema(changePasswordSchema))
  async password(
    @Body() body: unknown,
    @CurrentIdentity() identity: Identity,
    @Res({ passthrough: true }) res: Response,
  ) {
    const input = changePasswordSchema.parse(body);
    const result = await this.auth.changePassword(
      identity.userId,
      input.currentPassword,
      input.password,
    );
    this.cookies.clearRefresh(res);
    return respond(result);
  }
}
