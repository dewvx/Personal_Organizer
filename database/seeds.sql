-- ====================================================================
-- Personal Organizer Initial Seeds (PostgreSQL)
-- "One App, All Your Lists."
-- Comprehensive Starter & Demo Data
-- ====================================================================

-- 1. หมวดหมู่เริ่มต้น (Starter Categories & Budgets)
INSERT INTO categories (name, description, icon, color, sort_order, monthly_budget)
VALUES 
  ('To-do List', 'งานและกิจกรรมที่ต้องทำให้เสร็จ', 'check-square', '#3B82F6', 1, NULL),
  ('Shopping List', 'รายการสินค้าและของใช้ที่ต้องซื้อ', 'shopping-cart', '#10B981', 2, 6000),
  ('Expense Notes', 'บันทึกค่าใช้จ่ายและงบประมาณส่วนตัว', 'wallet', '#F59E0B', 3, 25000),
  ('Personal Notes', 'บันทึกความคิด ข้อความ และไอเดีย', 'file-text', '#8B5CF6', 4, NULL),
  ('Goals', 'เป้าหมายและสิ่งที่ต้องการพัฒนาตนเอง', 'target', '#EC4899', 5, NULL),
  ('Reminders', 'สิ่งที่ต้องจำและแจ้งเตือนสำคัญ', 'bell', '#EF4444', 6, NULL),
  ('สุขภาพ & ออกกำลังกาย', 'ติดตามสุขภาพ การกิน และการออกกำลังกาย', 'heart', '#06B6D4', 7, 3000),
  ('การงาน & โปรเจกต์', 'จัดการโปรเจกต์และภารกิจการทำงานสำคัญ', 'briefcase', '#6366F1', 8, NULL),
  ('ท่องเที่ยว & วันหยุด', 'แผนท่องเที่ยว ทริปเดินทาง และกิจกรรมพักผ่อน', 'compass', '#F43F5E', 9, 10000)
ON CONFLICT (name) DO UPDATE SET
  description = EXCLUDED.description,
  icon = EXCLUDED.icon,
  color = EXCLUDED.color,
  sort_order = EXCLUDED.sort_order,
  monthly_budget = COALESCE(categories.monthly_budget, EXCLUDED.monthly_budget);

-- 2. เป้าหมายชีวิต (Starter Goals)
INSERT INTO goals (title, description, target_date, target_amount, status, color, icon)
VALUES 
  ('เก็บเงินสำรองฉุกเฉิน 50,000 บาท', 'สร้างกองทุนเงินฉุกเฉินครอบคลุมค่าใช้จ่าย 3-6 เดือนเพื่อความมั่นคงทางการเงิน', CURRENT_DATE + INTERVAL '60 days', 50000, 'active', '#10B981', 'piggy-bank'),
  ('ซ้อมวิ่งมินิมาราธอน 10K ให้จบต่ำกว่า 60 นาที', 'วิ่งสะสมระยะทางให้ได้สัปดาห์ละ 20 กม. และเข้าร่วมงานวิ่งส่งท้ายปี', CURRENT_DATE + INTERVAL '45 days', 100, 'active', '#F59E0B', 'trophy'),
  ('อ่านหนังสือพัฒนาตนเองให้ครบ 12 เล่ม', 'อ่านหนังสือด้านการเงิน การบริหารเวลา และจิตวิทยาอย่างน้อยเดือนละ 1 เล่ม', CURRENT_DATE + INTERVAL '60 days', 12, 'active', '#8B5CF6', 'book-open'),
  ('ปรับปรุงโต๊ะทำงานเป็น Ergonomic Home Office', 'จัดโต๊ะทำงานเพื่อสุขภาพ เก้าอี้ Ergonomic และหน้าจอมอนิเตอร์เพื่อเพิ่มประสิทธิภาพ', CURRENT_DATE + INTERVAL '30 days', 15000, 'active', '#3B82F6', 'sparkles')
ON CONFLICT DO NOTHING;

