const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

module.exports = async function globalSetup() {
  // Ensure test environment variables are loaded
  require('./setupEnv');

  const dbHost = process.env.DB_HOST || '127.0.0.1';
  const dbPort = parseInt(process.env.DB_PORT || '5432', 10);
  const dbUser = process.env.DB_USER || 'postgres';
  const dbPassword = process.env.DB_PASSWORD || 'postgres';
  const dbName = process.env.DB_NAME;

  // Strict check again
  if (!dbName || !dbName.endsWith('_test')) {
    throw new Error(`[SECURITY ALERT] globalSetup: DB_NAME="${dbName}" does not end with '_test'. Aborting!`);
  }

  // 1. Connect to root 'postgres' database to ensure test database exists
  const rootPool = new Pool({
    host: dbHost,
    port: dbPort,
    user: dbUser,
    password: dbPassword,
    database: 'postgres',
  });

  try {
    const checkDbRes = await rootPool.query(
      `SELECT 1 FROM pg_database WHERE datname = $1`,
      [dbName]
    );

    if (checkDbRes.rowCount === 0) {
      await rootPool.query(`CREATE DATABASE "${dbName}" WITH ENCODING 'UTF8';`);
      console.log(`\n✅ Test database "${dbName}" created successfully.`);
    }
  } finally {
    await rootPool.end();
  }

  // 2. Connect to the test database and execute schema.sql
  const testPool = new Pool({
    host: dbHost,
    port: dbPort,
    user: dbUser,
    password: dbPassword,
    database: dbName,
  });

  try {
    const schemaPath = path.resolve(__dirname, '../../database/schema.sql');
    if (fs.existsSync(schemaPath)) {
      const schemaSql = fs.readFileSync(schemaPath, 'utf8');
      await testPool.query(schemaSql);
    }

    // Ensure initial starter categories exist for tests
    const catCount = await testPool.query('SELECT COUNT(*)::int AS count FROM categories');
    if (catCount.rows[0].count === 0) {
      const starterCategories = [
        ['To-do List', 'งานและกิจกรรมที่ต้องทำให้เสร็จ', 'check-square', '#3B82F6', 1],
        ['Shopping List', 'รายการสินค้าและของใช้ที่ต้องซื้อ', 'shopping-cart', '#10B981', 2],
        ['Expense Notes', 'บันทึกค่าใช้จ่ายและงบประมาณส่วนตัว', 'wallet', '#F59E0B', 3],
        ['Personal Notes', 'บันทึกความคิด ข้อความ และไอเดีย', 'file-text', '#8B5CF6', 4],
        ['Goals', 'เป้าหมายและสิ่งที่ต้องการพัฒนาตนเอง', 'target', '#EC4899', 5],
        ['Reminders', 'สิ่งที่ต้องจำและแจ้งเตือนสำคัญ', 'bell', '#EF4444', 6],
      ];
      for (const cat of starterCategories) {
        await testPool.query(
          `INSERT INTO categories (name, description, icon, color, sort_order)
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (name) DO NOTHING`,
          cat
        );
      }
    }
  } finally {
    await testPool.end();
  }
};
