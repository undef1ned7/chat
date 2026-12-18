import { Controller, Get, Delete, Param } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { z } from 'zod';
import { respond } from '../../common/http-result';
import { AllowUnverified, CurrentIdentity, type Identity } from '../auth/security';
import { SessionsService } from './sessions.service';
@ApiTags('Sessions')
@ApiBearerAuth()
@AllowUnverified()
@Controller('sessions')
export class SessionsController {
  constructor(private readonly sessions: SessionsService) {}
  @Get() async list(@CurrentIdentity() identity: Identity) {
    return respond(await this.sessions.list(identity.userId, identity.sessionId));
  }
  @Delete(':sessionId') async revoke(
    @CurrentIdentity() identity: Identity,
    @Param('sessionId') value: string,
  ) {
    await this.sessions.revoke(identity.userId, z.uuid().parse(value));
    return respond({ success: true });
  }
}
