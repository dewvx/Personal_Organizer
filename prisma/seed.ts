import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { DEFAULT_CATEGORIES, DEFAULT_WALLETS } from '../src/lib/defaults';

const prisma = new PrismaClient();

function dayInCurrentMonthUtc(daysBack: number, now: Date): Date {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const day = Math.max(1, now.getUTCDate() - daysBack);
  return new Date(Date.UTC(year, month, day, 12, 0, 0, 0));
}

function daysFromNowUtc(daysAhead: number, now: Date): Date {
  return new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() + daysAhead,
      12,
      0,
      0,
      0
    )
  );
}

async function main() {
  const now = new Date();
  const currentYearMonth = `${now.getUTCFullYear()}-${String(
    now.getUTCMonth() + 1
  ).padStart(2, '0')}`;

  const demoEmail = 'demo@personalorganizer.local';
  const passwordHash = await bcrypt.hash('demo1234', 10);

  const user = await prisma.user.upsert({
    where: { email: demoEmail },
    update: {
      name: 'Demo User',
      dormModeEnabled: true,
      aiScanCountMonth: 4,
      aiScanResetAt: now,
    },
    create: {
      email: demoEmail,
      name: 'Demo User',
      passwordHash,
      dormModeEnabled: true,
      aiScanCountMonth: 4,
      aiScanResetAt: now,
    },
  });

  // 1. Categories
  const categoryMap = new Map<string, string>();
  for (const cat of DEFAULT_CATEGORIES) {
    const saved = await prisma.category.upsert({
      where: {
        userId_name: {
          userId: user.id,
          name: cat.name,
        },
      },
      update: {},
      create: {
        userId: user.id,
        ...cat,
      },
    });
    categoryMap.set(cat.name, saved.id);
  }

  // 2. Wallets (with realistic demo balances)
  const demoBalances: Record<string, number> = {
    เงินสด: 2150,
    'K PLUS / ธนาคาร': 11840,
    'TrueMoney Wallet': 690,
  };

  const walletMap = new Map<string, string>();
  for (const wallet of DEFAULT_WALLETS) {
    const balance = demoBalances[wallet.name] ?? wallet.balance;
    const saved = await prisma.wallet.upsert({
      where: {
        userId_name: {
          userId: user.id,
          name: wallet.name,
        },
      },
      update: {
        balance,
        isArchived: false,
      },
      create: {
        userId: user.id,
        ...wallet,
        balance,
      },
    });
    walletMap.set(wallet.name, saved.id);
  }

  const cashId = walletMap.get('เงินสด')!;
  const kplusId = walletMap.get('K PLUS / ธนาคาร')!;
  const trueMoneyId = walletMap.get('TrueMoney Wallet')!;

  const foodCatId = categoryMap.get('อาหารและเครื่องดื่ม') ?? null;
  const travelCatId = categoryMap.get('เดินทาง') ?? null;
  const dormCatId = categoryMap.get('ของใช้หอพัก') ?? null;
  const utilityCatId = categoryMap.get('ค่าน้ำค่าไฟ') ?? null;
  const entertainmentCatId = categoryMap.get('ความบันเทิง') ?? null;
  const incomeCatId = categoryMap.get('รายรับ / เงินเดือน') ?? null;
  const workCatId = categoryMap.get('งานและเรียน') ?? null;

  // 3. Monthly Budgets (safe, warning, over states)
  const overallBudget = await prisma.monthlyBudget.findFirst({
    where: {
      userId: user.id,
      categoryId: null,
      yearMonth: currentYearMonth,
    },
    select: { id: true },
  });
  if (overallBudget) {
    await prisma.monthlyBudget.update({
      where: { id: overallBudget.id },
      data: { budgetAmount: 12000 },
    });
  } else {
    await prisma.monthlyBudget.create({
      data: {
        userId: user.id,
        categoryId: null,
        yearMonth: currentYearMonth,
        budgetAmount: 12000,
      },
    });
  }

  const categoryBudgets: Array<{ categoryId: string | null; amount: number }> = [
    { categoryId: foodCatId, amount: 4500 },
    { categoryId: travelCatId, amount: 1500 },
    { categoryId: entertainmentCatId, amount: 500 },
    { categoryId: utilityCatId, amount: 4500 },
  ];

  for (const item of categoryBudgets) {
    if (!item.categoryId) continue;
    const existing = await prisma.monthlyBudget.findFirst({
      where: {
        userId: user.id,
        categoryId: item.categoryId,
        yearMonth: currentYearMonth,
      },
      select: { id: true },
    });
    if (existing) {
      await prisma.monthlyBudget.update({
        where: { id: existing.id },
        data: { budgetAmount: item.amount },
      });
    } else {
      await prisma.monthlyBudget.create({
        data: {
          userId: user.id,
          categoryId: item.categoryId,
          yearMonth: currentYearMonth,
          budgetAmount: item.amount,
        },
      });
    }
  }

  // 4. Dorm Friends
  const friendsSpec = [
    {
      id: 'demo-friend-bas',
      name: 'บาส',
      nickname: 'บาส ห้อง 402',
      phone: '0891112233',
      promptpayNumber: '089-111-2233',
      note: 'รูมเมทช่วยหารค่าน้ำค่าไฟ',
    },
    {
      id: 'demo-friend-mind',
      name: 'มายด์',
      nickname: 'มายด์',
      phone: '0862223344',
      promptpayNumber: '086-222-3344',
      note: 'กลุ่มกินข้าวหลังเลิกงาน',
    },
    {
      id: 'demo-friend-james',
      name: 'เจมส์',
      nickname: 'เจมส์ ห้อง 405',
      phone: '0923334455',
      promptpayNumber: '092-333-4455',
      note: 'หารของเข้าครัวกองกลาง',
    },
    {
      id: 'demo-friend-nut',
      name: 'นัท',
      nickname: 'นัท',
      phone: '0814445566',
      promptpayNumber: '081-444-5566',
      note: 'เพื่อนหอพักชั้น 4',
    },
  ];

  for (const friend of friendsSpec) {
    await prisma.dormFriend.upsert({
      where: { id: friend.id },
      update: {
        name: friend.name,
        nickname: friend.nickname,
        phone: friend.phone,
        promptpayNumber: friend.promptpayNumber,
        note: friend.note,
        isArchived: false,
      },
      create: {
        ...friend,
        userId: user.id,
      },
    });
  }

  // 5. Transactions (12 realistic Thai records in current UTC month)
  const transactionsSpec = [
    // Income (2)
    {
      id: 'demo-tx-income-1',
      walletId: kplusId,
      toWalletId: null,
      categoryId: incomeCatId,
      type: 'income' as const,
      amount: 15000,
      merchant: 'เงินเดือน / ค่าขนมจากทางบ้าน',
      note: 'โอนประจำเดือน',
      referenceCode: null,
      source: 'manual' as const,
      items: undefined,
      transactionDate: dayInCurrentMonthUtc(18, now),
    },
    {
      id: 'demo-tx-income-2',
      walletId: kplusId,
      toWalletId: null,
      categoryId: incomeCatId,
      type: 'income' as const,
      amount: 3500,
      merchant: 'งานพาร์ทไทม์',
      note: 'ค่าสอนพิเศษและงานฟรีแลนซ์',
      referenceCode: null,
      source: 'manual' as const,
      items: undefined,
      transactionDate: dayInCurrentMonthUtc(9, now),
    },
    // Today's expenses (spentToday = 190)
    {
      id: 'demo-tx-today-1',
      walletId: cashId,
      toWalletId: null,
      categoryId: foodCatId,
      type: 'expense' as const,
      amount: 85,
      merchant: 'ข้าวผัดกะเพราหมูกรอบ + น้ำ',
      note: 'มื้อกลางวันหน้าออฟฟิศ',
      referenceCode: null,
      source: 'manual' as const,
      items: undefined,
      transactionDate: dayInCurrentMonthUtc(0, now),
    },
    {
      id: 'demo-tx-today-2',
      walletId: trueMoneyId,
      toWalletId: null,
      categoryId: foodCatId,
      type: 'expense' as const,
      amount: 55,
      merchant: 'Cafe Amazon อเมริกาโน่เย็น',
      note: 'กาแฟบ่าย',
      referenceCode: null,
      source: 'manual' as const,
      items: undefined,
      transactionDate: dayInCurrentMonthUtc(0, now),
    },
    {
      id: 'demo-tx-today-3',
      walletId: cashId,
      toWalletId: null,
      categoryId: travelCatId,
      type: 'expense' as const,
      amount: 50,
      merchant: 'วินมอเตอร์ไซค์เข้าหอ',
      note: 'ขากลับหอพัก',
      referenceCode: null,
      source: 'manual' as const,
      items: undefined,
      transactionDate: dayInCurrentMonthUtc(0, now),
    },
    // Earlier this month expenses (5)
    {
      id: 'demo-tx-exp-ai-1',
      walletId: trueMoneyId,
      toWalletId: null,
      categoryId: foodCatId,
      type: 'expense' as const,
      amount: 145,
      merchant: '7-Eleven สาขาหน้าหอ',
      note: 'สแกนใบเสร็จอัตโนมัติ',
      referenceCode: '202612217ELEVEN001',
      source: 'ai_slip' as const,
      items: [
        { name: 'อกไก่นุ่มพริกไทยดำ', quantity: 1, unitPrice: 40, totalPrice: 40 },
        { name: 'นมโปรตีนรสช็อกโกแลต', quantity: 1, unitPrice: 49, totalPrice: 49 },
        { name: 'ขนมปังโฮลวีต + น้ำดื่ม', quantity: 1, unitPrice: 56, totalPrice: 56 },
      ],
      transactionDate: dayInCurrentMonthUtc(2, now),
    },
    {
      id: 'demo-tx-exp-rent',
      walletId: kplusId,
      toWalletId: null,
      categoryId: utilityCatId,
      type: 'expense' as const,
      amount: 4200,
      merchant: 'ค่าเช่าหอพัก + ค่าน้ำไฟ',
      note: 'รอบบิลเดือนนี้',
      referenceCode: null,
      source: 'manual' as const,
      items: undefined,
      transactionDate: dayInCurrentMonthUtc(15, now),
    },
    {
      id: 'demo-tx-exp-travel',
      walletId: kplusId,
      toWalletId: null,
      categoryId: travelCatId,
      type: 'expense' as const,
      amount: 1180,
      merchant: 'BTS + Grab ไปฝึกงาน',
      note: 'สรุปค่าเดินทางช่วงต้นเดือน',
      referenceCode: null,
      source: 'manual' as const,
      items: undefined,
      transactionDate: dayInCurrentMonthUtc(6, now),
    },
    {
      id: 'demo-tx-exp-dorm',
      walletId: cashId,
      toWalletId: null,
      categoryId: dormCatId,
      type: 'expense' as const,
      amount: 490,
      merchant: "Lotus's ของใช้เข้าห้อง",
      note: 'ผงซักฟอก ทิชชู่ น้ำยาล้างจาน',
      referenceCode: null,
      source: 'manual' as const,
      items: undefined,
      transactionDate: dayInCurrentMonthUtc(4, now),
    },
    {
      id: 'demo-tx-exp-fun',
      walletId: kplusId,
      toWalletId: null,
      categoryId: entertainmentCatId,
      type: 'expense' as const,
      amount: 620,
      merchant: 'ดูหนัง Major + Spotify',
      note: 'ตั๋วหนังป๊อปคอร์นและค่าสมาชิก',
      referenceCode: null,
      source: 'manual' as const,
      items: undefined,
      transactionDate: dayInCurrentMonthUtc(3, now),
    },
    // Transfers (2)
    {
      id: 'demo-tx-transfer-1',
      walletId: kplusId,
      toWalletId: cashId,
      categoryId: null,
      type: 'transfer' as const,
      amount: 2000,
      merchant: 'ถอนเงินสดใช้จ่ายประจำวัน',
      note: 'กดจากตู้ ATM หน้าหอ',
      referenceCode: null,
      source: 'manual' as const,
      items: undefined,
      transactionDate: dayInCurrentMonthUtc(10, now),
    },
    {
      id: 'demo-tx-transfer-2',
      walletId: kplusId,
      toWalletId: trueMoneyId,
      categoryId: null,
      type: 'transfer' as const,
      amount: 500,
      merchant: 'เติมเงิน TrueMoney',
      note: 'ไว้ซื้อของร้านสะดวกซื้อและกาแฟ',
      referenceCode: null,
      source: 'manual' as const,
      items: undefined,
      transactionDate: dayInCurrentMonthUtc(5, now),
    },
    // Dorm settle transaction (matches settleDormShare format for clean unsettle)
    {
      id: 'demo-tx-dorm-settle-bas',
      walletId: kplusId,
      toWalletId: null,
      categoryId: null,
      type: 'income' as const,
      amount: 250,
      merchant: 'บาส',
      note: 'เคลียร์บิลหอ: ค่าหมูกระทะหลังเลิกเรียน',
      referenceCode: null,
      source: 'dorm_settle' as const,
      items: undefined,
      transactionDate: dayInCurrentMonthUtc(1, now),
    },
  ];

  for (const tx of transactionsSpec) {
    await prisma.transaction.upsert({
      where: { id: tx.id },
      update: {
        walletId: tx.walletId,
        toWalletId: tx.toWalletId,
        categoryId: tx.categoryId,
        type: tx.type,
        amount: tx.amount,
        merchant: tx.merchant,
        note: tx.note,
        referenceCode: tx.referenceCode,
        source: tx.source,
        items: tx.items,
        transactionDate: tx.transactionDate,
      },
      create: {
        id: tx.id,
        userId: user.id,
        walletId: tx.walletId,
        toWalletId: tx.toWalletId,
        categoryId: tx.categoryId,
        type: tx.type,
        amount: tx.amount,
        merchant: tx.merchant,
        note: tx.note,
        referenceCode: tx.referenceCode,
        source: tx.source,
        items: tx.items,
        transactionDate: tx.transactionDate,
      },
    });
  }

  // 6. Entries & Sub-items (4 records)
  const entriesSpec = [
    {
      id: 'demo-entry-1',
      categoryId: dormCatId,
      title: 'ซื้อของใช้เข้าหอพักสิ้นเดือน',
      description: 'เช็กของหมดก่อนไป Lotus’s / Big C',
      entryDate: dayInCurrentMonthUtc(1, now),
      dueDate: daysFromNowUtc(3, now),
      status: 'pending' as const,
      priority: 'high' as const,
      amount: 540,
      tags: ['หอพัก', 'ซื้อของ'],
      items: [
        { id: 'demo-entry-1-item-1', title: 'น้ำดื่มแพ็กใหญ่ 2 แพ็ก', amount: 120, quantity: 2, isCompleted: true, sortOrder: 0 },
        { id: 'demo-entry-1-item-2', title: 'กระดาษทิชชู่แพ็ก 6 ม้วน', amount: 95, quantity: 1, isCompleted: true, sortOrder: 1 },
        { id: 'demo-entry-1-item-3', title: 'ผงซักฟอก + น้ำยาปรับผ้านุ่ม', amount: 185, quantity: 1, isCompleted: false, sortOrder: 2 },
        { id: 'demo-entry-1-item-4', title: 'ถุงขยะ + น้ำยาล้างห้องน้ำ', amount: 140, quantity: 1, isCompleted: false, sortOrder: 3 },
      ],
    },
    {
      id: 'demo-entry-2',
      categoryId: workCatId,
      title: 'เตรียมส่งโปรเจกต์ Personal Organizer v2',
      description: 'ทดสอบระบบจริงกับฐานข้อมูล Gemini และ Stripe ก่อนนำเสนอ',
      entryDate: dayInCurrentMonthUtc(2, now),
      dueDate: daysFromNowUtc(2, now),
      status: 'in_progress' as const,
      priority: 'urgent' as const,
      amount: 0,
      tags: ['โปรเจกต์', 'ฝึกงาน'],
      items: [
        { id: 'demo-entry-2-item-1', title: 'ทดสอบสแกนสลิป Gemini AI', amount: 0, quantity: 1, isCompleted: true, sortOrder: 0 },
        { id: 'demo-entry-2-item-2', title: 'ทดสอบหารบิลหอพัก + สรุปส่ง LINE', amount: 0, quantity: 1, isCompleted: false, sortOrder: 1 },
        { id: 'demo-entry-2-item-3', title: 'ตั้งค่า Stripe Test Keys และทดสอบ Webhook', amount: 0, quantity: 1, isCompleted: false, sortOrder: 2 },
      ],
    },
    {
      id: 'demo-entry-3',
      categoryId: foodCatId,
      title: '7-Eleven สาขาหน้าหอ',
      description: 'บันทึกจากสแกนบิล AI',
      entryDate: dayInCurrentMonthUtc(2, now),
      dueDate: null,
      status: 'completed' as const,
      priority: 'low' as const,
      amount: 145,
      tags: ['ai-slip'],
      items: [
        { id: 'demo-entry-3-item-1', title: 'อกไก่นุ่มพริกไทยดำ', amount: 40, quantity: 1, isCompleted: true, sortOrder: 0 },
        { id: 'demo-entry-3-item-2', title: 'นมโปรตีนรสช็อกโกแลต', amount: 49, quantity: 1, isCompleted: true, sortOrder: 1 },
        { id: 'demo-entry-3-item-3', title: 'ขนมปังโฮลวีต + น้ำดื่ม', amount: 56, quantity: 1, isCompleted: true, sortOrder: 2 },
      ],
    },
    {
      id: 'demo-entry-4',
      categoryId: utilityCatId,
      title: 'จ่ายค่าอินเทอร์เน็ตหอพัก',
      description: 'ชำระเรียบร้อยผ่านแอปธนาคาร',
      entryDate: dayInCurrentMonthUtc(8, now),
      dueDate: null,
      status: 'completed' as const,
      priority: 'medium' as const,
      amount: 350,
      tags: ['บิลรายเดือน'],
      items: [],
    },
  ];

  for (const entry of entriesSpec) {
    const { items, ...entryData } = entry;
    await prisma.entry.upsert({
      where: { id: entry.id },
      update: {
        categoryId: entryData.categoryId,
        title: entryData.title,
        description: entryData.description,
        entryDate: entryData.entryDate,
        dueDate: entryData.dueDate,
        status: entryData.status,
        priority: entryData.priority,
        amount: entryData.amount,
        tags: entryData.tags,
        isArchived: false,
      },
      create: {
        ...entryData,
        userId: user.id,
      },
    });

    for (const item of items) {
      await prisma.entryItem.upsert({
        where: { id: item.id },
        update: {
          title: item.title,
          amount: item.amount,
          quantity: item.quantity,
          isCompleted: item.isCompleted,
          sortOrder: item.sortOrder,
        },
        create: {
          ...item,
          entryId: entry.id,
        },
      });
    }
  }

  // 7. Dorm Bills & Shares (4 bills -> net owedToMe & iOwe)
  const billsSpec = [
    {
      id: 'demo-bill-1',
      title: 'ค่าหมูกระทะหลังเลิกเรียน',
      totalAmount: 1000,
      paidByMe: true,
      payerFriendId: null,
      walletId: kplusId,
      billDate: dayInCurrentMonthUtc(5, now),
      splitType: 'equal',
      note: 'หาร 4 คน (รวมเรา) คนละ ฿250',
      shares: [
        {
          id: 'demo-bill-1-share-bas',
          friendId: 'demo-friend-bas',
          amount: 250,
          isSettled: true,
          settledAt: dayInCurrentMonthUtc(1, now),
          settledWalletId: kplusId,
        },
        {
          id: 'demo-bill-1-share-mind',
          friendId: 'demo-friend-mind',
          amount: 250,
          isSettled: false,
          settledAt: null,
          settledWalletId: null,
        },
        {
          id: 'demo-bill-1-share-james',
          friendId: 'demo-friend-james',
          amount: 250,
          isSettled: false,
          settledAt: null,
          settledWalletId: null,
        },
      ],
    },
    {
      id: 'demo-bill-2',
      title: 'ค่าไฟส่วนกลาง + น้ำดื่มเข้าห้อง',
      totalAmount: 600,
      paidByMe: true,
      payerFriendId: null,
      walletId: cashId,
      billDate: dayInCurrentMonthUtc(3, now),
      splitType: 'equal',
      note: 'หาร 3 คน (บาส นัท เรา) คนละ ฿200',
      shares: [
        {
          id: 'demo-bill-2-share-bas',
          friendId: 'demo-friend-bas',
          amount: 200,
          isSettled: false,
          settledAt: null,
          settledWalletId: null,
        },
        {
          id: 'demo-bill-2-share-nut',
          friendId: 'demo-friend-nut',
          amount: 200,
          isSettled: false,
          settledAt: null,
          settledWalletId: null,
        },
      ],
    },
    {
      id: 'demo-bill-3',
      title: 'ค่าสั่งชานมไข่มุก GrabFood',
      totalAmount: 360,
      paidByMe: false,
      payerFriendId: 'demo-friend-mind',
      walletId: null,
      billDate: dayInCurrentMonthUtc(2, now),
      splitType: 'equal',
      note: 'มายด์ออกให้ก่อน หาร 3 คน',
      shares: [
        {
          id: 'demo-bill-3-share-mind',
          friendId: 'demo-friend-mind',
          amount: 120,
          isSettled: false,
          settledAt: null,
          settledWalletId: null,
        },
      ],
    },
    {
      id: 'demo-bill-4',
      title: 'ซื้อของเข้าครัวกองกลาง Makro',
      totalAmount: 900,
      paidByMe: false,
      payerFriendId: 'demo-friend-james',
      walletId: null,
      billDate: dayInCurrentMonthUtc(1, now),
      splitType: 'custom',
      note: 'เจมส์จ่ายก่อน ส่วนของเรา ฿450',
      shares: [
        {
          id: 'demo-bill-4-share-james',
          friendId: 'demo-friend-james',
          amount: 450,
          isSettled: false,
          settledAt: null,
          settledWalletId: null,
        },
      ],
    },
  ];

  for (const bill of billsSpec) {
    const { shares, ...billData } = bill;
    await prisma.dormBill.upsert({
      where: { id: bill.id },
      update: {
        title: billData.title,
        totalAmount: billData.totalAmount,
        paidByMe: billData.paidByMe,
        payerFriendId: billData.payerFriendId,
        walletId: billData.walletId,
        billDate: billData.billDate,
        splitType: billData.splitType,
        note: billData.note,
      },
      create: {
        ...billData,
        userId: user.id,
      },
    });

    for (const share of shares) {
      await prisma.dormBillShare.upsert({
        where: { id: share.id },
        update: {
          friendId: share.friendId,
          amount: share.amount,
          isSettled: share.isSettled,
          settledAt: share.settledAt,
          settledWalletId: share.settledWalletId,
        },
        create: {
          ...share,
          billId: bill.id,
        },
      });
    }
  }

  console.log(
    `Seeded user ${demoEmail} with ${DEFAULT_CATEGORIES.length} categories, ${DEFAULT_WALLETS.length} wallets, ${transactionsSpec.length} transactions, ${categoryBudgets.length + 1} monthly budgets, ${entriesSpec.length} entries, ${friendsSpec.length} dorm friends, and ${billsSpec.length} dorm bills.`
  );
}

main()
  .catch((err) => {
    console.error('Seed error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
