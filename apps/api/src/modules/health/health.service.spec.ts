import { Test } from '@nestjs/testing';
import { DatabaseService } from '../../infrastructure/database/database.service';
import { HealthService } from './health.service';
describe('HealthService', () => {
  it('keeps liveness independent and maps a database failure to unavailable', async () => {
    const isAvailable = jest.fn().mockResolvedValue(false);
    const module = await Test.createTestingModule({
      providers: [HealthService, { provide: DatabaseService, useValue: { isAvailable } }],
    }).compile();
    const health = module.get(HealthService);
    expect(health.live()).toEqual({ status: 'ok' });
    expect(isAvailable).not.toHaveBeenCalled();
    expect(await health.ready()).toEqual({
      status: 'unavailable',
      dependencies: { database: 'down' },
    });
    isAvailable.mockResolvedValue(true);
    expect((await health.ready()).status).toBe('ok');
    await module.close();
  });
});
