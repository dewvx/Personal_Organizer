const request = require('supertest');
const app = require('../src/app');
const DbHelper = require('./helpers/dbHelper');
const WalletModel = require('../src/models/walletModel');
const DormFriendModel = require('../src/models/dormFriendModel');
const DormBillModel = require('../src/models/dormBillModel');

describe('Dorm Phase 2: Friends, Bill Splitting & Debts API', () => {
  let authToken;

  beforeEach(async () => {
    await DbHelper.cleanDb();
    authToken = DbHelper.getAuthToken();
  });

  describe('Friends Contacts API (/api/dorm/friends)', () => {
    test('creates, updates, and retrieves friend contacts', async () => {
      // 1. Create friend
      const createRes = await request(app)
        .post('/api/dorm/friends')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          name: 'ต้า พงศธร',
          nickname: 'ต้า',
          phone: '0812345678',
          promptpay_number: '0812345678',
          note: 'เพื่อนร่วมห้อง 402',
        });

      expect(createRes.status).toBe(201);
      expect(createRes.body.data.name).toBe('ต้า พงศธร');
      expect(createRes.body.data.net_balance).toBe(0);
      const friendId = createRes.body.data.id;

      // 2. Update friend
      const updateRes = await request(app)
        .patch(`/api/dorm/friends/${friendId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          nickname: 'ต้าร์',
        });

      expect(updateRes.status).toBe(200);
      expect(updateRes.body.data.nickname).toBe('ต้าร์');

      // 3. List friends
      const listRes = await request(app)
        .get('/api/dorm/friends')
        .set('Authorization', `Bearer ${authToken}`);

      expect(listRes.status).toBe(200);
      expect(listRes.body.data.length).toBe(1);
      expect(listRes.body.data[0].id).toBe(friendId);
    });

    test('rejects creating friend without name', async () => {
      const res = await request(app)
        .post('/api/dorm/friends')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          nickname: 'ไร้ชื่อ',
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });
  });

  describe('Bill Splitting & Debts Lifecycle (/api/dorm/bills & /shares)', () => {
    test('creates bill splits, calculates net debts, and handles settlement with wallet sync', async () => {
      // 1. Create friends
      const friendTa = await DormFriendModel.create({ name: 'ต้า', promptpay_number: '081-111-1111' });
      const friendBas = await DormFriendModel.create({ name: 'บาส', promptpay_number: '082-222-2222' });

      // 2. Create a wallet for payments
      const wallet = await WalletModel.create({ name: 'เงินสดย่อย', balance: 5000 });

      // 3. Bill 1: I paid for "หมูกระทะ" (900 Baht total, split with ต้า 300 and บาส 300)
      const billRes = await request(app)
        .post('/api/dorm/bills')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          title: 'หมูกระทะริมมอ',
          total_amount: 900,
          paid_by_me: true,
          wallet_id: wallet.id,
          bill_date: '2026-11-01',
          split_type: 'equal',
          shares: [
            { friend_id: friendTa.id, amount: 300 },
            { friend_id: friendBas.id, amount: 300 },
          ],
        });

      expect(billRes.status).toBe(201);
      expect(billRes.body.data.shares.length).toBe(2);
      const shareTa = billRes.body.data.shares.find((s) => s.friend_id === friendTa.id);
      const shareBas = billRes.body.data.shares.find((s) => s.friend_id === friendBas.id);

      // 4. Bill 2: ต้า paid for "กาแฟสด" (100 Baht total, I owe ต้า 50 Baht)
      await request(app)
        .post('/api/dorm/bills')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          title: 'กาแฟสด Amazon',
          total_amount: 100,
          paid_by_me: false,
          payer_friend_id: friendTa.id,
          bill_date: '2026-11-02',
          split_type: 'custom',
          shares: [{ friend_id: friendTa.id, amount: 50 }],
        });

      // 5. Check Debt Summary
      // Owed to me: 300 (from ต้า) + 300 (from บาส) = 600
      // I owe: 50 (to ต้า)
      // Net balance: 600 - 50 = 550
      const summaryRes = await request(app)
        .get('/api/dorm/debt-summary')
        .set('Authorization', `Bearer ${authToken}`);

      expect(summaryRes.status).toBe(200);
      expect(summaryRes.body.data.total_owed_to_me).toBe(600);
      expect(summaryRes.body.data.total_i_owe).toBe(50);
      expect(summaryRes.body.data.net_balance).toBe(550);
      expect(summaryRes.body.data.longest_pending_debt).not.toBeNull();
      expect(summaryRes.body.data.longest_pending_debt.bill_title).toBe('หมูกระทะริมมอ');

      // Check friend individual net balance
      const taData = await DormFriendModel.findById(friendTa.id);
      expect(taData.total_owed_to_me).toBe(300);
      expect(taData.total_i_owe).toBe(50);
      expect(taData.net_balance).toBe(250); // ต้า owes me net 250

      // 6. Settle บาส's share with wallet income sync
      // Wallet was 5000. When บาส pays back 300 with create_transaction: true, wallet should become 5300!
      const settleRes = await request(app)
        .post(`/api/dorm/shares/${shareBas.id}/settle`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          settled_wallet_id: wallet.id,
          create_transaction: true,
        });

      expect(settleRes.status).toBe(200);
      expect(settleRes.body.data.is_settled).toBe(true);

      // Verify wallet balance updated
      const updatedWallet = await WalletModel.findById(wallet.id);
      expect(updatedWallet.balance).toBe(5300);

      // Check Debt Summary after settlement
      // Owed to me now only 300 (ต้า), I owe 50 (ต้า) -> Net 250
      const summaryRes2 = await request(app)
        .get('/api/dorm/debt-summary')
        .set('Authorization', `Bearer ${authToken}`);

      expect(summaryRes2.body.data.total_owed_to_me).toBe(300);
      expect(summaryRes2.body.data.net_balance).toBe(250);
    });
  });
});
