import { Public } from '../auth/security';
import { Controller, Get, Res } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { respond } from '../../common/http-result';
import { HealthService } from './health.service';
import { livenessResponseSchema, readinessResponseSchema } from '@relay/contracts';
import { z } from 'zod';
import type { SchemaObject } from '@nestjs/swagger';
@Public()
@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}
  @Get('live')
  @ApiOperation({ summary: 'Process liveness; independent of PostgreSQL' })
  @ApiResponse({
    status: 200,
    schema: z.toJSONSchema(livenessResponseSchema, { target: 'openapi-3.0' }) as SchemaObject,
  })
  live() {
    return respond(this.health.live());
  }
  @Get('ready')
  @ApiOperation({ summary: 'Readiness; executes a bounded PostgreSQL query' })
  @ApiResponse({
    status: 200,
    schema: z.toJSONSchema(readinessResponseSchema, { target: 'openapi-3.0' }) as SchemaObject,
  })
  @ApiResponse({
    status: 503,
    schema: z.toJSONSchema(readinessResponseSchema, { target: 'openapi-3.0' }) as SchemaObject,
  })
  async ready(@Res({ passthrough: true }) response: Response) {
    const result = await this.health.ready();
    if (result.status !== 'ok') response.status(503);
    return respond(result);
  }
}
