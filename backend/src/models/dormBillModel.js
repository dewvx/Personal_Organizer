const { query, withTransaction } = require('../config/database');

const DormBillModel = {
  /**
   * Find bills with filters and populated shares
   */
  async findAll({ friend_id, is_settled, start_date, end_date } = {}) {
    const conditions = [];
    const values = [];
    let counter = 1;

    if (friend_id) {
      conditions.push(`EXISTS (SELECT 1 FROM dorm_bill_shares s WHERE s.bill_id = b.id AND s.friend_id = $${counter})`);
      values.push(parseInt(friend_id, 10));
      counter++;
    }

    if (is_settled !== undefined && is_settled !== 'all') {
      const boolSettled = is_settled === 'true' || is_settled === true;
      if (boolSettled) {
        // All shares settled
        conditions.push(`NOT EXISTS (SELECT 1 FROM dorm_bill_shares s WHERE s.bill_id = b.id AND s.is_settled = FALSE)`);
      } else {
        // Has at least one unsettled share
        conditions.push(`EXISTS (SELECT 1 FROM dorm_bill_shares s WHERE s.bill_id = b.id AND s.is_settled = FALSE)`);
      }
    }

    if (start_date) {
      conditions.push(`b.bill_date >= $${counter++}`);
      values.push(start_date);
    }

    if (end_date) {
      conditions.push(`b.bill_date <= $${counter++}`);
      values.push(end_date);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const sql = `
      SELECT 
        b.*,
        w.name AS wallet_name,
        w.icon AS wallet_icon,
        w.color AS wallet_color,
        pf.name AS payer_friend_name,
        pf.nickname AS payer_friend_nickname
      FROM dorm_bills b
      LEFT JOIN wallets w ON w.id = b.wallet_id
      LEFT JOIN dorm_friends pf ON pf.id = b.payer_friend_id
      ${whereClause}
      ORDER BY b.bill_date DESC, b.created_at DESC
    `;

    const res = await query(sql, values);
    if (res.rows.length === 0) return [];

    const billIds = res.rows.map((row) => row.id);
    const sharesSql = `
      SELECT 
        s.*,
        f.name AS friend_name,
        f.nickname AS friend_nickname,
        f.phone AS friend_phone,
        f.promptpay_number AS friend_promptpay,
        sw.name AS settled_wallet_name
      FROM dorm_bill_shares s
      JOIN dorm_friends f ON f.id = s.friend_id
      LEFT JOIN wallets sw ON sw.id = s.settled_wallet_id
      WHERE s.bill_id = ANY($1::int[])
      ORDER BY s.id ASC
    `;
    const sharesRes = await query(sharesSql, [billIds]);

    const sharesByBill = {};
    for (const share of sharesRes.rows) {
      if (!sharesByBill[share.bill_id]) {
        sharesByBill[share.bill_id] = [];
      }
      sharesByBill[share.bill_id].push({
        ...share,
        amount: parseFloat(share.amount) || 0,
      });
    }

    return res.rows.map((row) => ({
      ...row,
      total_amount: parseFloat(row.total_amount) || 0,
      shares: sharesByBill[row.id] || [],
    }));
  },

  /**
   * Find single bill by ID
   */
  async findById(id, client = null) {
    const q = client ? client.query.bind(client) : query;
    const sql = `
      SELECT 
        b.*,
        w.name AS wallet_name,
        w.icon AS wallet_icon,
        w.color AS wallet_color,
        pf.name AS payer_friend_name,
        pf.nickname AS payer_friend_nickname
      FROM dorm_bills b
      LEFT JOIN wallets w ON w.id = b.wallet_id
      LEFT JOIN dorm_friends pf ON pf.id = b.payer_friend_id
      WHERE b.id = $1
    `;
    const res = await q(sql, [id]);
    if (!res.rows[0]) return null;

    const sharesSql = `
      SELECT 
        s.*,
        f.name AS friend_name,
        f.nickname AS friend_nickname,
        f.phone AS friend_phone,
        f.promptpay_number AS friend_promptpay,
        sw.name AS settled_wallet_name
      FROM dorm_bill_shares s
      JOIN dorm_friends f ON f.id = s.friend_id
      LEFT JOIN wallets sw ON sw.id = s.settled_wallet_id
      WHERE s.bill_id = $1
      ORDER BY s.id ASC
    `;
    const sharesRes = await q(sharesSql, [id]);

    return {
      ...res.rows[0],
      total_amount: parseFloat(res.rows[0].total_amount) || 0,
      shares: sharesRes.rows.map((s) => ({
        ...s,
        amount: parseFloat(s.amount) || 0,
      })),
    };
  },

  /**
   * Create bill and its shares atomically
   */
  async create(data) {
    return await withTransaction(async (client) => {
      const {
        title,
        total_amount,
        paid_by_me = true,
        payer_friend_id = null,
        wallet_id = null,
        bill_date = new Date().toISOString().slice(0, 10),
        split_type = 'equal',
        note = null,
        shares = [], // array of { friend_id, amount }
        deduct_wallet = false, // option to record initial expense in wallet
      } = data;

      const numTotal = parseFloat(total_amount) || 0;

      // 1. If deduct_wallet is true and wallet_id is provided, create transaction in Finance
      if (deduct_wallet && wallet_id && paid_by_me) {
        await client.query(
          `INSERT INTO transactions (wallet_id, type, amount, note, transaction_date)
           VALUES ($1, 'expense', $2, $3, $4)`,
          [wallet_id, numTotal, `[หารเงินหอพัก] ${title}`, bill_date]
        );
        await client.query(
          `UPDATE wallets SET balance = balance - $1 WHERE id = $2`,
          [numTotal, wallet_id]
        );
      }

      // 2. Insert bill
      const billSql = `
        INSERT INTO dorm_bills (
          title, total_amount, paid_by_me, payer_friend_id, wallet_id, bill_date, split_type, note
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        RETURNING id
      `;
      const billRes = await client.query(billSql, [
        title,
        numTotal,
        paid_by_me,
        payer_friend_id || null,
        wallet_id || null,
        bill_date,
        split_type,
        note,
      ]);
      const billId = billRes.rows[0].id;

      // 3. Insert shares
      if (Array.isArray(shares) && shares.length > 0) {
        for (const share of shares) {
          const shareAmount = parseFloat(share.amount) || 0;
          if (share.friend_id && shareAmount > 0) {
            await client.query(
              `INSERT INTO dorm_bill_shares (bill_id, friend_id, amount, is_settled)
               VALUES ($1, $2, $3, false)`,
              [billId, share.friend_id, shareAmount]
            );
          }
        }
      }

      return await this.findById(billId, client);
    });
  },

  /**
   * Delete bill atomically
   */
  async delete(id) {
    const res = await query('DELETE FROM dorm_bills WHERE id = $1 RETURNING id', [id]);
    return res.rowCount > 0;
  },

  /**
   * Settle a specific bill share
   */
  async settleShare(shareId, { settled_wallet_id = null, create_transaction = false } = {}) {
    return await withTransaction(async (client) => {
      // 1. Fetch share with bill info
      const shareSql = `
        SELECT s.*, b.title, b.paid_by_me
        FROM dorm_bill_shares s
        JOIN dorm_bills b ON b.id = s.bill_id
        WHERE s.id = $1
      `;
      const shareRes = await client.query(shareSql, [shareId]);
      if (!shareRes.rows[0]) {
        throw new Error(`Share with ID ${shareId} not found.`);
      }

      const share = shareRes.rows[0];
      const amount = parseFloat(share.amount) || 0;

      // 2. Optionally create transaction in Finance
      if (create_transaction && settled_wallet_id && amount > 0) {
        if (share.paid_by_me) {
          // Friend pays me back -> Income to my wallet
          await client.query(
            `INSERT INTO transactions (wallet_id, type, amount, note, transaction_date)
             VALUES ($1, 'income', $2, $3, CURRENT_DATE)`,
            [settled_wallet_id, amount, `[รับเงินคืน] ${share.title}`]
          );
          await client.query(
            `UPDATE wallets SET balance = balance + $1 WHERE id = $2`,
            [amount, settled_wallet_id]
          );
        } else {
          // I pay friend back -> Expense from my wallet
          await client.query(
            `INSERT INTO transactions (wallet_id, type, amount, note, transaction_date)
             VALUES ($1, 'expense', $2, $3, CURRENT_DATE)`,
            [settled_wallet_id, amount, `[จ่ายคืนเพื่อน] ${share.title}`]
          );
          await client.query(
            `UPDATE wallets SET balance = balance - $1 WHERE id = $2`,
            [amount, settled_wallet_id]
          );
        }
      }

      // 3. Mark share settled
      await client.query(
        `UPDATE dorm_bill_shares
         SET is_settled = TRUE, settled_at = CURRENT_TIMESTAMP, settled_wallet_id = $1
         WHERE id = $2`,
        [settled_wallet_id || null, shareId]
      );

      return { success: true, share_id: shareId, is_settled: true };
    });
  },

  /**
   * Unsettle a bill share
   */
  async unsettleShare(shareId) {
    const res = await query(
      `UPDATE dorm_bill_shares
       SET is_settled = FALSE, settled_at = NULL, settled_wallet_id = NULL
       WHERE id = $1
       RETURNING id, is_settled`,
      [shareId]
    );
    return res.rows[0] || null;
  },

  /**
   * Get overall debt summary
   */
  async getDebtSummary() {
    const sumSql = `
      SELECT
        COALESCE(SUM(CASE WHEN b.paid_by_me = TRUE AND s.is_settled = FALSE THEN s.amount ELSE 0 END), 0)::numeric AS total_owed_to_me,
        COALESCE(SUM(CASE WHEN b.paid_by_me = FALSE AND s.is_settled = FALSE THEN s.amount ELSE 0 END), 0)::numeric AS total_i_owe,
        COUNT(DISTINCT CASE WHEN s.is_settled = FALSE THEN b.id END)::int AS unsettled_bills_count,
        COUNT(DISTINCT CASE WHEN s.is_settled = FALSE THEN s.friend_id END)::int AS unsettled_friends_count
      FROM dorm_bill_shares s
      JOIN dorm_bills b ON b.id = s.bill_id
    `;
    const sumRes = await query(sumSql);
    const owedToMe = parseFloat(sumRes.rows[0]?.total_owed_to_me) || 0;
    const iOwe = parseFloat(sumRes.rows[0]?.total_i_owe) || 0;

    // Longest pending debt
    const longestSql = `
      SELECT 
        s.id AS share_id,
        s.amount,
        b.id AS bill_id,
        b.title AS bill_title,
        b.bill_date,
        b.paid_by_me,
        f.id AS friend_id,
        f.name AS friend_name,
        f.nickname AS friend_nickname,
        f.phone AS friend_phone,
        f.promptpay_number AS friend_promptpay,
        (CURRENT_DATE - b.bill_date)::int AS days_pending
      FROM dorm_bill_shares s
      JOIN dorm_bills b ON b.id = s.bill_id
      JOIN dorm_friends f ON f.id = s.friend_id
      WHERE s.is_settled = FALSE
      ORDER BY b.bill_date ASC, s.created_at ASC
      LIMIT 1
    `;
    const longestRes = await query(longestSql);
    const longestPending = longestRes.rows[0]
      ? {
          ...longestRes.rows[0],
          amount: parseFloat(longestRes.rows[0].amount) || 0,
        }
      : null;

    return {
      total_owed_to_me: owedToMe,
      total_i_owe: iOwe,
      net_balance: owedToMe - iOwe,
      unsettled_bills_count: sumRes.rows[0]?.unsettled_bills_count || 0,
      unsettled_friends_count: sumRes.rows[0]?.unsettled_friends_count || 0,
      longest_pending_debt: longestPending,
    };
  },
};

module.exports = DormBillModel;
