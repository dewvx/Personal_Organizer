const { pool } = require('../src/config/database');

afterAll(async () => {
  // Close database pool to prevent open handles after test suite finishes
  await pool.end();
});
