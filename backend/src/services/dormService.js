const { query } = require('../config/database');
const SettingModel = require('../models/settingModel');

const DormService = {
  /**
   * Calculate daily budget & remaining allowance for the day
   */
  async getDailyBudget({ date } = {}) {
    // 1. Determine local Bangkok date
    let targetDateStr;
    if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
      targetDateStr = date;
    } else {
      targetDateStr = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Bangkok',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date());
    }

    const [yearStr, monthStr, dayStr] = targetDateStr.split('-');
    const year = parseInt(yearStr, 10);
    const month = parseInt(monthStr, 10); // 1-12
    const currentDay = parseInt(dayStr, 10);

    // Total days in this month
    const totalDaysInMonth = new Date(year, month, 0).getDate();
    // Remaining days in month including today
    const remainingDays = Math.max(1, totalDaysInMonth - currentDay + 1);

    // 2. Fetch dorm settings
    const budgetSource = (await SettingModel.get('dorm_budget_source')) || 'wallets';
    const monthlyAllowanceStr = await SettingModel.get('dorm_monthly_allowance');
    const selectedWalletsStr = await SettingModel.get('dorm_selected_wallets');

    let selectedWalletIds = null;
    if (selectedWalletsStr && selectedWalletsStr.trim()) {
      selectedWalletIds = selectedWalletsStr
        .split(',')
        .map(id => parseInt(id.trim(), 10))
        .filter(id => !isNaN(id) && id > 0);
      if (selectedWalletIds.length === 0) {
        selectedWalletIds = null;
      }
    }

    // 3. Calculate total funds available
    let totalFunds = 0;
    const monthlyAllowance = parseFloat(monthlyAllowanceStr) || 0;

    if (budgetSource === 'allowance' && monthlyAllowance > 0) {
      // Base allowance mode: allowance minus month-to-date expenses up to yesterday
      const startOfMonth = `${yearStr}-${monthStr}-01`;
      let mtdSql = `
        SELECT COALESCE(SUM(amount), 0)::numeric AS mtd_spent
        FROM transactions
        WHERE type = 'expense'
          AND transaction_date >= $1
          AND transaction_date < $2
      `;
      const mtdRes = await query(mtdSql, [startOfMonth, targetDateStr]);
      const mtdSpent = parseFloat(mtdRes.rows[0]?.mtd_spent) || 0;
      totalFunds = Math.max(0, monthlyAllowance - mtdSpent);
    } else {
      // Wallets mode: current balance in selected or active non-credit wallets
      let walletSql;
      let walletParams = [];

      if (selectedWalletIds && selectedWalletIds.length > 0) {
        walletSql = `
          SELECT COALESCE(SUM(balance), 0)::numeric AS balance_sum
          FROM wallets
          WHERE is_archived = false AND id = ANY($1::int[])
        `;
        walletParams = [selectedWalletIds];
      } else {
        walletSql = `
          SELECT COALESCE(SUM(balance), 0)::numeric AS balance_sum
          FROM wallets
          WHERE is_archived = false AND type NOT IN ('credit', 'credit_card')
        `;
      }

      const walletRes = await query(walletSql, walletParams);
      totalFunds = Math.max(0, parseFloat(walletRes.rows[0]?.balance_sum) || 0);
    }

    // 4. Calculate expenses spent today
    let spentTodaySql = `
      SELECT COALESCE(SUM(amount), 0)::numeric AS spent_today
      FROM transactions
      WHERE type = 'expense' AND transaction_date = $1
    `;
    const spentTodayParams = [targetDateStr];

    if (selectedWalletIds && selectedWalletIds.length > 0) {
      spentTodaySql += ` AND wallet_id = ANY($2::int[])`;
      spentTodayParams.push(selectedWalletIds);
    }

    const spentTodayRes = await query(spentTodaySql, spentTodayParams);
    const spentToday = parseFloat(spentTodayRes.rows[0]?.spent_today) || 0;

    // 5. Daily Quota & Remaining for Today
    const dailyQuota = Math.max(0, Math.round((totalFunds / remainingDays) * 100) / 100);
    const remainingToday = Math.round((dailyQuota - spentToday) * 100) / 100;

    // 6. Determine Status
    let status = 'safe';
    if (remainingToday < 0) {
      status = 'exceeded';
    } else if (dailyQuota > 0 && remainingToday <= dailyQuota * 0.25) {
      status = 'warning';
    }

    // 7. Month-end projected balance if user spends exactly dailyQuota each remaining day
    const projectedRemaining = Math.max(0, Math.round((totalFunds - spentToday) * 100) / 100);

    return {
      date: targetDateStr,
      year,
      month,
      current_day: currentDay,
      total_days_in_month: totalDaysInMonth,
      remaining_days: remainingDays,
      budget_source: budgetSource,
      monthly_allowance: monthlyAllowance,
      total_funds: totalFunds,
      daily_quota: dailyQuota,
      spent_today: spentToday,
      remaining_today: remainingToday,
      status, // 'safe' | 'warning' | 'exceeded'
      projected_remaining: projectedRemaining,
      selected_wallet_ids: selectedWalletIds,
    };
  },
};

module.exports = DormService;
