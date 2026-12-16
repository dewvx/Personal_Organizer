const { query } = require('../config/database');

const DormFriendModel = {
  /**
   * Find all friends with calculated debt balances
   */
  async findAll({ is_archived = false } = {}) {
    const conditions = [];
    const values = [];

    if (is_archived !== 'all' && is_archived !== undefined) {
      conditions.push(`f.is_archived = $1`);
      values.push(is_archived === 'true' || is_archived === true);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const sql = `
      SELECT 
        f.*,
        COALESCE(SUM(CASE WHEN b.paid_by_me = TRUE AND s.is_settled = FALSE THEN s.amount ELSE 0 END), 0)::numeric AS total_owed_to_me,
        COALESCE(SUM(CASE WHEN b.paid_by_me = FALSE AND s.is_settled = FALSE THEN s.amount ELSE 0 END), 0)::numeric AS total_i_owe,
        COUNT(CASE WHEN s.is_settled = FALSE AND s.id IS NOT NULL THEN 1 END)::int AS unsettled_count
      FROM dorm_friends f
      LEFT JOIN dorm_bill_shares s ON s.friend_id = f.id
      LEFT JOIN dorm_bills b ON b.id = s.bill_id
      ${whereClause}
      GROUP BY f.id
      ORDER BY f.name ASC
    `;

    const res = await query(sql, values);
    return res.rows.map((row) => {
      const owedToMe = parseFloat(row.total_owed_to_me) || 0;
      const iOwe = parseFloat(row.total_i_owe) || 0;
      return {
        ...row,
        total_owed_to_me: owedToMe,
        total_i_owe: iOwe,
        net_balance: owedToMe - iOwe,
      };
    });
  },

  /**
   * Find friend by ID
   */
  async findById(id) {
    const sql = `
      SELECT 
        f.*,
        COALESCE(SUM(CASE WHEN b.paid_by_me = TRUE AND s.is_settled = FALSE THEN s.amount ELSE 0 END), 0)::numeric AS total_owed_to_me,
        COALESCE(SUM(CASE WHEN b.paid_by_me = FALSE AND s.is_settled = FALSE THEN s.amount ELSE 0 END), 0)::numeric AS total_i_owe,
        COUNT(CASE WHEN s.is_settled = FALSE AND s.id IS NOT NULL THEN 1 END)::int AS unsettled_count
      FROM dorm_friends f
      LEFT JOIN dorm_bill_shares s ON s.friend_id = f.id
      LEFT JOIN dorm_bills b ON b.id = s.bill_id
      WHERE f.id = $1
      GROUP BY f.id
    `;
    const res = await query(sql, [id]);
    if (!res.rows[0]) return null;

    const row = res.rows[0];
    const owedToMe = parseFloat(row.total_owed_to_me) || 0;
    const iOwe = parseFloat(row.total_i_owe) || 0;
    return {
      ...row,
      total_owed_to_me: owedToMe,
      total_i_owe: iOwe,
      net_balance: owedToMe - iOwe,
    };
  },

  /**
   * Create a new friend contact
   */
  async create(data) {
    const {
      name,
      nickname = null,
      phone = null,
      promptpay_number = null,
      note = null,
    } = data;

    const sql = `
      INSERT INTO dorm_friends (name, nickname, phone, promptpay_number, note)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING *
    `;
    const res = await query(sql, [name, nickname, phone, promptpay_number, note]);
    return {
      ...res.rows[0],
      total_owed_to_me: 0,
      total_i_owe: 0,
      net_balance: 0,
      unsettled_count: 0,
    };
  },

  /**
   * Update friend contact
   */
  async update(id, data) {
    const allowed = ['name', 'nickname', 'phone', 'promptpay_number', 'note', 'is_archived'];
    const sets = [];
    const values = [];
    let counter = 1;

    for (const key of allowed) {
      if (data[key] !== undefined) {
        sets.push(`${key} = $${counter++}`);
        values.push(data[key]);
      }
    }

    if (sets.length === 0) return await this.findById(id);

    values.push(id);
    const sql = `
      UPDATE dorm_friends
      SET ${sets.join(', ')}
      WHERE id = $${counter}
      RETURNING id
    `;
    const res = await query(sql, values);
    if (!res.rows[0]) return null;
    return await this.findById(id);
  },

  /**
   * Delete friend
   */
  async delete(id) {
    const res = await query('DELETE FROM dorm_friends WHERE id = $1 RETURNING id', [id]);
    return res.rowCount > 0;
  },
};

module.exports = DormFriendModel;
