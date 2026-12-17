import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { AccessService, CookieService, SecurityGuard } from './security';
import { PasswordService } from './password.service';
import { RateLimitService } from './rate-limit.service';
@Global()
@Module({
  imports: [DatabaseModule, JwtModule.register({})],
  providers: [
    AccessService,
    CookieService,
    PasswordService,
    RateLimitService,
    { provide: APP_GUARD, useClass: SecurityGuard },
  ],
  exports: [AccessService, CookieService, PasswordService, RateLimitService, DatabaseModule],
})
export class SecurityModule {}
