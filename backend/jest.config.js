module.exports = {
  testEnvironment: 'node',
  verbose: true,
  testTimeout: 15000,
  globalSetup: '<rootDir>/tests/globalSetup.js',
  setupFiles: ['<rootDir>/tests/setupEnv.js'],
  setupFilesAfterEnv: ['<rootDir>/tests/setupAfterEnv.js'],
  testMatch: ['<rootDir>/tests/**/*.test.js'],
};
