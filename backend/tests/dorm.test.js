const request = require('supertest');
const app = require('../src/app');
const DbHelper = require('./helpers/dbHelper');
const WalletModel = require('../src/models/walletModel');
const TransactionModel = require('../src/models/transactionModel');
const SettingModel = require('../src/models/settingModel');

describe('Dorm Mode & App Settings API', () => {
  let authToken;

  beforeEach(async () => {
    await DbHelper.cleanDb();
    authToken = DbHelper.getAuthToken();
  });

  describe('Settings API (/api/settings)', () => {
    test('gets public settings and updates app settings safely', async () => {
      // 1. Get initial settings
      const getRes = await request(app)
        .get('/api/settings')
        .set('Authorization', `Bearer ${authToken}`);

      expect(getRes.status).toBe(200);
      expect(getRes.body.success).toBe(true);

      // 2. Patch dorm_mode_enabled and custom settings
      const patchRes = await request(app)
        .patch('/api/settings')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          dorm_mode_enabled: 'true',
          dorm_budget_source: 'wallets',
        });

      expect(patchRes.status).toBe(200);
      expect(patchRes.body.success).toBe(true);
      expect(patchRes.body.data.dorm_mode_enabled).toBe('true');
      expect(patchRes.body.data.dorm_budget_source).toBe('wallets');

      // 3. Sensitive key protection: attempting to patch pin_hash via /api/settings should be ignored
      await SettingModel.set('pin_hash', 'original_pin_hash');
      const exploitRes = await request(app)
        .patch('/api/settings')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          pin_hash: 'hacked_pin_hash',
          dorm_mode_enabled: 'false',
        });

      expect(exploitRes.status).toBe(200);
      // pin_hash should NOT be changed
      const currentPin = await SettingModel.get('pin_hash');
      expect(currentPin).toBe('original_pin_hash');
      // non-sensitive setting should be updated
      expect(exploitRes.body.data.dorm_mode_enabled).toBe('false');
    });
  });

  describe('Daily Budget API (/api/dorm/daily-budget)', () => {
    test('calculates daily quota, spent today, remaining today, and status', async () => {
      // Create a wallet with balance 6300
      const wallet = await WalletModel.create({
        name: 'เงินสดใช้จ่าย',
        type: 'cash',
        balance: 6300,
      });

      // Fixed reference date: 2026-11-10 (November has 30 days)
      // Remaining days including today = 30 - 10 + 1 = 21 days
      const res1 = await request(app)
        .get('/api/dorm/daily-budget?date=2026-11-10')
        .set('Authorization', `Bearer ${authToken}`);

      expect(res1.status).toBe(200);
      expect(res1.body.success).toBe(true);
      const budget1 = res1.body.data;

      expect(budget1.date).toBe('2026-11-10');
      expect(budget1.total_days_in_month).toBe(30);
      expect(budget1.current_day).toBe(10);
      expect(budget1.remaining_days).toBe(21);
      expect(budget1.total_funds).toBe(6300);
      expect(budget1.daily_quota).toBe(300); // 6300 / 21 = 300
      expect(budget1.spent_today).toBe(0);
      expect(budget1.remaining_today).toBe(300);
      expect(budget1.status).toBe('safe');

      // Now create an expense on 2026-11-10 of 100 Baht
      await TransactionModel.create({
        wallet_id: wallet.id,
        type: 'expense',
        amount: 100,
        transaction_date: '2026-11-10',
        note: 'ข้าวกลางวัน',
      });

      // Wallet balance is now 6200.
      // Daily quota = 6200 / 21 = 295.24. Spent today = 100.
      // Remaining today = 295.24 - 100 = 195.24
      const res2 = await request(app)
        .get('/api/dorm/daily-budget?date=2026-11-10')
        .set('Authorization', `Bearer ${authToken}`);

      expect(res2.status).toBe(200);
      const budget2 = res2.body.data;
      expect(budget2.spent_today).toBe(100);
      expect(budget2.total_funds).toBe(6200);
      expect(budget2.status).toBe('safe');

      // Now spend more on the same day: 500 Baht
      await TransactionModel.create({
        wallet_id: wallet.id,
        type: 'expense',
        amount: 500,
        transaction_date: '2026-11-10',
        note: 'หมูกระทะ',
      });

      // Spent today is now 600.
      // Wallet balance is now 5700. Daily quota = 5700 / 21 = 271.43
      // Remaining today = 271.43 - 600 = -328.57 -> status should be 'exceeded'
      const res3 = await request(app)
        .get('/api/dorm/daily-budget?date=2026-11-10')
        .set('Authorization', `Bearer ${authToken}`);

      expect(res3.status).toBe(200);
      const budget3 = res3.body.data;
      expect(budget3.spent_today).toBe(600);
      expect(budget3.remaining_today).toBeLessThan(0);
      expect(budget3.status).toBe('exceeded');
    });

    test('respects dorm_selected_wallets setting to isolate daily spending funds', async () => {
      // Wallet A: Daily cash (3000)
      const walletDaily = await WalletModel.create({
        name: 'กระเป๋าพกพา',
        type: 'cash',
        balance: 3000,
      });

      // Wallet B: Big savings (100000)
      const walletSavings = await WalletModel.create({
        name: 'เงินเก็บระยะยาว',
        type: 'bank',
        balance: 100000,
      });

      // Configure dorm_selected_wallets to ONLY walletDaily
      await SettingModel.set('dorm_selected_wallets', String(walletDaily.id));

      const res = await request(app)
        .get('/api/dorm/daily-budget?date=2026-11-01')
        .set('Authorization', `Bearer ${authToken}`);

      expect(res.status).toBe(200);
      // total_funds should be only 3000, not 103000
      expect(res.body.data.total_funds).toBe(3000);
      // 30 days in November, Day 1 -> 30 remaining days -> 3000 / 30 = 100 per day
      expect(res.body.data.daily_quota).toBe(100);
    });
  });
});
