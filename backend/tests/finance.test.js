const request = require('supertest');
const app = require('../src/app');
const DbHelper = require('./helpers/dbHelper');

describe('Finance API (Wallets, Transactions & Transfer Balance Integrity)', () => {
  let authToken;

  beforeEach(async () => {
    await DbHelper.cleanDb();
    authToken = DbHelper.getAuthToken();
  });

  describe('Wallets Management', () => {
    test('creates a wallet with initial balance', async () => {
      const res = await request(app)
        .post('/api/finance/wallets')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          name: 'Main Bank Account',
          type: 'bank',
          balance: 5000,
          color: '#3B82F6',
          icon: 'landmark',
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.name).toBe('Main Bank Account');
      expect(parseFloat(res.body.data.balance)).toBeCloseTo(5000, 2);
    });

    test('retrieves all wallets', async () => {
      await request(app)
        .post('/api/finance/wallets')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ name: 'Cash', balance: 1000 });

      await request(app)
        .post('/api/finance/wallets')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ name: 'Savings', balance: 20000 });

      const res = await request(app)
        .get('/api/finance/wallets')
        .set('Authorization', `Bearer ${authToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(2);
    });
  });

  describe('Transactions: Income, Expense & Transfer Balance Integrity', () => {
    test('creates expense and income transactions and adjusts wallet balance correctly', async () => {
      // 1. Create wallet with 1,000 THB
      const walletRes = await request(app)
        .post('/api/finance/wallets')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ name: 'Pocket Cash', balance: 1000 });
      const walletId = walletRes.body.data.id;

      // 2. Create expense transaction of 300 THB
      const expenseRes = await request(app)
        .post('/api/finance/transactions')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          wallet_id: walletId,
          type: 'expense',
          amount: 300,
          note: 'Dinner with friends',
        });
      expect(expenseRes.status).toBe(201);

      // Verify wallet balance decreased to 700
      let checkWallet = await request(app)
        .get(`/api/finance/wallets/${walletId}`)
        .set('Authorization', `Bearer ${authToken}`);
      expect(parseFloat(checkWallet.body.data.balance)).toBeCloseTo(700, 2);

      // 3. Create income transaction of 500 THB
      const incomeRes = await request(app)
        .post('/api/finance/transactions')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          wallet_id: walletId,
          type: 'income',
          amount: 500,
          note: 'Freelance payment',
        });
      expect(incomeRes.status).toBe(201);

      // Verify wallet balance increased to 1,200
      checkWallet = await request(app)
        .get(`/api/finance/wallets/${walletId}`)
        .set('Authorization', `Bearer ${authToken}`);
      expect(parseFloat(checkWallet.body.data.balance)).toBeCloseTo(1200, 2);
    });

    test('transfers funds between wallets and verifies balances ON BOTH SIDES', async () => {
      // 1. Create Wallet A (Source) with 2,000 THB
      const walletARes = await request(app)
        .post('/api/finance/wallets')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ name: 'Checking Account (A)', balance: 2000 });
      const walletAId = walletARes.body.data.id;

      // 2. Create Wallet B (Destination) with 500 THB
      const walletBRes = await request(app)
        .post('/api/finance/wallets')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ name: 'Savings Account (B)', balance: 500 });
      const walletBId = walletBRes.body.data.id;

      // 3. Transfer 800 THB from Wallet A to Wallet B
      const transferRes = await request(app)
        .post('/api/finance/transactions')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          wallet_id: walletAId,
          to_wallet_id: walletBId,
          type: 'transfer',
          amount: 800,
          note: 'Monthly emergency savings allocation',
        });

      expect(transferRes.status).toBe(201);
      expect(transferRes.body.success).toBe(true);
      expect(transferRes.body.data.type).toBe('transfer');
      expect(parseFloat(transferRes.body.data.amount)).toBeCloseTo(800, 2);
      const transactionId = transferRes.body.data.id;

      // 4. CRITICAL SUCCESS CRITERION: Verify balances on BOTH sides!
      // Source Wallet A: 2000 - 800 = 1200
      const getWalletARes = await request(app)
        .get(`/api/finance/wallets/${walletAId}`)
        .set('Authorization', `Bearer ${authToken}`);
      expect(getWalletARes.status).toBe(200);
      expect(parseFloat(getWalletARes.body.data.balance)).toBeCloseTo(1200, 2);

      // Destination Wallet B: 500 + 800 = 1300
      const getWalletBRes = await request(app)
        .get(`/api/finance/wallets/${walletBId}`)
        .set('Authorization', `Bearer ${authToken}`);
      expect(getWalletBRes.status).toBe(200);
      expect(parseFloat(getWalletBRes.body.data.balance)).toBeCloseTo(1300, 2);

      // 5. Deleting the transfer transaction should revert balances on BOTH sides
      const deleteRes = await request(app)
        .delete(`/api/finance/transactions/${transactionId}`)
        .set('Authorization', `Bearer ${authToken}`);
      expect(deleteRes.status).toBe(200);

      const revertedARes = await request(app)
        .get(`/api/finance/wallets/${walletAId}`)
        .set('Authorization', `Bearer ${authToken}`);
      expect(parseFloat(revertedARes.body.data.balance)).toBeCloseTo(2000, 2);

      const revertedBRes = await request(app)
        .get(`/api/finance/wallets/${walletBId}`)
        .set('Authorization', `Bearer ${authToken}`);
      expect(parseFloat(revertedBRes.body.data.balance)).toBeCloseTo(500, 2);
    });

    test('rejects transfer transaction to the same wallet', async () => {
      const walletRes = await request(app)
        .post('/api/finance/wallets')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ name: 'Solo Wallet', balance: 1000 });
      const walletId = walletRes.body.data.id;

      const res = await request(app)
        .post('/api/finance/transactions')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          wallet_id: walletId,
          to_wallet_id: walletId,
          type: 'transfer',
          amount: 100,
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('ไม่สามารถโอนเงินเข้ากระเป๋าเดียวกันได้');
    });

    test('rejects transfer transaction without destination wallet', async () => {
      const walletRes = await request(app)
        .post('/api/finance/wallets')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ name: 'Solo Wallet', balance: 1000 });
      const walletId = walletRes.body.data.id;

      const res = await request(app)
        .post('/api/finance/transactions')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          wallet_id: walletId,
          type: 'transfer',
          amount: 100,
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('การโอนเงินต้องระบุกระเป๋าเงินปลายทาง');
    });
  });
});
