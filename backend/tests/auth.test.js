const request = require('supertest');
const app = require('../src/app');
const DbHelper = require('./helpers/dbHelper');
const SettingModel = require('../src/models/settingModel');

describe('Auth & PIN Security API', () => {
  beforeEach(async () => {
    await DbHelper.cleanDb();
  });

  describe('PIN Lifecycle & Verification', () => {
    test('initially reports no PIN is configured', async () => {
      const res = await request(app).get('/api/auth/pin/status');
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.hasPin).toBe(false);
    });

    test('sets a 4-digit PIN successfully and returns auth token', async () => {
      const res = await request(app)
        .post('/api/auth/pin/set')
        .send({ pin: '5678' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.hasPin).toBe(true);
      expect(res.body.data.token).toBeDefined();

      // Check status now reports hasPin = true
      const statusRes = await request(app).get('/api/auth/pin/status');
      expect(statusRes.body.data.hasPin).toBe(true);
    });

    test('rejects setting invalid PIN format (non-4-digit)', async () => {
      const res = await request(app)
        .post('/api/auth/pin/set')
        .send({ pin: '12345' });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    test('verifies correct PIN and rejects incorrect PIN', async () => {
      // 1. Set PIN
      await request(app).post('/api/auth/pin/set').send({ pin: '4321' });

      // 2. Try wrong PIN
      const wrongRes = await request(app)
        .post('/api/auth/pin/verify')
        .send({ pin: '9999' });

      expect(wrongRes.status).toBe(401);
      expect(wrongRes.body.success).toBe(false);
      expect(wrongRes.body.message).toContain('รหัส PIN ไม่ถูกต้อง');

      // 3. Try correct PIN
      const correctRes = await request(app)
        .post('/api/auth/pin/verify')
        .send({ pin: '4321' });

      expect(correctRes.status).toBe(200);
      expect(correctRes.body.success).toBe(true);
      expect(correctRes.body.data.verified).toBe(true);
      expect(correctRes.body.data.token).toBeDefined();
    });

    test('disables PIN with correct current PIN', async () => {
      // Set PIN
      await request(app).post('/api/auth/pin/set').send({ pin: '1122' });

      // Disable with wrong PIN
      const failRes = await request(app)
        .post('/api/auth/pin/disable')
        .send({ currentPin: '0000' });
      expect(failRes.status).toBe(401);

      // Disable with correct PIN
      const successRes = await request(app)
        .post('/api/auth/pin/disable')
        .send({ currentPin: '1122' });
      expect(successRes.status).toBe(200);
      expect(successRes.body.data.hasPin).toBe(false);

      // Verify status
      const statusRes = await request(app).get('/api/auth/pin/status');
      expect(statusRes.body.data.hasPin).toBe(false);
    });
  });

  describe('Route Protection with requireAuth', () => {
    test('when PIN is NOT set, protected routes can be accessed freely', async () => {
      const res = await request(app).get('/api/entries');
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });

    test('when PIN is set, protected route rejects requests without token', async () => {
      await request(app).post('/api/auth/pin/set').send({ pin: '2468' });

      const res = await request(app).get('/api/entries');
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('กรุณายืนยันรหัส PIN');
    });

    test('when PIN is set, protected route rejects invalid token', async () => {
      await request(app).post('/api/auth/pin/set').send({ pin: '2468' });

      const res = await request(app)
        .get('/api/entries')
        .set('Authorization', 'Bearer invalid.tampered.token');

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    test('when PIN is set, protected route succeeds with valid Bearer token', async () => {
      const setRes = await request(app).post('/api/auth/pin/set').send({ pin: '2468' });
      const validToken = setRes.body.data.token;

      const res = await request(app)
        .get('/api/entries')
        .set('Authorization', `Bearer ${validToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data)).toBe(true);
    });
  });
});
