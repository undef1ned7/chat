import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiBody, type SchemaObject } from '@nestjs/swagger';
import { z } from 'zod';
import { updateProfileSchema } from '@relay/contracts';
import { respond } from '../../common/http-result';
import { AllowUnverified, CurrentIdentity, type Identity } from '../auth/security';
import { UsersService } from './users.service';
@ApiTags('Users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}
  @AllowUnverified() @Get('me') async me(@CurrentIdentity() identity: Identity) {
    return respond(await this.users.me(identity.userId));
  }
  @Patch('me')
  @ApiBody({
    schema: z.toJSONSchema(updateProfileSchema, {
      target: 'openapi-3.0',
      io: 'input',
      unrepresentable: 'any',
    }) as SchemaObject,
  })
  async update(@CurrentIdentity() identity: Identity, @Body() body: unknown) {
    return respond(await this.users.update(identity.userId, updateProfileSchema.parse(body)));
  }
}
