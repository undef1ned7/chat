import base from './jest.config.cjs';
export default {
  ...base,
  roots: ['<rootDir>/test'],
  testMatch: ['**/*.integration.spec.ts'],
  setupFiles: ['<rootDir>/test/setup-integration.ts'],
  testTimeout: 15000,
};
