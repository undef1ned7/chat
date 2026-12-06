import { afterEach, describe, expect, it, vi } from 'vitest';
import { readPreference, savePreference } from './preferences';
afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});
describe('nonsecret local preferences', () => {
  it.each(['light', 'dark', 'system'] as const)(
    'round trips %s and falls back from invalid values',
    (theme) => {
      expect(savePreference('relay.theme', theme)).toBe(true);
      expect(readPreference('relay.theme', ['light', 'dark', 'system'], 'system')).toBe(theme);
      localStorage.setItem('relay.theme', '{invalid}');
      expect(readPreference('relay.theme', ['light', 'dark', 'system'], 'system')).toBe('system');
    },
  );
  it.each(['ru', 'en'] as const)('round trips %s', (language) => {
    savePreference('relay.language', language);
    expect(readPreference('relay.language', ['ru', 'en'], 'ru')).toBe(language);
  });
  it('survives storage access denial, missing values and exhausted quota', () => {
    expect(readPreference('absent', ['ru', 'en'], 'ru')).toBe('ru');
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('Denied', 'SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError');
    });
    expect(readPreference('relay.language', ['ru', 'en'], 'ru')).toBe('ru');
    expect(savePreference('relay.language', 'en')).toBe(false);
  });
});
