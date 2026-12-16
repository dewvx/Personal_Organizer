import { CategoryType } from '@prisma/client';

export const DEFAULT_CATEGORIES: Array<{
  name: string;
  description: string;
  icon: string;
  color: string;
  type: CategoryType;
  sortOrder: number;
}> = [
  {
    name: 'อาหารและเครื่องดื่ม',
    description: 'ค่าอาหาร กาแฟ เครื่องดื่ม ร้านสะดวกซื้อ',
    icon: 'utensils',
    color: '#F97316',
    type: CategoryType.expense,
    sortOrder: 1,
  },
  {
    name: 'เดินทาง',
    description: 'ค่าน้ำมัน รถไฟฟ้า วิน Grab ค่าทางด่วน',
    icon: 'car',
    color: '#3B82F6',
    type: CategoryType.expense,
    sortOrder: 2,
  },
  {
    name: 'ของใช้หอพัก',
    description: 'ของใช้ส่วนตัว ผงซักฟอก ทิชชู่ ของเข้าห้อง',
    icon: 'home',
    color: '#10B981',
    type: CategoryType.expense,
    sortOrder: 3,
  },
  {
    name: 'ช้อปปิ้ง',
    description: 'เสื้อผ้า อุปกรณ์ไอที สินค้าออนไลน์',
    icon: 'shopping-bag',
    color: '#EC4899',
    type: CategoryType.expense,
    sortOrder: 4,
  },
  {
    name: 'ค่าน้ำค่าไฟ',
    description: 'ค่าเช่า ค่าไฟ ค่าน้ำ ค่าอินเทอร์เน็ต',
    icon: 'zap',
    color: '#EAB308',
    type: CategoryType.expense,
    sortOrder: 5,
  },
  {
    name: 'สุขภาพ',
    description: 'ยา หาหมอ ฟิตเนส อาหารเสริม',
    icon: 'heart-pulse',
    color: '#EF4444',
    type: CategoryType.expense,
    sortOrder: 6,
  },
  {
    name: 'ความบันเทิง',
    description: 'ดูหนัง เกม สตรีมมิ่ง คอนเสิร์ต',
    icon: 'sparkles',
    color: '#8B5CF6',
    type: CategoryType.expense,
    sortOrder: 7,
  },
  {
    name: 'รายรับ / เงินเดือน',
    description: 'เงินเดือน ค่าขนม โอนเข้า รายได้พิเศษ',
    icon: 'banknote',
    color: '#22C55E',
    type: CategoryType.income,
    sortOrder: 8,
  },
  {
    name: 'งานและเรียน',
    description: 'งานประจำ ฝึกงาน โปรเจกต์ เอกสารเรียน',
    icon: 'briefcase',
    color: '#6366F1',
    type: CategoryType.general,
    sortOrder: 9,
  },
];

export const DEFAULT_WALLETS: Array<{
  name: string;
  type: string;
  balance: number;
  icon: string;
  color: string;
  sortOrder: number;
}> = [
  {
    name: 'เงินสด',
    type: 'cash',
    balance: 2000,
    icon: 'banknote',
    color: '#10B981',
    sortOrder: 1,
  },
  {
    name: 'K PLUS / ธนาคาร',
    type: 'bank',
    balance: 15000,
    icon: 'landmark',
    color: '#22C55E',
    sortOrder: 2,
  },
  {
    name: 'TrueMoney Wallet',
    type: 'ewallet',
    balance: 500,
    icon: 'smartphone',
    color: '#F97316',
    sortOrder: 3,
  },
];
