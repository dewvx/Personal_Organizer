const path = require('path');
const dotenv = require('dotenv');

// 1. Force NODE_ENV to 'test'
process.env.NODE_ENV = 'test';

// 2. Load .env.test (overriding process.env)
const testEnvPath = path.resolve(__dirname, '../.env.test');
dotenv.config({ path: testEnvPath, override: true });

// Fallback to default test db name if not specified
if (!process.env.DB_NAME) {
  process.env.DB_NAME = 'personal_organizer_test';
}

// 3. Strict security check: Ensure DB_NAME ends with '_test'
if (!process.env.DB_NAME.endsWith('_test')) {
  throw new Error(
    `[SECURITY ALERT] Test database name MUST end with '_test'. Current DB_NAME="${process.env.DB_NAME}". Refusing to run tests to protect production data!`
  );
}
