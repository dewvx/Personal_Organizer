const request = require('supertest');
const app = require('../src/app');
const DbHelper = require('./helpers/dbHelper');

describe('Entries API (CRUD & Sub-items Calculation)', () => {
  let authToken;
  let categoryId;

  beforeEach(async () => {
    await DbHelper.cleanDb();
    authToken = DbHelper.getAuthToken();
    categoryId = await DbHelper.getDefaultCategoryId();
  });

  describe('Entry Creation & Total Amount Calculation', () => {
    test('creates entry with sub-items and auto-calculates total amount from sub-items', async () => {
      const entryData = {
        title: 'Weekly Grocery Shopping',
        description: 'Supermarket list',
        category_id: categoryId,
        priority: 'high',
        items: [
          { title: 'Organic Milk', amount: 95.5, quantity: 2, is_completed: false },
          { title: 'Whole Wheat Bread', amount: 65, quantity: 1, is_completed: false },
          { title: 'Eggs pack', amount: 120, quantity: 1, is_completed: false },
        ],
      };

      const res = await request(app)
        .post('/api/entries')
        .set('Authorization', `Bearer ${authToken}`)
        .send(entryData);

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      const created = res.body.data;
      expect(created.id).toBeDefined();
      expect(created.title).toBe('Weekly Grocery Shopping');
      expect(created.items).toHaveLength(3);

      // Verify total amount sum: 95.5 + 65 + 120 = 280.5
      expect(parseFloat(created.amount)).toBeCloseTo(280.5, 2);
    });

    test('creates entry without sub-items using direct amount', async () => {
      const entryData = {
        title: 'Direct Expense Item',
        amount: 350.75,
        priority: 'medium',
      };

      const res = await request(app)
        .post('/api/entries')
        .set('Authorization', `Bearer ${authToken}`)
        .send(entryData);

      expect(res.status).toBe(201);
      expect(parseFloat(res.body.data.amount)).toBeCloseTo(350.75, 2);
      expect(res.body.data.items).toEqual([]);
    });

    test('rejects entry creation when title is missing or empty', async () => {
      const res = await request(app)
        .post('/api/entries')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ title: '   ', amount: 100 });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    // BUG REPRODUCTION (Rule 5: Marked as skip + TODO, do not fix production code)
    test.skip('TODO [BUG]: EntryModel.create fails with NaN when sub-item quantity or amount is omitted', async () => {
      const res = await request(app)
        .post('/api/entries')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          title: 'Item with omitted sub-item quantity',
          items: [{ title: 'Sub-item without quantity', amount: 50 }],
        });

      // Current behavior in production: Throws PostgreSQL "invalid input syntax for type integer: 'NaN'"
      // Expected behavior once fixed: Should default quantity to 1 and succeed with 201
      expect(res.status).toBe(201);
    });
  });

  describe('Entry Retrieval & Updates', () => {
    test('retrieves an entry by ID including its sub-items', async () => {
      const createRes = await request(app)
        .post('/api/entries')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          title: 'Inspectable Entry',
          items: [{ title: 'Sub-task 1', amount: 50, quantity: 1, is_completed: false }],
        });

      const entryId = createRes.body.data.id;

      const getRes = await request(app)
        .get(`/api/entries/${entryId}`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(getRes.status).toBe(200);
      expect(getRes.body.data.id).toBe(entryId);
      expect(getRes.body.data.title).toBe('Inspectable Entry');
      expect(getRes.body.data.items).toHaveLength(1);
    });

    test('updates entry fields successfully', async () => {
      const createRes = await request(app)
        .post('/api/entries')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ title: 'Initial Title', priority: 'low' });

      const entryId = createRes.body.data.id;

      const updateRes = await request(app)
        .put(`/api/entries/${entryId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          title: 'Updated Title',
          priority: 'urgent',
          status: 'in_progress',
        });

      expect(updateRes.status).toBe(200);
      expect(updateRes.body.data.title).toBe('Updated Title');
      expect(updateRes.body.data.priority).toBe('urgent');
      expect(updateRes.body.data.status).toBe('in_progress');
    });
  });

  describe('Sub-item Management & Dynamic Amount Syncing', () => {
    test('adding sub-item dynamically increases parent entry amount', async () => {
      // 1. Create entry with initial sub-items totaling 100
      const createRes = await request(app)
        .post('/api/entries')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          title: 'Dynamic Calculation Test',
          items: [{ title: 'Item 1', amount: 100, quantity: 1, is_completed: false }],
        });

      const entryId = createRes.body.data.id;
      expect(parseFloat(createRes.body.data.amount)).toBeCloseTo(100, 2);

      // 2. Add another sub-item with amount 150
      const addItemRes = await request(app)
        .post(`/api/entries/${entryId}/items`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({ title: 'Item 2', amount: 150, quantity: 1, is_completed: false });

      expect(addItemRes.status).toBe(201);
      expect(addItemRes.body.data.items).toHaveLength(2);
      expect(parseFloat(addItemRes.body.data.amount)).toBeCloseTo(250, 2);
    });

    test('toggles sub-item completion status', async () => {
      const createRes = await request(app)
        .post('/api/entries')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          title: 'Toggle Item Test',
          items: [{ title: 'Check item', amount: 0, quantity: 1, is_completed: false }],
        });

      const entryId = createRes.body.data.id;
      const itemId = createRes.body.data.items[0].id;

      const toggleRes = await request(app)
        .patch(`/api/entries/items/${itemId}/toggle`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({ is_completed: true });

      expect(toggleRes.status).toBe(200);
      const updatedItem = toggleRes.body.data.items.find((i) => i.id === itemId);
      expect(updatedItem.is_completed).toBe(true);
    });

    test('deleting sub-item dynamically updates parent entry amount', async () => {
      const createRes = await request(app)
        .post('/api/entries')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          title: 'Delete Item Test',
          items: [
            { title: 'Keep Item', amount: 200, quantity: 1, is_completed: false },
            { title: 'Remove Item', amount: 80, quantity: 1, is_completed: false },
          ],
        });

      const entryId = createRes.body.data.id;
      const itemToDeleteId = createRes.body.data.items[1].id;

      // Delete the second sub-item
      const deleteItemRes = await request(app)
        .delete(`/api/entries/items/${itemToDeleteId}`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(deleteItemRes.status).toBe(200);

      // Verify parent entry reflects new total
      const getRes = await request(app)
        .get(`/api/entries/${entryId}`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(getRes.body.data.items).toHaveLength(1);
      expect(parseFloat(getRes.body.data.amount)).toBeCloseTo(200, 2);
    });
  });

  describe('Entry Deletion', () => {
    test('deletes an entry and returns 404 on subsequent get', async () => {
      const createRes = await request(app)
        .post('/api/entries')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ title: 'To Be Deleted' });

      const entryId = createRes.body.data.id;

      const deleteRes = await request(app)
        .delete(`/api/entries/${entryId}`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(deleteRes.status).toBe(200);

      const getRes = await request(app)
        .get(`/api/entries/${entryId}`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(getRes.status).toBe(404);
    });
  });
});
