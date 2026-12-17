import { ConfigService } from '@nestjs/config';
import { createHash } from 'node:crypto';
import { PasswordService } from './password.service';
import type { Environment } from '../../config/environment';
describe('password policy and Argon2id', () => {
  const config = new ConfigService<Environment, true>({ NODE_ENV: 'production' });
  const service = new PasswordService(config);
  afterEach(() => jest.restoreAllMocks());
  it('hashes Unicode/spaces and refuses NULL hashes', async () => {
    const password = '  Привет 🌿 secret 83  ';
    const hash = await service.hash(password);
    expect(hash).toMatch(/^\$argon2id\$/);
    expect(await service.verify(hash, password)).toBe(true);
    expect(await service.verify(hash, password.trim())).toBe(false);
    expect(await service.verify(null, password)).toBe(false);
  });
  it('checks only a SHA-1 prefix with padding and refuses breached passwords', async () => {
    const password = 'Sample breach password 83!';
    const hash = createHash('sha1').update(password).digest('hex').toUpperCase();
    const fetch = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(`${hash.slice(5)}:42\r\n${'A'.repeat(35)}:0`));
    await expect(service.assertAllowed(password)).rejects.toMatchObject({
      code: 'PASSWORD_COMPROMISED',
    });
    expect(fetch.mock.calls[0]?.[0]).toBe(
      `https://api.pwnedpasswords.com/range/${hash.slice(0, 5)}`,
    );
    expect(fetch.mock.calls[0]?.[1]?.headers).toEqual({ 'Add-Padding': 'true' });
  });
  it('fails closed on an unavailable breach service and rejects common passwords without HTTP', async () => {
    const fetch = jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('network failure'));
    await expect(service.assertAllowed('password123456')).rejects.toMatchObject({
      code: 'PASSWORD_COMPROMISED',
    });
    expect(fetch).not.toHaveBeenCalled();
    await expect(service.assertAllowed('Unique meadow 73! sample')).rejects.toMatchObject({
      code: 'PASSWORD_CHECK_UNAVAILABLE',
    });
  });
});
