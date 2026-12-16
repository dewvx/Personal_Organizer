const request = require('supertest');
const app = require('../src/app');
const DbHelper = require('./helpers/dbHelper');
const EntryModel = require('../src/models/entryModel');
const HabitModel = require('../src/models/habitModel');
const TransactionModel = require('../src/models/transactionModel');
const WalletModel = require('../src/models/walletModel');
const { query } = require('../src/config/database');

describe('Weekly Review & Bulk Task Actions API', () => {
  let authToken;

  beforeEach(async () => {
    await DbHelper.cleanDb();
    authToken = DbHelper.getAuthToken();
  });

  describe('GET /api/dashboard/reports/weekly (Weekly Review Summary)', () => {
    test('returns weekly review report with Monday-Sunday range, tasks, financials, and habits', async () => {
      // 1. Create a wallet and transactions for this week & previous week
      const wallet = await WalletModel.create({ name: 'Weekly Wallet', balance: 10000 });
      
      // We will test with a fixed reference date, e.g. 2026-11-04 (Wednesday)
      // Monday of this week: 2026-11-02, Sunday: 2026-11-08
      // Previous week: 2026-10-26 to 2026-11-01
      await TransactionModel.create({
        wallet_id: wallet.id,
        type: 'expense',
        amount: 500,
        transaction_date: '2026-11-03',
        note: 'Coffee & lunch',
      });

      await TransactionModel.create({
        wallet_id: wallet.id,
        type: 'income',
        amount: 1500,
        transaction_date: '2026-11-04',
        note: 'Freelance work',
      });

      await TransactionModel.create({
        wallet_id: wallet.id,
        type: 'expense',
        amount: 300,
        transaction_date: '2026-10-28',
        note: 'Past week dinner',
      });

      // 2. Create entries (1 completed this week, 2 pending)
      await EntryModel.create({
        title: 'Completed Task in Week',
        status: 'completed',
        entry_date: '2026-11-02',
      });

      await EntryModel.create({
        title: 'Pending Urgent Task',
        status: 'pending',
        priority: 'urgent',
        due_date: '2026-11-05',
      });

      await EntryModel.create({
        title: 'Overdue Pending Task',
        status: 'in_progress',
        priority: 'high',
        due_date: '2026-10-30',
      });

      // 3. Create a habit and log it
      const habitRes = await query(`
        INSERT INTO habits (name, icon, color, frequency, target_days)
        VALUES ('Exercise', 'activity', '#10B981', 'daily', 5)
        RETURNING id
      `);
      const habitId = habitRes.rows[0].id;
      await query(`
        INSERT INTO habit_logs (habit_id, log_date, is_completed)
        VALUES ($1, '2026-11-03', true), ($1, '2026-11-04', true)
      `, [habitId]);

      // 4. Request weekly review for date 2026-11-04
      const res = await request(app)
        .get('/api/dashboard/reports/weekly?date=2026-11-04')
        .set('Authorization', `Bearer ${authToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);

      const data = res.body.data;
      expect(data.period.startDate).toBe('2026-11-02');
      expect(data.period.endDate).toBe('2026-11-08');
      expect(data.period.prevStartDate).toBe('2026-10-26');
      expect(data.period.prevEndDate).toBe('2026-11-01');

      // Tasks
      expect(data.tasks.completedCount).toBe(1);
      expect(data.tasks.pendingCount).toBe(2);
      expect(data.tasks.completionRate).toBeGreaterThan(0);
      expect(data.tasks.completedTasks[0].title).toBe('Completed Task in Week');
      expect(data.tasks.pendingTasks).toHaveLength(2);

      // Financials
      expect(data.financials.currentExpense).toBeCloseTo(500, 2);
      expect(data.financials.currentIncome).toBeCloseTo(1500, 2);
      expect(data.financials.prevExpense).toBeCloseTo(300, 2);

      // Habits
      const foundHabit = data.habits.list.find((h) => h.id === habitId);
      expect(foundHabit).toBeDefined();
      expect(foundHabit.completed_days).toBe(2);
    });
  });

  describe('PATCH /api/entries/bulk/action (Bulk Task Management with Rollback Guarantee)', () => {
    test('successfully reschedules multiple pending tasks to next week', async () => {
      const e1 = await EntryModel.create({ title: 'Task 1', due_date: '2026-11-02' });
      const e2 = await EntryModel.create({ title: 'Task 2', due_date: '2026-11-03' });

      const res = await request(app)
        .patch('/api/entries/bulk/action')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          entry_ids: [e1.id, e2.id],
          action: 'reschedule_next_week',
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.count).toBe(2);

      const check1 = await EntryModel.findById(e1.id);
      const check2 = await EntryModel.findById(e2.id);

      expect(check1.due_date).toBe('2026-11-09');
      expect(check2.due_date).toBe('2026-11-10');
    });

    test('successfully reschedules tasks to tomorrow', async () => {
      const e1 = await EntryModel.create({ title: 'Task Tomorrow', due_date: '2026-11-01' });

      const res = await request(app)
        .patch('/api/entries/bulk/action')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          entry_ids: [e1.id],
          action: 'reschedule_tomorrow',
        });

      expect(res.status).toBe(200);
      const check = await EntryModel.findById(e1.id);
      expect(check.due_date).toBeDefined();
    });

    test('successfully marks multiple tasks as completed', async () => {
      const e1 = await EntryModel.create({ title: 'Task A', status: 'pending' });
      const e2 = await EntryModel.create({ title: 'Task B', status: 'in_progress' });

      const res = await request(app)
        .patch('/api/entries/bulk/action')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          entry_ids: [e1.id, e2.id],
          action: 'mark_completed',
        });

      expect(res.status).toBe(200);
      const check1 = await EntryModel.findById(e1.id);
      const check2 = await EntryModel.findById(e2.id);
      expect(check1.status).toBe('completed');
      expect(check2.status).toBe('completed');
    });

    test('successfully archives multiple tasks', async () => {
      const e1 = await EntryModel.create({ title: 'Archive 1', is_archived: false });
      const e2 = await EntryModel.create({ title: 'Archive 2', is_archived: false });

      const res = await request(app)
        .patch('/api/entries/bulk/action')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          entry_ids: [e1.id, e2.id],
          action: 'archive',
        });

      expect(res.status).toBe(200);
      const check1 = await EntryModel.findById(e1.id);
      const check2 = await EntryModel.findById(e2.id);
      expect(check1.is_archived).toBe(true);
      expect(check2.is_archived).toBe(true);
    });

    // CRITICAL SUCCESS CRITERION: ROLLBACK VERIFICATION
    test('CRITICAL: rolls back all changes if any single entry in the batch fails', async () => {
      const originalDueDate = '2026-11-02';
      const validEntry = await EntryModel.create({
        title: 'Valid Task To Guard',
        due_date: originalDueDate,
        status: 'pending',
      });

      const nonExistentId = 99999999;

      // Attempt bulk reschedule with 1 valid ID and 1 invalid ID
      const res = await request(app)
        .patch('/api/entries/bulk/action')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          entry_ids: [validEntry.id, nonExistentId],
          action: 'reschedule_next_week',
        });

      // Request must fail
      expect(res.status).toBeGreaterThanOrEqual(400);

      // Verify that validEntry was ROLLED BACK and NOT updated!
      const checkEntry = await EntryModel.findById(validEntry.id);
      expect(checkEntry.due_date).toBe(originalDueDate);
      expect(checkEntry.status).toBe('pending');
    });
  });
});
