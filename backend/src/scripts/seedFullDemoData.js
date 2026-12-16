/**
 * Comprehensive Sample Data Generator for Personal Organizer
 * Seeds realistic, rich Thai demo data across all modules:
 * - Categories & Custom Budgets
 * - Goals & Milestones
 * - Entries & Checklist Items
 * - Daily Habits & 10-day Habit Logs (with streaks)
 * - Wallets & Multi-type Transactions (Income, Expense, Transfer)
 * - Monthly Budgets (2026-11)
 * - Notes & Journal entries with Moods & Linked Goals
 * - Smart Reminders with Schedules
 */

require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
const { pool, withTransaction } = require('../config/database');

async function seedData() {
  console.log('🚀 Starting comprehensive demo data seeding...');

  await withTransaction(async (client) => {
    // ----------------------------------------------------
    // 1. Categories
    // ----------------------------------------------------
    console.log('📦 1. Setting up Categories & Budgets...');
    
    // Default & new categories
    const categoriesData = [
      { name: 'To-do List', description: 'งานและกิจกรรมที่ต้องทำให้เสร็จ', icon: 'check-square', color: '#3B82F6', sort_order: 1, budget: null },
      { name: 'Shopping List', description: 'รายการสินค้าและของใช้ที่ต้องซื้อ', icon: 'shopping-cart', color: '#10B981', sort_order: 2, budget: 6000 },
      { name: 'Expense Notes', description: 'บันทึกค่าใช้จ่ายและงบประมาณส่วนตัว', icon: 'wallet', color: '#F59E0B', sort_order: 3, budget: 25000 },
      { name: 'Personal Notes', description: 'บันทึกความคิด ข้อความ และไอเดีย', icon: 'file-text', color: '#8B5CF6', sort_order: 4, budget: null },
      { name: 'Goals', description: 'เป้าหมายและสิ่งที่ต้องการพัฒนาตนเอง', icon: 'target', color: '#EC4899', sort_order: 5, budget: null },
      { name: 'Reminders', description: 'สิ่งที่ต้องจำและแจ้งเตือนสำคัญ', icon: 'bell', color: '#EF4444', sort_order: 6, budget: null },
      { name: 'สุขภาพ & ออกกำลังกาย', description: 'ติดตามสุขภาพ การกิน และการออกกำลังกาย', icon: 'heart', color: '#06B6D4', sort_order: 7, budget: 3000 },
      { name: 'การงาน & โปรเจกต์', description: 'จัดการโปรเจกต์และภารกิจการทำงานสำคัญ', icon: 'briefcase', color: '#6366F1', sort_order: 8, budget: null },
      { name: 'ท่องเที่ยว & วันหยุด', description: 'แผนท่องเที่ยว ทริปเดินทาง และกิจกรรมพักผ่อน', icon: 'compass', color: '#F43F5E', sort_order: 9, budget: 10000 },
    ];

    const categoryMap = new Map();

    for (const cat of categoriesData) {
      const res = await client.query(`
        INSERT INTO categories (name, description, icon, color, sort_order, monthly_budget)
        VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT (name) DO UPDATE SET
          description = EXCLUDED.description,
          icon = EXCLUDED.icon,
          color = EXCLUDED.color,
          sort_order = EXCLUDED.sort_order,
          monthly_budget = COALESCE(categories.monthly_budget, EXCLUDED.monthly_budget)
        RETURNING id, name
      `, [cat.name, cat.description, cat.icon, cat.color, cat.sort_order, cat.budget]);
      categoryMap.set(cat.name, res.rows[0].id);
    }

    // Also fetch any other existing categories
    const allCats = await client.query('SELECT id, name FROM categories');
    allCats.rows.forEach(r => categoryMap.set(r.name, r.id));

    // ----------------------------------------------------
    // 2. Goals & Milestones
    // ----------------------------------------------------
    console.log('🎯 2. Setting up Goals...');
    const goalsData = [
      {
        title: 'เก็บเงินสำรองฉุกเฉิน 50,000 บาท',
        description: 'สร้างกองทุนเงินฉุกเฉินครอบคลุมค่าใช้จ่าย 3-6 เดือนเพื่อความมั่นคงทางการเงิน',
        target_date: '2026-12-31',
        target_amount: 50000,
        status: 'active',
        color: '#10B981',
        icon: 'piggy-bank'
      },
      {
        title: 'ซ้อมวิ่งมินิมาราธอน 10K ให้จบต่ำกว่า 60 นาที',
        description: 'วิ่งสะสมระยะทางให้ได้สัปดาห์ละ 20 กม. และเข้าร่วมงานวิ่งส่งท้ายปี',
        target_date: '2026-12-15',
        target_amount: 100, // 100 km total training
        status: 'active',
        color: '#F59E0B',
        icon: 'trophy'
      },
      {
        title: 'อ่านหนังสือพัฒนาตนเองให้ครบ 12 เล่ม',
        description: 'อ่านหนังสือด้านการเงิน การบริหารเวลา และจิตวิทยาอย่างน้อยเดือนละ 1 เล่ม',
        target_date: '2026-12-31',
        target_amount: 12,
        status: 'active',
        color: '#8B5CF6',
        icon: 'book-open'
      },
      {
        title: 'ปรับปรุงโต๊ะทำงานเป็น Ergonomic Home Office',
        description: 'จัดโต๊ะทำงานเพื่อสุขภาพ เก้าอี้ Ergonomic และหน้าจอมอนิเตอร์เพื่อเพิ่มประสิทธิภาพ',
        target_date: '2026-11-30',
        target_amount: 15000,
        status: 'active',
        color: '#3B82F6',
        icon: 'sparkles'
      }
    ];

    const goalMap = new Map();
    for (const g of goalsData) {
      const checkGoal = await client.query('SELECT id FROM goals WHERE title = $1', [g.title]);
      let goalId;
      if (checkGoal.rows.length > 0) {
        goalId = checkGoal.rows[0].id;
        await client.query(`
          UPDATE goals SET 
            description = $1, target_date = $2, target_amount = $3, status = $4, color = $5, icon = $6
          WHERE id = $7
        `, [g.description, g.target_date, g.target_amount, g.status, g.color, g.icon, goalId]);
      } else {
        const insertRes = await client.query(`
          INSERT INTO goals (title, description, target_date, target_amount, status, color, icon)
          VALUES ($1, $2, $3, $4, $5, $6, $7)
          RETURNING id
        `, [g.title, g.description, g.target_date, g.target_amount, g.status, g.color, g.icon]);
        goalId = insertRes.rows[0].id;
      }
      goalMap.set(g.title, goalId);
    }

    // ----------------------------------------------------
    // 3. Entries & Entry Items (Checklists)
    // ----------------------------------------------------
    console.log('📝 3. Setting up Entries & Checklists...');
    const entriesData = [
      {
        category: 'To-do List',
        title: 'เตรียมสไลด์สรุปผลงานและ OKRs ไตรมาส 4',
        description: 'รวบรวมตัวเลขผลงานประจำเดือนจากทีม และเตรียม Deck เพื่อนำเสนอผู้บริหาร',
        entry_date: '2026-11-01',
        due_date: '2026-11-04',
        status: 'in_progress',
        priority: 'high',
        amount: null,
        tags: ['work', 'presentation', 'okr'],
        is_favorite: true,
        is_archived: false,
        recurring: 'none',
        goal_title: null,
        items: [
          { title: 'ดึงข้อมูลสถิติยอดผู้ใช้งานจากฐานข้อมูล', is_completed: true, amount: 0 },
          { title: 'ออกแบบสไลด์สรุปเนื้อหา 12 หน้า', is_completed: true, amount: 0 },
          { title: 'ตรวจทานตัวเลขและคำผิดกับหัวหน้าทีม', is_completed: false, amount: 0 },
          { title: 'ซ้อมพรีเซนต์จับเวลาไม่เกิน 15 นาที', is_completed: false, amount: 0 }
        ]
      },
      {
        category: 'To-do List',
        title: 'นัดตรวจสุขภาพประจำปีที่โรงพยาบาล',
        description: 'งดน้ำงดอาหารหลังเที่ยงคืนก่อนวันตรวจ และเตรียมเอกสารประกันสุขภาพ',
        entry_date: '2026-11-01',
        due_date: '2026-11-08',
        status: 'pending',
        priority: 'medium',
        amount: 3500,
        tags: ['health', 'hospital'],
        is_favorite: false,
        is_archived: false,
        recurring: 'yearly',
        goal_title: null,
        items: [
          { title: 'โทรคอนเฟิร์มคิวกับโรงพยาบาล', is_completed: true, amount: 0 },
          { title: 'เตรียมผลตรวจย้อนหลังปีก่อนหน้า', is_completed: false, amount: 0 }
        ]
      },
      {
        category: 'To-do List',
        title: 'ต่อภาษีรถยนต์และ พ.ร.บ. ประจำปี',
        description: 'ดำเนินการต่อภาษีและตรวจสภาพรถออนไลน์ผ่านระบบ DLT e-Service',
        entry_date: '2026-10-28',
        due_date: '2026-11-02',
        status: 'pending',
        priority: 'urgent',
        amount: 2800,
        tags: ['car', 'bills', 'urgent'],
        is_favorite: true,
        is_archived: false,
        recurring: 'yearly',
        goal_title: null,
        items: [
          { title: 'นำรถเข้าตรวจสภาพ ตรอ.', is_completed: true, amount: 200 },
          { title: 'ซื้อ พ.ร.บ. คุ้มครองผู้ประสบภัยจากรถ', is_completed: false, amount: 645 },
          { title: 'ชำระภาษีป้ายวงกลมประจำปี', is_completed: false, amount: 1955 }
        ]
      },
      {
        category: 'Shopping List',
        title: 'ซื้อของสดและวัตถุดิบเข้าตู้เย็นสัปดาห์นี้',
        description: 'ไป Tops Supermarket เตรียมของสำหรับทำอาหารคลีน 5 วัน',
        entry_date: '2026-11-01',
        due_date: '2026-11-02',
        status: 'in_progress',
        priority: 'medium',
        amount: 1450,
        tags: ['groceries', 'market', 'health'],
        is_favorite: true,
        is_archived: false,
        recurring: 'weekly',
        goal_title: null,
        items: [
          { title: 'อกไก่สดลอกหนัง 2 กก.', is_completed: true, amount: 160 },
          { title: 'ไข่ไก่เบอร์ 1 สด 1 แผง (30 ฟอง)', is_completed: true, amount: 145 },
          { title: 'บรอกโคลี & แครอท & บล็อกโคลี่', is_completed: true, amount: 120 },
          { title: 'นมข้าวโอ๊ต Oatly 2 กล่อง', is_completed: false, amount: 230 },
          { title: 'ข้าวไรซ์เบอร์รี่เกษตรอินทรีย์ 2 กก.', is_completed: false, amount: 180 },
          { title: 'แอปเปิลฟูจิ & ผลไม้สดตามฤดูกาล', is_completed: false, amount: 190 }
        ]
      },
      {
        category: 'Shopping List',
        title: 'สั่งซื้อเมาส์เพื่อสุขภาพ Ergonomic Vertical Mouse',
        description: 'แก้ปัญหาอาการปวดข้อมือจากการนั่งทำงานหน้าจอคอมพิวเตอร์นานๆ',
        entry_date: '2026-10-30',
        due_date: '2026-11-03',
        status: 'pending',
        priority: 'medium',
        amount: 1590,
        tags: ['gadget', 'work', 'ergonomics'],
        is_favorite: false,
        is_archived: false,
        recurring: 'none',
        goal_title: 'ปรับปรุงโต๊ะทำงานเป็น Ergonomic Home Office',
        items: [
          { title: 'เทียบรีวิว Logitech Lift vs MX Vertical', is_completed: true, amount: 0 },
          { title: 'กดสั่งซื้อและใช้โค้ดลดวัน Payday', is_completed: false, amount: 1590 }
        ]
      },
      {
        category: 'Shopping List',
        title: 'ซื้อของใช้ในบ้านและห้องน้ำ',
        description: 'แวะซื้อที่ Big C หรือสั่งออนไลน์จัดส่งถึงบ้าน',
        entry_date: '2026-10-31',
        due_date: '2026-11-05',
        status: 'pending',
        priority: 'low',
        amount: 680,
        tags: ['home', 'cleaning'],
        is_favorite: false,
        is_archived: false,
        recurring: 'monthly',
        goal_title: null,
        items: [
          { title: 'น้ำยาซักผ้า & น้ำยาปรับผ้านุ่มสูตรเข้มข้น', is_completed: false, amount: 240 },
          { title: 'ยาสีฟันสมุนไพร 2 หลอด', is_completed: false, amount: 190 },
          { title: 'กระดาษทิชชูม้วน 24 ม้วน', is_completed: false, amount: 250 }
        ]
      },
      {
        category: 'Expense Notes',
        title: 'ชำระค่าเน็ตบ้าน AIS Fibre รายเดือน',
        description: 'รอบบิลประจำเดือนพฤศจิกายน หักบัญชีอัตโนมัติหรือสแกน QR Code',
        entry_date: '2026-11-01',
        due_date: '2026-11-05',
        status: 'pending',
        priority: 'medium',
        amount: 640.93,
        tags: ['utility', 'bills', 'internet'],
        is_favorite: false,
        is_archived: false,
        recurring: 'monthly',
        goal_title: null,
        items: []
      },
      {
        category: 'Expense Notes',
        title: 'ค่าบริการไฟฟ้าและการประปานครหลวง',
        description: 'ชำระผ่าน App Mobile Banking ก่อนวันครบกำหนดเพื่อไม่ให้มีค่าปรับ',
        entry_date: '2026-11-01',
        due_date: '2026-11-12',
        status: 'pending',
        priority: 'medium',
        amount: 1850,
        tags: ['utility', 'bills', 'electricity'],
        is_favorite: false,
        is_archived: false,
        recurring: 'monthly',
        goal_title: null,
        items: [
          { title: 'ค่าไฟฟ้านครหลวง (MEA)', is_completed: false, amount: 1620 },
          { title: 'ค่าน้ำประปานครหลวง (MWA)', is_completed: false, amount: 230 }
        ]
      },
      {
        category: 'Expense Notes',
        title: 'ออมเงินเข้ากองทุนสำรองเลี้ยงชีพ / DCA กองทุนดัชนี',
        description: 'ตัดเงินออมอัตโนมัติทุกต้นเดือนตามแผนการเงินระยะยาว',
        entry_date: '2026-11-01',
        due_date: '2026-11-01',
        status: 'completed',
        priority: 'high',
        amount: 5000,
        tags: ['investment', 'savings', 'emergency_fund'],
        is_favorite: true,
        is_archived: false,
        recurring: 'monthly',
        goal_title: 'เก็บเงินสำรองฉุกเฉิน 50,000 บาท',
        items: [
          { title: 'โอนเงินเข้าบัญชีเงินออมดอกเบี้ยสูง 3,000 บาท', is_completed: true, amount: 3000 },
          { title: 'DCA กองทุนรวมดัชนี S&P500 2,000 บาท', is_completed: true, amount: 2000 }
        ]
      },
      {
        category: 'สุขภาพ & ออกกำลังกาย',
        title: 'ซ้อมวิ่งระยะไกล Long Run 8 กิโลเมตร',
        description: 'วิ่งเพซสบายนิ่มนวล (Zone 2) ที่สวนหลวง ร.9 เพื่อเสริมสร้างความอดทนของกล้ามเนื้อ',
        entry_date: '2026-10-31',
        due_date: '2026-10-31',
        status: 'completed',
        priority: 'medium',
        amount: null,
        tags: ['running', 'fitness', 'training'],
        is_favorite: true,
        is_archived: false,
        recurring: 'weekly',
        goal_title: 'ซ้อมวิ่งมินิมาราธอน 10K ให้จบต่ำกว่า 60 นาที',
        items: [
          { title: 'วอร์มอัพยืดเหยียด Dynamic Stretches 10 นาที', is_completed: true, amount: 0 },
          { title: 'วิ่งสะสมระยะ 8.2 กม. (เวลา 52 นาที)', is_completed: true, amount: 0 },
          { title: 'คูลดาวน์และจิบเกลือแร่ทดแทนน้ำ', is_completed: true, amount: 0 }
        ]
      },
      {
        category: 'การงาน & โปรเจกต์',
        title: 'พัฒนาโมดูล AI Personal Assistant และ Data Export',
        description: 'เพิ่มฟีเจอร์ส่งออกรายงานสถิติเป็น CSV/Excel และสรุปบทเรียนประจำสัปดาห์',
        entry_date: '2026-10-29',
        due_date: '2026-11-06',
        status: 'in_progress',
        priority: 'high',
        amount: null,
        tags: ['dev', 'project', 'ai'],
        is_favorite: true,
        is_archived: false,
        recurring: 'none',
        goal_title: null,
        items: [
          { title: 'ออกแบบ Database Schema & Migration Scripts', is_completed: true, amount: 0 },
          { title: 'สร้าง RESTful API Endpoints ใน Express.js', is_completed: true, amount: 0 },
          { title: 'สร้าง UI Components ใน React & TailwindCSS', is_completed: false, amount: 0 },
          { title: 'เขียน Automated Unit Tests ครอบคลุมฟังก์ชันหลัก', is_completed: false, amount: 0 }
        ]
      },
      {
        category: 'Personal Notes',
        title: 'อ่านหนังสือ Atomic Habits จบบทที่ 4-6',
        description: 'จดบันทึกประเด็นสำคัญเรื่อง Habit Stacking และ Environment Design',
        entry_date: '2026-10-30',
        due_date: '2026-11-01',
        status: 'completed',
        priority: 'low',
        amount: null,
        tags: ['reading', 'self_development'],
        is_favorite: false,
        is_archived: false,
        recurring: 'none',
        goal_title: 'อ่านหนังสือพัฒนาตนเองให้ครบ 12 เล่ม',
        items: []
      },
      {
        category: 'To-do List',
        title: 'สำรองข้อมูล (Backup) คอมพิวเตอร์และมือถือลง External Drive',
        description: 'ทำงานเรียบร้อยในสัปดาห์ที่ผ่านมา ไฟล์รูปภาพและโค้ดปลอดภัยครบถ้วน',
        entry_date: '2026-10-25',
        due_date: '2026-10-25',
        status: 'completed',
        priority: 'low',
        amount: null,
        tags: ['backup', 'tech'],
        is_favorite: false,
        is_archived: true, // Archived for testing ArchivePage!
        recurring: 'monthly',
        goal_title: null,
        items: []
      }
    ];

    const entryIdMap = new Map();

    for (const ent of entriesData) {
      const categoryId = categoryMap.get(ent.category) || null;
      const goalId = ent.goal_title ? goalMap.get(ent.goal_title) || null : null;

      // Check if entry exists by title
      const checkEntry = await client.query('SELECT id FROM entries WHERE title = $1', [ent.title]);
      let entryId;
      if (checkEntry.rows.length > 0) {
        entryId = checkEntry.rows[0].id;
        await client.query(`
          UPDATE entries SET
            category_id = $1, description = $2, entry_date = $3, due_date = $4,
            status = $5::entry_status, priority = $6::entry_priority, amount = $7,
            tags = $8::jsonb, is_favorite = $9, is_archived = $10, recurring = $11, goal_id = $12
          WHERE id = $13
        `, [
          categoryId, ent.description, ent.entry_date, ent.due_date,
          ent.status, ent.priority, ent.amount,
          JSON.stringify(ent.tags), ent.is_favorite, ent.is_archived, ent.recurring, goalId,
          entryId
        ]);
      } else {
        const insertRes = await client.query(`
          INSERT INTO entries (
            category_id, title, description, entry_date, due_date,
            status, priority, amount, tags, is_favorite, is_archived, recurring, goal_id
          )
          VALUES ($1, $2, $3, $4, $5, $6::entry_status, $7::entry_priority, $8, $9::jsonb, $10, $11, $12, $13)
          RETURNING id
        `, [
          categoryId, ent.title, ent.description, ent.entry_date, ent.due_date,
          ent.status, ent.priority, ent.amount,
          JSON.stringify(ent.tags), ent.is_favorite, ent.is_archived, ent.recurring, goalId
        ]);
        entryId = insertRes.rows[0].id;
      }
      entryIdMap.set(ent.title, entryId);

      // Insert checklist items if any
      if (ent.items && ent.items.length > 0) {
        await client.query('DELETE FROM entry_items WHERE entry_id = $1', [entryId]);
        let sortOrder = 1;
        for (const item of ent.items) {
          await client.query(`
            INSERT INTO entry_items (entry_id, title, amount, is_completed, sort_order)
            VALUES ($1, $2, $3, $4, $5)
          `, [entryId, item.title, item.amount || 0, item.is_completed, sortOrder++]);
        }
      }
    }

    // ----------------------------------------------------
    // 4. Habits & 10-day Habit Logs
    // ----------------------------------------------------
    console.log('🌱 4. Setting up Habits & Activity Logs...');
    const habitsData = [
      { name: 'ดื่มน้ำ 2 ลิตร', description: 'ดื่มน้ำสะอาดให้ครบ 8 แก้วตลอดวันเพื่อสุขภาพที่ดี', icon: 'droplet', color: '#06B6D4', frequency: 'daily', target_days: 7, sort_order: 1 },
      { name: 'ออกกำลังกาย 30 นาที', description: 'วิ่งจ๊อกกิ้ง คาร์ดิโอ หรือเวทเทรนนิ่งเบาๆ', icon: 'activity', color: '#F59E0B', frequency: 'daily', target_days: 5, sort_order: 2 },
      { name: 'อ่านหนังสือ 20 นาที', description: 'อ่านหนังสือพัฒนาตัวเองวันละบทก่อนนอน', icon: 'book-open', color: '#8B5CF6', frequency: 'daily', target_days: 7, sort_order: 3 },
      { name: 'นอนก่อน 5 ทุ่ม', description: 'เข้านอนพักผ่อนให้เพียงพอ 7-8 ชั่วโมง ตื่นมาสดชื่น', icon: 'moon', color: '#3B82F6', frequency: 'daily', target_days: 7, sort_order: 4 },
      { name: 'ฝึกสมาธิ / Mindfulness 10 นาที', description: 'ฝึกกำหนดลมหายใจและผ่อนคลายจิตใจ', icon: 'smile', color: '#10B981', frequency: 'daily', target_days: 6, sort_order: 5 }
    ];

    const habitIds = [];
    for (const h of habitsData) {
      const checkHabit = await client.query('SELECT id FROM habits WHERE name = $1', [h.name]);
      let habitId;
      if (checkHabit.rows.length > 0) {
        habitId = checkHabit.rows[0].id;
        await client.query(`
          UPDATE habits SET
            description = $1, icon = $2, color = $3, frequency = $4, target_days = $5, sort_order = $6
          WHERE id = $7
        `, [h.description, h.icon, h.color, h.frequency, h.target_days, h.sort_order, habitId]);
      } else {
        const insertRes = await client.query(`
          INSERT INTO habits (name, description, icon, color, frequency, target_days, sort_order)
          VALUES ($1, $2, $3, $4, $5, $6, $7)
          RETURNING id
        `, [h.name, h.description, h.icon, h.color, h.frequency, h.target_days, h.sort_order]);
        habitId = insertRes.rows[0].id;
      }
      habitIds.push({ id: habitId, name: h.name });
    }

    // Populate past 10 days of habit logs (2026-10-23 to 2026-11-01)
    console.log('📅 Seeding 10 days of habit completion logs...');
    const dates = [];
    const baseDate = new Date('2026-11-01T00:00:00Z');
    for (let i = 9; i >= 0; i--) {
      const d = new Date(baseDate);
      d.setUTCDate(baseDate.getUTCDate() - i);
      dates.push(d.toISOString().slice(0, 10));
    }

    // Completion patterns for realistic streaks
    for (const habit of habitIds) {
      for (let i = 0; i < dates.length; i++) {
        const dateStr = dates[i];
        let completed = true;
        // Introduce small realistic variation
        if (habit.name === 'ออกกำลังกาย 30 นาที' && (i === 1 || i === 5)) {
          completed = false; // rest days
        } else if (habit.name === 'นอนก่อน 5 ทุ่ม' && i === 4) {
          completed = false;
        } else if (habit.name === 'ฝึกสมาธิ / Mindfulness 10 นาที' && i === 2) {
          completed = false;
        }

        await client.query(`
          INSERT INTO habit_logs (habit_id, log_date, is_completed)
          VALUES ($1, $2::date, $3)
          ON CONFLICT (habit_id, log_date) DO UPDATE SET
            is_completed = EXCLUDED.is_completed
        `, [habit.id, dateStr, completed]);
      }
    }

    // ----------------------------------------------------
    // 5. Wallets
    // ----------------------------------------------------
    console.log('💳 5. Setting up Wallets...');
    const walletsData = [
      { name: 'เงินสด (Cash)', type: 'cash', icon: 'wallet', color: '#10B981', sort_order: 1 },
      { name: 'บัญชีเงินฝาก KBank', type: 'bank', icon: 'building-2', color: '#3B82F6', sort_order: 2 },
      { name: 'บัตรเครดิต KTC Visa', type: 'credit_card', icon: 'credit-card', color: '#EF4444', sort_order: 3 },
      { name: 'TrueMoney Wallet', type: 'e_wallet', icon: 'smartphone', color: '#F59E0B', sort_order: 4 },
      { name: 'กองทุนเงินออมฉุกเฉิน', type: 'savings', icon: 'piggy-bank', color: '#8B5CF6', sort_order: 5 },
    ];

    const walletMap = new Map();
    for (const w of walletsData) {
      // Find or update
      const checkW = await client.query('SELECT id FROM wallets WHERE name = $1', [w.name]);
      let wId;
      if (checkW.rows.length > 0) {
        wId = checkW.rows[0].id;
        await client.query(`
          UPDATE wallets SET type = $1, icon = $2, color = $3, sort_order = $4 WHERE id = $5
        `, [w.type, w.icon, w.color, w.sort_order, wId]);
      } else {
        const ins = await client.query(`
          INSERT INTO wallets (name, type, balance, icon, color, sort_order)
          VALUES ($1, $2, 0, $3, $4, $5)
          RETURNING id
        `, [w.name, w.type, w.icon, w.color, w.sort_order]);
        wId = ins.rows[0].id;
      }
      walletMap.set(w.name, wId);
    }

    // Also map old default wallet names if present
    const allWallets = await client.query('SELECT id, name FROM wallets');
    allWallets.rows.forEach(r => {
      walletMap.set(r.name, r.id);
      if (r.name.includes('เงินสด')) walletMap.set('cash', r.id);
      if (r.name.includes('ธนาคาร')) walletMap.set('bank', r.id);
    });

    const cashWalletId = walletMap.get('เงินสด (Cash)') || walletMap.get('cash') || allWallets.rows[0].id;
    const bankWalletId = walletMap.get('บัญชีเงินฝาก KBank') || walletMap.get('bank') || allWallets.rows[1].id;
    const creditCardId = walletMap.get('บัตรเครดิต KTC Visa') || cashWalletId;
    const eWalletId = walletMap.get('TrueMoney Wallet') || cashWalletId;
    const savingsId = walletMap.get('กองทุนเงินออมฉุกเฉิน') || bankWalletId;

    // Reset balances to zero before calculating transactions
    await client.query('UPDATE wallets SET balance = 0');
    // Clear old transactions for clean replay
    await client.query('DELETE FROM transactions');

    // ----------------------------------------------------
    // 6. Transactions (Income, Expenses, Transfers)
    // ----------------------------------------------------
    console.log('📊 6. Setting up Transactions & Cashflows...');
    const transactionsData = [
      // Incomes
      {
        wallet_id: bankWalletId,
        category: null,
        type: 'income',
        amount: 48000,
        note: 'เงินเดือนประจำเดือนพฤศจิกายน (Salary)',
        tags: ['salary', 'income', 'monthly'],
        transaction_date: '2026-10-31'
      },
      {
        wallet_id: bankWalletId,
        category: null,
        type: 'income',
        amount: 1250,
        note: 'เงินปันผลจากกองทุนรวมตราสารหนี้',
        tags: ['dividend', 'investment'],
        transaction_date: '2026-10-28'
      },
      {
        wallet_id: eWalletId,
        category: null,
        type: 'income',
        amount: 300,
        note: 'Cashback เงินคืนจากการใช้จ่ายโปรโมชั่น',
        tags: ['cashback', 'reward'],
        transaction_date: '2026-11-01'
      },

      // Transfers
      {
        wallet_id: bankWalletId,
        to_wallet_id: cashWalletId,
        type: 'transfer',
        amount: 3000,
        note: 'ถอนเงินสดจากตู้ ATM KBank ไว้ใช้จ่ายประจำสัปดาห์',
        tags: ['atm', 'cash'],
        transaction_date: '2026-10-31'
      },
      {
        wallet_id: bankWalletId,
        to_wallet_id: eWalletId,
        type: 'transfer',
        amount: 1500,
        note: 'เติมเงิน TrueMoney สำหรับชำระค่าบริการและซื้อของ',
        tags: ['topup', 'wallet'],
        transaction_date: '2026-11-01'
      },
      {
        wallet_id: bankWalletId,
        to_wallet_id: savingsId,
        type: 'transfer',
        amount: 5000,
        note: 'โอนเงินเข้าบัญชีเงินออมฉุกเฉินประจำเดือน',
        tags: ['savings', 'emergency_fund'],
        transaction_date: '2026-11-01'
      },

      // Expenses
      {
        wallet_id: cashWalletId,
        category: 'Shopping List',
        type: 'expense',
        amount: 180,
        note: 'ซื้อผลไม้สดและกาแฟโบราณตลาดเช้า',
        tags: ['food', 'breakfast'],
        transaction_date: '2026-11-01'
      },
      {
        wallet_id: cashWalletId,
        category: 'Expense Notes',
        type: 'expense',
        amount: 90,
        note: 'ค่าเดินทางรถไฟฟ้า BTS ไปทำธุระ',
        tags: ['transport', 'bts'],
        transaction_date: '2026-11-01'
      },
      {
        wallet_id: bankWalletId,
        category: 'Expense Notes',
        type: 'expense',
        amount: 640.93,
        note: 'ชำระค่าเน็ตบ้าน AIS Fibre รอบบิล พ.ย.',
        tags: ['bills', 'internet'],
        transaction_date: '2026-11-01'
      },
      {
        wallet_id: creditCardId,
        category: 'Shopping List',
        type: 'expense',
        amount: 1420,
        note: 'ซื้อของสดและวัตถุดิบทำอาหาร Tops Supermarket',
        tags: ['groceries', 'market'],
        transaction_date: '2026-10-31'
      },
      {
        wallet_id: creditCardId,
        category: 'Expense Notes',
        type: 'expense',
        amount: 1500,
        note: 'เติมน้ำมันรถยนต์ PTT Gas Station',
        tags: ['transport', 'gasoline'],
        transaction_date: '2026-10-30'
      },
      {
        wallet_id: creditCardId,
        category: 'Expense Notes',
        type: 'expense',
        amount: 419,
        note: 'ค่าบริการรายเดือน Netflix & Spotify Family',
        tags: ['subscription', 'entertainment'],
        transaction_date: '2026-10-29'
      },
      {
        wallet_id: bankWalletId,
        category: 'Expense Notes',
        type: 'expense',
        amount: 850,
        note: 'ทานมื้อค่ำสังสรรค์ชาบูกับเพื่อนร่วมงาน',
        tags: ['food', 'dinner', 'social'],
        transaction_date: '2026-10-30'
      },
      {
        wallet_id: eWalletId,
        category: 'Shopping List',
        type: 'expense',
        amount: 245,
        note: 'สั่งขนมปังและเครื่องดื่ม GrabFood อาหารว่างบ่าย',
        tags: ['food', 'delivery'],
        transaction_date: '2026-11-01'
      },
      {
        wallet_id: creditCardId,
        category: 'Shopping List',
        type: 'expense',
        amount: 1590,
        note: 'สั่งซื้อเมาส์ไร้สาย Ergonomic จาก Shopee Mall',
        tags: ['gadget', 'work'],
        transaction_date: '2026-10-31'
      }
    ];

    for (const tx of transactionsData) {
      const categoryId = tx.category ? categoryMap.get(tx.category) || null : null;
      await client.query(`
        INSERT INTO transactions (
          wallet_id, category_id, to_wallet_id, type, amount,
          note, tags, transaction_date
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::date)
      `, [
        tx.wallet_id,
        categoryId,
        tx.to_wallet_id || null,
        tx.type,
        tx.amount,
        tx.note,
        JSON.stringify(tx.tags),
        tx.transaction_date
      ]);

      // Apply balance adjustment
      if (tx.type === 'income') {
        await client.query('UPDATE wallets SET balance = balance + $1 WHERE id = $2', [tx.amount, tx.wallet_id]);
      } else if (tx.type === 'expense') {
        await client.query('UPDATE wallets SET balance = balance - $1 WHERE id = $2', [tx.amount, tx.wallet_id]);
      } else if (tx.type === 'transfer') {
        await client.query('UPDATE wallets SET balance = balance - $1 WHERE id = $2', [tx.amount, tx.wallet_id]);
        if (tx.to_wallet_id) {
          await client.query('UPDATE wallets SET balance = balance + $1 WHERE id = $2', [tx.amount, tx.to_wallet_id]);
        }
      }
    }

    // ----------------------------------------------------
    // 7. Monthly Budgets
    // ----------------------------------------------------
    console.log('📈 7. Setting up Monthly Budgets (2026-11)...');
    const budgetsData = [
      { category: 'Expense Notes', year_month: '2026-11', amount: 25000 },
      { category: 'Shopping List', year_month: '2026-11', amount: 6000 },
      { category: 'สุขภาพ & ออกกำลังกาย', year_month: '2026-11', amount: 3000 },
      { category: 'ท่องเที่ยว & วันหยุด', year_month: '2026-11', amount: 8000 },
      // Also seed previous month 2026-10
      { category: 'Expense Notes', year_month: '2026-10', amount: 25000 },
      { category: 'Shopping List', year_month: '2026-10', amount: 6000 },
    ];

    for (const b of budgetsData) {
      const catId = categoryMap.get(b.category);
      if (catId) {
        await client.query(`
          INSERT INTO monthly_budgets (category_id, year_month, budget_amount)
          VALUES ($1, $2, $3)
          ON CONFLICT (category_id, year_month) DO UPDATE SET
            budget_amount = EXCLUDED.budget_amount
        `, [catId, b.year_month, b.amount]);
      }
    }

    // ----------------------------------------------------
    // 8. Notes & Daily Journal
    // ----------------------------------------------------
    console.log('📖 8. Setting up Notes & Journal Entries...');
    await client.query('DELETE FROM notes');

    const notesData = [
      {
        title: 'ก้าวแรกของเดือนใหม่: พฤศจิกายน 2569 🎯',
        content: `ต้อนรับเดือนพฤศจิกายนด้วยความมุ่งมั่นและพลังใจเต็มเปี่ยม!

สิ่งที่ตั้งใจจะโฟกัสเป็นพิเศษในเดือนนี้:
1. การเงิน: รักษาวินัยการออมฉุกเฉินให้ได้ครบ 5,000 บาท/เดือน และคุมค่าใช้จ่ายกินดื่มไม่ให้เกินงบ
2. สุขภาพ: วิ่งสะสมระยะอย่างต่อเนื่อง 3-4 วันต่อสัปดาห์ เตรียมพร้อมสำหรับงานวิ่ง 10K
3. การพัฒนาตนเอง: อ่านหนังสือ Atomic Habits ให้จบ และเริ่มศึกษาด้าน Full-stack & AI Agents เพิ่มเติม

"ความสำเร็จเกิดจากสิ่งเล็กๆ ที่ทำซ้ำๆ ทุกวัน ไม่ใช่สิ่งที่ทำครั้งเดียวแล้วจบ"`,
        note_type: 'journal',
        mood: 'great',
        tags: ['journal', 'monthly_goals', 'mindset', 'life'],
        is_pinned: true,
        color: '#10B981',
        note_date: '2026-11-01',
        linked_entry_title: 'เตรียมสไลด์สรุปผลงานและ OKRs ไตรมาส 4',
        linked_goal_title: 'เก็บเงินสำรองฉุกเฉิน 50,000 บาท'
      },
      {
        title: 'สรุป 4 กฎทองของการสร้างนิสัยจากหนังสือ Atomic Habits 📚',
        content: `สรุปใจความสำคัญจากหนังสือของ James Clear:
1. Make it Obvious (ทำให้เห็นชัดเจน): จัดสภาพแวดล้อมให้พร้อม วางรองเท้าวิ่งไว้หน้าประตู เตรียมขวดน้ำไว้บนโต๊ะทำงาน
2. Make it Attractive (ทำให้น่าดึงดูด): ใช้เทคนิค Habit Stacking คู่กับ Temptation Bundling (เช่น ฟังพอดแคสต์ที่ชอบเฉพาะตอนวิ่งเท่านั้น)
3. Make it Easy (ทำให้ง่ายเข้าไว้): ลดแรงเสียดทาน (Friction) กฎ 2 นาที - เริ่มต้นด้วยการกระทำที่ใช้เวลาไม่เกิน 2 นาที
4. Make it Satisfying (ทำให้น่าพึงพอใจ): ให้รางวัลตัวเองทันที ติดตาม Habit Tracker ขีดถูกทุกวันที่ทำสำเร็จ`,
        note_type: 'note',
        mood: 'great',
        tags: ['books', 'productivity', 'habits', 'summary'],
        is_pinned: true,
        color: '#8B5CF6',
        note_date: '2026-10-31',
        linked_entry_title: null,
        linked_goal_title: 'อ่านหนังสือพัฒนาตนเองให้ครบ 12 เล่ม'
      },
      {
        title: 'วิ่งสะสมระยะ Long Run 8K วันนี้ทำเวลาได้น่าประทับใจ 🏃‍♂️',
        content: `อากาศตอนเช้า 6 โมงที่สวนสาธารณะกำลังสบาย ลมเย็น ลมหายใจเข้าออกเป็นจังหวะคงที่
- ระยะทาง: 8.21 กิโลเมตร
- เวลาเฉลี่ย: Pace 6:20 min/km
- อัตราการเต้นหัวใจเฉลี่ย: 142 bpm (Zone 2)

รู้สึกว่ากล้ามเนื้อขาเริ่มคุ้นเคยกับระยะยาวขึ้นเรื่อยๆ มั่นใจว่าจะสามารถวิ่งจบ 10K Sub-60 ได้อย่างแน่นอน!`,
        note_type: 'journal',
        mood: 'good',
        tags: ['running', 'workout', 'cardio', 'health'],
        is_pinned: false,
        color: '#F59E0B',
        note_date: '2026-10-31',
        linked_entry_title: 'ซ้อมวิ่งระยะไกล Long Run 8 กิโลเมตร',
        linked_goal_title: 'ซ้อมวิ่งมินิมาราธอน 10K ให้จบต่ำกว่า 60 นาที'
      },
      {
        title: 'ไอเดียฟีเจอร์สำหรับเวอร์ชันถัดไป (Roadmap)',
        content: `- [ ] ระบบวิเคราะห์การใช้จ่ายด้วย AI พร้อมแนะนำจุดที่ประหยัดเงินได้
- [ ] วิดเจ็ต Heatmap ความถี่ของการบันทึกไดอารี่ใน Dashboard
- [ ] รองรับการแนบสลิปโอนเงินแล้วอ่านยอดเงินด้วย OCR อัตโนมัติ
- [ ] ระบบส่งออกรายงานประมวลผลสรุปสิ้นปี (Year-in-Review)`,
        note_type: 'note',
        mood: null,
        tags: ['ideas', 'roadmap', 'feature', 'tech'],
        is_pinned: false,
        color: '#3B82F6',
        note_date: '2026-10-30',
        linked_entry_title: 'พัฒนาโมดูล AI Personal Assistant และ Data Export',
        linked_goal_title: null
      },
      {
        title: 'ร้านอาหาร & คาเฟ่บรรยากาศดีที่อยากไปลอง ☕',
        content: `1. Nana Coffee Roasters - กาแฟ Specialty ย่านอารีย์
2. ร้านราเมง Mensho Tokyo - ราเมงซุปเป็ดเข้มข้น สุขุมวิท 31
3. คาเฟ่ริมแม่น้ำเจ้าพระยา สำหรับนั่งอ่านหนังสือวันอาทิตย์`,
        note_type: 'quick',
        mood: null,
        tags: ['cafe', 'food', 'lifestyle'],
        is_pinned: false,
        color: '#EC4899',
        note_date: '2026-10-29',
        linked_entry_title: null,
        linked_goal_title: null
      }
    ];

    const noteIdMap = new Map();
    for (const n of notesData) {
      const linkedEntryId = n.linked_entry_title ? entryIdMap.get(n.linked_entry_title) || null : null;
      const linkedGoalId = n.linked_goal_title ? goalMap.get(n.linked_goal_title) || null : null;

      const ins = await client.query(`
        INSERT INTO notes (
          title, content, note_type, mood, tags, is_pinned, color,
          linked_entry_id, linked_goal_id, note_date
        )
        VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8, $9, $10::date)
        RETURNING id
      `, [
        n.title, n.content, n.note_type, n.mood, JSON.stringify(n.tags),
        n.is_pinned, n.color, linkedEntryId, linkedGoalId, n.note_date
      ]);
      noteIdMap.set(n.title, ins.rows[0].id);
    }

    // ----------------------------------------------------
    // 9. Smart Reminders
    // ----------------------------------------------------
    console.log('⏰ 9. Setting up Smart Reminders...');
    await client.query('DELETE FROM reminders');

    const remindersData = [
      {
        title: 'ดื่มน้ำเปล่า 1 แก้วใหญ่รับเช้าวันใหม่ 💧',
        message: 'เริ่มต้นวันด้วยน้ำอุ่นหรือน้ำอุณหภูมิห้อง กระตุ้นระบบเผาผลาญและสมองให้ตื่นตัว',
        remind_at: '2026-11-01T08:00:00+07:00',
        repeat_type: 'daily',
        entry_title: null,
        note_title: null
      },
      {
        title: 'รับประทานวิตามินรวมและน้ำมันปลาหลังอาหารเช้า 💊',
        message: 'บำรุงสมอง สายตา และเสริมภูมิคุ้มกันร่างกาย',
        remind_at: '2026-11-01T08:30:00+07:00',
        repeat_type: 'daily',
        entry_title: null,
        note_title: null
      },
      {
        title: 'ชำระค่าบริการอินเทอร์เน็ต AIS Fibre 🌐',
        message: 'ครบกำหนดชำระรอบบิลต้นเดือน ยอด 640.93 บาท เพื่อการใช้งานต่อเนื่องไม่มีสะดุด',
        remind_at: '2026-11-04T10:00:00+07:00',
        repeat_type: 'monthly',
        entry_title: 'ชำระค่าเน็ตบ้าน AIS Fibre รายเดือน',
        note_title: null
      },
      {
        title: 'พักสายตาและยืดเหยียดร่างกาย 5 นาที 🧘‍♂️',
        message: 'นั่งทำงานหน้าจอติดต่อกันนาน อย่าลืมพักสายตามองไกลและยืดกล้ามเนื้อคอบ่าไหล่',
        remind_at: '2026-11-01T14:30:00+07:00',
        repeat_type: 'daily',
        entry_title: null,
        note_title: null
      },
      {
        title: 'เตรียมสไลด์นำเสนอผลงาน Q4 ให้พร้อม 📊',
        message: 'ตรวจทานไฟล์พรีเซนต์และกราฟสรุปยอดขายก่อนเข้าประชุมวันพรุ่งนี้',
        remind_at: '2026-11-03T16:00:00+07:00',
        repeat_type: 'none',
        entry_title: 'เตรียมสไลด์สรุปผลงานและ OKRs ไตรมาส 4',
        note_title: null
      },
      {
        title: 'สรุปบันทึกรายรับ-รายจ่ายและไดอารี่ประจำวัน ✍️',
        message: 'ใช้เวลา 5 นาทีก่อนนอน ตรวจสอบยอดเงิน และจดบันทึก 1 สิ่งดีๆ ที่เกิดขึ้นในวันนี้',
        remind_at: '2026-11-01T21:30:00+07:00',
        repeat_type: 'daily',
        entry_title: null,
        note_title: 'ก้าวแรกของเดือนใหม่: พฤศจิกายน 2569 🎯'
      }
    ];

    for (const r of remindersData) {
      const entryId = r.entry_title ? entryIdMap.get(r.entry_title) || null : null;
      const noteId = r.note_title ? noteIdMap.get(r.note_title) || null : null;

      await client.query(`
        INSERT INTO reminders (
          entry_id, note_id, title, message, remind_at, repeat_type, is_sent
        )
        VALUES ($1, $2, $3, $4, $5::timestamptz, $6, false)
      `, [entryId, noteId, r.title, r.message, r.remind_at, r.repeat_type]);
    }

    console.log('🎉 Seeding successfully completed!');
  });
}

if (require.main === module) {
  seedData()
    .then(async () => {
      console.log('✅ All sample data successfully seeded into database.');
      await pool.end();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error('❌ Error during seeding:', err);
      await pool.end();
      process.exit(1);
    });
}

module.exports = seedData;
