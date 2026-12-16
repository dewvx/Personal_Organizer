const { pool, query } = require('../../src/config/database');
const { generateToken } = require('../../src/middlewares/authGuard');

const DbHelper = {
  /**
   * Reset test tables to clean state
   */
  async cleanDb() {
    await query(`
      TRUNCATE TABLE 
        entry_attachments,
        entry_items,
        entries,
        transactions,
        monthly_budgets,
        wallets,
        reminders,
        notes,
        habit_logs,
        habits,
        goals,
        app_settings,
        dorm_bill_shares,
        dorm_bills,
        dorm_friends
      CASCADE;
    `);

    // Ensure categories exist
    const catCheck = await query('SELECT COUNT(*)::int AS count FROM categories');
    if (catCheck.rows[0].count === 0) {
      await query(`
        INSERT INTO categories (name, description, icon, color, sort_order) VALUES
          ('To-do List', 'งานและกิจกรรมที่ต้องทำให้เสร็จ', 'check-square', '#3B82F6', 1),
          ('Shopping List', 'รายการสินค้าและของใช้ที่ต้องซื้อ', 'shopping-cart', '#10B981', 2),
          ('Expense Notes', 'บันทึกค่าใช้จ่ายและงบประมาณส่วนตัว', 'wallet', '#F59E0B', 3)
        ON CONFLICT (name) DO NOTHING;
      `);
    }
  },

  /**
   * Generate valid auth bearer token for authenticated requests
   */
  getAuthToken(payload = { verified: true }) {
    return generateToken(payload);
  },

  /**
   * Get default category ID
   */
  async getDefaultCategoryId() {
    const res = await query('SELECT id FROM categories LIMIT 1');
    return res.rows[0]?.id || null;
  },
};

module.exports = DbHelper;