-- 3. ข้อมูลตัวอย่างสำหรับรายการ (Sample Entries)
INSERT INTO entries (category_id, title, description, entry_date, due_date, status, priority, amount, quantity, tags, is_favorite, is_archived, recurring)
SELECT 
  id,
  'เตรียมสไลด์สรุปผลงานและ OKRs ไตรมาส 4',
  'รวบรวมตัวเลขผลงานประจำเดือนจากทีม และเตรียม Deck เพื่อนำเสนอผู้บริหาร',
  CURRENT_DATE,
  CURRENT_DATE + INTERVAL '3 days',
  'in_progress'::entry_status,
  'high'::entry_priority,
  NULL,
  NULL,
  '["work", "presentation", "okr"]'::jsonb,
  TRUE,
  FALSE,
  'none'
FROM categories WHERE name = 'To-do List'
ON CONFLICT DO NOTHING;

INSERT INTO entries (category_id, title, description, entry_date, due_date, status, priority, amount, quantity, tags, is_favorite, is_archived, recurring)
SELECT 
  id,
  'นัดตรวจสุขภาพประจำปีที่โรงพยาบาล',
  'งดน้ำงดอาหารหลังเที่ยงคืนก่อนวันตรวจ และเตรียมเอกสารประกันสุขภาพ',
  CURRENT_DATE,
  CURRENT_DATE + INTERVAL '7 days',
  'pending'::entry_status,
  'medium'::entry_priority,
  3500.00,
  NULL,
  '["health", "hospital"]'::jsonb,
  FALSE,
  FALSE,
  'yearly'
FROM categories WHERE name = 'To-do List'
ON CONFLICT DO NOTHING;

INSERT INTO entries (category_id, title, description, entry_date, due_date, status, priority, amount, quantity, tags, is_favorite, is_archived, recurring)
SELECT 
  id,
  'ต่อภาษีรถยนต์และ พ.ร.บ. ประจำปี',
  'ดำเนินการต่อภาษีและตรวจสภาพรถออนไลน์ผ่านระบบ DLT e-Service',
  CURRENT_DATE - INTERVAL '3 days',
  CURRENT_DATE + INTERVAL '1 day',
  'pending'::entry_status,
  'urgent'::entry_priority,
  2800.00,
  NULL,
  '["car", "bills", "urgent"]'::jsonb,
  TRUE,
  FALSE,
  'yearly'
FROM categories WHERE name = 'To-do List'
ON CONFLICT DO NOTHING;

INSERT INTO entries (category_id, title, description, entry_date, due_date, status, priority, amount, quantity, tags, is_favorite, is_archived, recurring)
SELECT 
  id,
  'ซื้อของสดและวัตถุดิบเข้าตู้เย็นสัปดาห์นี้',
  'ไป Tops Supermarket เตรียมของสำหรับทำอาหารคลีน 5 วัน',
  CURRENT_DATE,
  CURRENT_DATE + INTERVAL '1 day',
  'in_progress'::entry_status,
  'medium'::entry_priority,
  1450.00,
  6,
  '["groceries", "market", "health"]'::jsonb,
  TRUE,
  FALSE,
  'weekly'
FROM categories WHERE name = 'Shopping List'
ON CONFLICT DO NOTHING;

INSERT INTO entries (category_id, title, description, entry_date, due_date, status, priority, amount, quantity, tags, is_favorite, is_archived, recurring)
SELECT 
  id,
  'ชำระค่าเน็ตบ้าน AIS Fibre รายเดือน',
  'รอบบิลประจำเดือน หักบัญชีอัตโนมัติหรือสแกน QR Code',
  CURRENT_DATE,
  CURRENT_DATE + INTERVAL '4 days',
  'pending'::entry_status,
  'medium'::entry_priority,
  640.93,
  NULL,
  '["utility", "bills", "internet"]'::jsonb,
  FALSE,
  FALSE,
  'monthly'
FROM categories WHERE name = 'Expense Notes'
ON CONFLICT DO NOTHING;

