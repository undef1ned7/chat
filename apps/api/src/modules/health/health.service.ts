import { Injectable } from '@nestjs/common';
import type { Liveness, Readiness } from '@relay/contracts';
import { DatabaseService } from '../../infrastructure/database/database.service';
@Injectable()
export class HealthService {
  constructor(private readonly database: DatabaseService) {}
  live(): Liveness {
    return { status: 'ok' };
  }
  async ready(): Promise<Readiness> {
    const available = await this.database.isAvailable();
    return {
      status: available ? 'ok' : 'unavailable',
      dependencies: { database: available ? 'up' : 'down' },
    };
  }
}
