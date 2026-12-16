const { pool } = require('../config/database');

async function migrateDormPhase2() {
  const client = await pool.connect();
  try {
    console.log('--- Starting Migration: Dorm Phase 2 (Friends, Bills, Bill Shares) ---');
    await client.query('BEGIN');

    // 1. Table dorm_friends (สมุดรายชื่อเพื่อน / ผู้ร่วมหารเงิน)
    await client.query(`
      CREATE TABLE IF NOT EXISTS dorm_friends (
        id SERIAL PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        nickname VARCHAR(50) NULL,
        phone VARCHAR(20) NULL,
        promptpay_number VARCHAR(30) NULL,
        note TEXT NULL,
        is_archived BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Trigger for updated_at on dorm_friends
    await client.query(`
      DROP TRIGGER IF EXISTS trigger_dorm_friends_updated_at ON dorm_friends;
      CREATE TRIGGER trigger_dorm_friends_updated_at
      BEFORE UPDATE ON dorm_friends
      FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
    `);

    // 2. Table dorm_bills (บิลและรายการหารเงิน)
    await client.query(`
      CREATE TABLE IF NOT EXISTS dorm_bills (
        id SERIAL PRIMARY KEY,
        title VARCHAR(255) NOT NULL,
        total_amount NUMERIC(12, 2) NOT NULL,
        paid_by_me BOOLEAN NOT NULL DEFAULT TRUE,
        payer_friend_id INT NULL REFERENCES dorm_friends(id) ON DELETE SET NULL,
        wallet_id INT NULL REFERENCES wallets(id) ON DELETE SET NULL,
        bill_date DATE NOT NULL DEFAULT CURRENT_DATE,
        split_type VARCHAR(20) NOT NULL DEFAULT 'equal',
        note TEXT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Trigger for updated_at on dorm_bills
    await client.query(`
      DROP TRIGGER IF EXISTS trigger_dorm_bills_updated_at ON dorm_bills;
      CREATE TRIGGER trigger_dorm_bills_updated_at
      BEFORE UPDATE ON dorm_bills
      FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
    `);

    // 3. Table dorm_bill_shares (ส่วนแบ่งและสถานะเคลียร์เงินของแต่ละคน)
    await client.query(`
      CREATE TABLE IF NOT EXISTS dorm_bill_shares (
        id SERIAL PRIMARY KEY,
        bill_id INT NOT NULL REFERENCES dorm_bills(id) ON DELETE CASCADE,
        friend_id INT NOT NULL REFERENCES dorm_friends(id) ON DELETE CASCADE,
        amount NUMERIC(12, 2) NOT NULL,
        is_settled BOOLEAN NOT NULL DEFAULT FALSE,
        settled_at TIMESTAMPTZ NULL,
        settled_wallet_id INT NULL REFERENCES wallets(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Trigger for updated_at on dorm_bill_shares
    await client.query(`
      DROP TRIGGER IF EXISTS trigger_dorm_bill_shares_updated_at ON dorm_bill_shares;
      CREATE TRIGGER trigger_dorm_bill_shares_updated_at
      BEFORE UPDATE ON dorm_bill_shares
      FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
    `);

    // Indexes for fast lookup
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_dorm_bills_date ON dorm_bills(bill_date DESC);
      CREATE INDEX IF NOT EXISTS idx_dorm_bill_shares_friend ON dorm_bill_shares(friend_id, is_settled);
      CREATE INDEX IF NOT EXISTS idx_dorm_bill_shares_bill ON dorm_bill_shares(bill_id);
    `);

    await client.query('COMMIT');
    console.log('--- Migration Dorm Phase 2 Completed Successfully ---');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('--- Migration Dorm Phase 2 Failed ---', err);
    throw err;
  } finally {
    client.release();
  }
}

if (require.main === module) {
  migrateDormPhase2()
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
}

module.exports = migrateDormPhase2;
