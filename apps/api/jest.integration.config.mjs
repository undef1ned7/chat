import base from './jest.config.cjs';
export default {
  ...base,
  roots: ['<rootDir>/test'],
  testMatch: ['**/*.integration.spec.ts'],
  testTimeout: 15000,
};
