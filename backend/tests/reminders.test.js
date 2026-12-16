const request = require('supertest');
const app = require('../src/app');
const DbHelper = require('./helpers/dbHelper');
const ReminderModel = require('../src/models/reminderModel');

describe('Reminders API (Creation, Snooze & Recurrence)', () => {
  let authToken;

  beforeEach(async () => {
    await DbHelper.cleanDb();
    authToken = DbHelper.getAuthToken();
  });

  describe('Reminder Creation & Validation', () => {
    test('creates a standard one-time reminder', async () => {
      const futureDate = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
      const res = await request(app)
        .post('/api/reminders')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          title: 'Doctor Appointment',
          message: 'Checkup with dentist',
          remind_at: futureDate,
          repeat_type: 'none',
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      const reminder = res.body.data;
      expect(reminder.id).toBeDefined();
      expect(reminder.title).toBe('Doctor Appointment');
      expect(reminder.is_sent).toBe(false);
      expect(reminder.is_snoozed).toBe(false);
      expect(reminder.repeat_type).toBe('none');
    });

    test('rejects reminder creation without title or remind_at', async () => {
      const resWithoutTitle = await request(app)
        .post('/api/reminders')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ remind_at: new Date().toISOString() });
      expect(resWithoutTitle.status).toBe(400);

      const resWithoutDate = await request(app)
        .post('/api/reminders')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ title: 'Missing date' });
      expect(resWithoutDate.status).toBe(400);
    });
  });

  describe('Snooze & Dismiss Actions', () => {
    test('snoozes a reminder by N minutes', async () => {
      const createRes = await request(app)
        .post('/api/reminders')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          title: 'Meeting with Client',
          remind_at: new Date().toISOString(),
        });

      const reminderId = createRes.body.data.id;

      // Snooze by 25 minutes
      const snoozeRes = await request(app)
        .post(`/api/reminders/${reminderId}/snooze`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({ minutes: 25 });

      expect(snoozeRes.status).toBe(200);
      expect(snoozeRes.body.data.is_snoozed).toBe(true);
      expect(snoozeRes.body.data.snooze_until).toBeDefined();

      const snoozeUntil = new Date(snoozeRes.body.data.snooze_until).getTime();
      const expectedMin = Date.now() + 24 * 60 * 1000;
      const expectedMax = Date.now() + 26 * 60 * 1000;
      expect(snoozeUntil).toBeGreaterThanOrEqual(expectedMin);
      expect(snoozeUntil).toBeLessThanOrEqual(expectedMax);
    });

    test('dismisses a reminder and marks it as sent', async () => {
      const createRes = await request(app)
        .post('/api/reminders')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          title: 'Dismissable Reminder',
          remind_at: new Date().toISOString(),
        });

      const reminderId = createRes.body.data.id;

      const dismissRes = await request(app)
        .post(`/api/reminders/${reminderId}/dismiss`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(dismissRes.status).toBe(200);
      expect(dismissRes.body.data.is_sent).toBe(true);
      expect(dismissRes.body.data.is_snoozed).toBe(false);
      expect(dismissRes.body.data.snooze_until).toBeNull();
    });
  });

  describe('Recurrence Logic (Repeat Types: daily, weekly, monthly)', () => {
    test('creates recurring reminder with daily repeat type', async () => {
      const baseDate = new Date('2026-11-01T08:00:00.000Z');
      const createRes = await request(app)
        .post('/api/reminders')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          title: 'Daily Standup Routine',
          remind_at: baseDate.toISOString(),
          repeat_type: 'daily',
        });

      expect(createRes.status).toBe(201);
      expect(createRes.body.data.repeat_type).toBe('daily');
    });

    test('markSent on daily recurring reminder advances remind_at by 1 day without marking is_sent true', async () => {
      const initialDate = new Date('2026-11-01T08:00:00.000Z');
      const reminder = await ReminderModel.create({
        title: 'Daily Medication',
        remind_at: initialDate.toISOString(),
        repeat_type: 'daily',
      });

      // Execute markSent for daily repeat
      const updated = await ReminderModel.markSent(reminder.id, 'daily');

      // is_sent must remain FALSE for recurring reminders
      expect(updated.is_sent).toBe(false);
      expect(updated.is_snoozed).toBe(false);

      // remind_at must be advanced by 1 day
      const updatedDate = new Date(updated.remind_at);
      expect(updatedDate.getTime()).toBeGreaterThan(initialDate.getTime());
      const diffHours = (updatedDate.getTime() - initialDate.getTime()) / (1000 * 60 * 60);
      expect(Math.round(diffHours)).toBe(24);
    });

    test('markSent on non-recurring reminder marks is_sent as true', async () => {
      const initialDate = new Date('2026-11-01T08:00:00.000Z');
      const reminder = await ReminderModel.create({
        title: 'One-off Notification',
        remind_at: initialDate.toISOString(),
        repeat_type: 'none',
      });

      const updated = await ReminderModel.markSent(reminder.id, 'none');
      expect(updated.is_sent).toBe(true);
    });
  });
});
