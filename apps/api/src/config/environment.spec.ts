import { validateEnvironment } from './environment';
describe('environment validation', () => {
  it('parses values and rejects unsafe or malformed configuration without exposing secrets', () => {
    expect(
      validateEnvironment({
        DATABASE_URL: 'postgresql://relay:secret@localhost/relay',
        APP_PORT: '3001',
      }).APP_PORT,
    ).toBe(3001);
    for (const changes of [
      { APP_PORT: '0' },
      { CORS_ORIGINS: '*' },
      { CORS_ORIGINS: 'http://localhost/path' },
      { DATABASE_URL: 'https://secret.example' },
    ]) {
      expect(() =>
        validateEnvironment({ DATABASE_URL: 'postgresql://localhost/relay', ...changes }),
      ).toThrow('Invalid environment:');
    }
    expect(() => validateEnvironment({ DATABASE_URL: 'sensitive-secret' })).toThrow(
      'Invalid environment: DATABASE_URL',
    );
  });
});