-- เชื่อมโยง Entries เข้ากับ Goals
UPDATE entries e
SET goal_id = g.id
FROM goals g
WHERE g.title = 'เก็บเงินสำรองฉุกเฉิน 50,000 บาท' AND e.title = 'ออมเงินเข้ากองทุนสำรองเลี้ยงชีพ / DCA กองทุนดัชนี';

-- 4. รายการย่อย (Checklists)
INSERT INTO entry_items (entry_id, title, amount, quantity, is_completed, sort_order)
SELECT 
  e.id, 'อกไก่สดลอกหนัง 2 กก.', 160.00, 1, TRUE, 1
FROM entries e WHERE e.title = 'ซื้อของสดและวัตถุดิบเข้าตู้เย็นสัปดาห์นี้'
LIMIT 1;

INSERT INTO entry_items (entry_id, title, amount, quantity, is_completed, sort_order)
SELECT 
  e.id, 'ไข่ไก่เบอร์ 1 สด 1 แผง (30 ฟอง)', 145.00, 1, TRUE, 2
FROM entries e WHERE e.title = 'ซื้อของสดและวัตถุดิบเข้าตู้เย็นสัปดาห์นี้'
LIMIT 1;

INSERT INTO entry_items (entry_id, title, amount, quantity, is_completed, sort_order)
SELECT 
  e.id, 'บรอกโคลี & แครอท & ผักสลัด', 120.00, 1, TRUE, 3
FROM entries e WHERE e.title = 'ซื้อของสดและวัตถุดิบเข้าตู้เย็นสัปดาห์นี้'
LIMIT 1;

INSERT INTO entry_items (entry_id, title, amount, quantity, is_completed, sort_order)
SELECT 
  e.id, 'นมข้าวโอ๊ต Oatly 2 กล่อง', 230.00, 2, FALSE, 4
FROM entries e WHERE e.title = 'ซื้อของสดและวัตถุดิบเข้าตู้เย็นสัปดาห์นี้'
LIMIT 1;

-- 5. กิจวัตรประจำวัน (Habits)
INSERT INTO habits (name, description, icon, color, frequency, target_days, sort_order)
VALUES 
  ('ดื่มน้ำ 2 ลิตร', 'ดื่มน้ำสะอาดให้ครบ 8 แก้วตลอดวันเพื่อสุขภาพที่ดี', 'droplet', '#06B6D4', 'daily', 7, 1),
  ('ออกกำลังกาย 30 นาที', 'วิ่งจ๊อกกิ้ง คาร์ดิโอ หรือเวทเทรนนิ่งเบาๆ', 'activity', '#F59E0B', 'daily', 5, 2),
  ('อ่านหนังสือ 20 นาที', 'อ่านหนังสือพัฒนาตัวเองวันละบทก่อนนอน', 'book-open', '#8B5CF6', 'daily', 7, 3),
  ('นอนก่อน 5 ทุ่ม', 'เข้านอนพักผ่อนให้เพียงพอ 7-8 ชั่วโมง ตื่นมาสดชื่น', 'moon', '#3B82F6', 'daily', 7, 4),
  ('ฝึกสมาธิ / Mindfulness 10 นาที', 'ฝึกกำหนดลมหายใจและผ่อนคลายจิตใจ', 'smile', '#10B981', 'daily', 6, 5)
ON CONFLICT DO NOTHING;

-- 6. กระเป๋าเงิน (Wallets)
INSERT INTO wallets (name, type, balance, icon, color, sort_order)
VALUES 
  ('เงินสด (Cash)', 'cash', 2730.00, 'wallet', '#10B981', 1),
  ('บัญชีเงินฝาก KBank', 'bank', 38259.07, 'building-2', '#3B82F6', 2),
  ('บัตรเครดิต KTC Visa', 'credit_card', -4929.00, 'credit-card', '#EF4444', 3),
  ('TrueMoney Wallet', 'e_wallet', 1555.00, 'smartphone', '#F59E0B', 4),
  ('กองทุนเงินออมฉุกเฉิน', 'savings', 5000.00, 'piggy-bank', '#8B5CF6', 5)
ON CONFLICT DO NOTHING;
