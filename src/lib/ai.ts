import crypto from 'node:crypto';
import { generateObject } from 'ai';
import { google } from '@ai-sdk/google';
import { z } from 'zod';

export const slipItemSchema = z.object({
  name: z.string().min(1),
  quantity: z.number().positive().default(1),
  unitPrice: z.number().nonnegative(),
  totalPrice: z.number().nonnegative(),
});

export const slipExtractionSchema = z.object({
  documentType: z.enum(['bank_slip', 'receipt', 'unknown']),
  transactionType: z.enum(['expense', 'income']),
  merchantOrRecipient: z.string(),
  transactionDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Must be YYYY-MM-DD format'),
  totalAmount: z.number().nonnegative(),
  referenceCode: z.string().nullable(),
  suggestedCategoryId: z.string().nullable(),
  suggestedWalletId: z.string().nullable(),
  items: z.array(slipItemSchema),
  confidence: z.enum(['high', 'medium', 'low']),
  reason: z.string(),
});

export type SlipItem = z.infer<typeof slipItemSchema>;
export type SlipExtraction = z.infer<typeof slipExtractionSchema>;

export interface UserCategoryContext {
  id: string;
  name: string;
  description: string | null;
  type: string;
}

export interface UserWalletContext {
  id: string;
  name: string;
  type: string;
}

export function computeReceiptHash(buffer: Buffer): string {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

export async function extractSlipWithGemini(params: {
  imageBuffer: Buffer;
  mimeType: string;
  categories: UserCategoryContext[];
  wallets: UserWalletContext[];
}): Promise<SlipExtraction> {
  if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY) {
    throw new Error(
      'ยังไม่ได้ตั้งค่า GOOGLE_GENERATIVE_AI_API_KEY ในไฟล์ .env กรุณาใส่ Gemini API Key ก่อนใช้งาน'
    );
  }

  const todayIso = new Date().toISOString().slice(0, 10);

  const systemPrompt = `คุณคือผู้เชี่ยวชาญด้านการอ่านสลิปโอนเงินธนาคารไทยและใบเสร็จร้านค้าในประเทศไทย
หน้าที่ของคุณคือวิเคราะห์รูปภาพที่ผู้ใช้แนบมา แล้วส่งผลลัพธ์เป็น structured object ที่ถูกต้องแม่นยำ

กฎสำคัญ:
1. ประเภทเอกสาร (documentType):
   - "bank_slip" สำหรับสลิปโอนเงิน/ชำระเงินผ่านแอปธนาคารไทย (K PLUS, SCB EASY, Krungthai NEXT, BualuangM, PromptPay, TrueMoney)
   - "receipt" สำหรับใบเสร็จรับเงิน/บิลร้านค้า (7-Eleven, Lotus's, Big C, ร้านอาหาร, คาเฟ่)
   - "unknown" หากไม่ใช่สลิปหรือใบเสร็จ
2. ประเภทธุรกรรม (transactionType):
   - ปกติสลิปจ่ายเงิน/ใบเสร็จคือ "expense"
   - เลือก "income" เฉพาะกรณีที่ชัดเจนว่าเป็นสลิปรับเงิน/โอนเข้าบัญชีตัวเอง
3. วันที่ (transactionDate):
   - ต้องตอบในรูปแบบ YYYY-MM-DD (ปี ค.ศ.) เสมอ
   - สลิปไทยมักใช้ปี พ.ศ. เช่น "16 ธ.ค. 69" หรือ "16/12/2569" ให้แปลงเป็น ค.ศ. เสมอ (2569 - 543 = 2026 -> "2026-12-16", เลข 2 หลัก "69" ใน พ.ศ. -> 2569 -> 2026)
   - หากอ่านวันที่ไม่ออกเลย ให้ใช้วันที่วันนี้: ${todayIso}
4. ยอดรวม (totalAmount):
   - ใช้ยอดสุทธิที่จ่ายจริง (ตัวเลขบวก, ไม่มีเครื่องหมายสกุลเงิน)
5. เลขอ้างอิง (referenceCode):
   - ดึงเลขที่รายการ / Reference No. / Transaction ID บนสลิป ถ้าไม่มีให้เป็น null
6. รายการย่อย (items):
   - หากเป็นใบเสร็จที่มีรายการสินค้า แยกรายการแต่ละบรรทัดออกมาพร้อมจำนวน ราคาต่อหน่วย และราคารวม
   - หากเป็นสลิปโอนเงินที่มีแค่ยอดรวม ให้ส่ง [] (empty array)
7. การเลือกหมวดหมู่และกระเป๋าเงิน (สำคัญมาก):
   - ต้องเลือก "suggestedCategoryId" จากรายการ categories ด้านล่างนี้เท่านั้น (ห้ามแต่ง ID เอง ถ้าไม่แน่ใจให้เป็น null)
   - ต้องเลือก "suggestedWalletId" จากรายการ wallets ด้านล่างนี้เท่านั้น (เช่น สลิป K PLUS ให้จับคู่กับกระเป๋าธนาคาร/K PLUS ถ้าไม่แน่ใจให้เป็น null)
8. ความมั่นใจและเหตุผล:
   - ระบุ "confidence" ("high" | "medium" | "low") และ "reason" เป็นภาษาไทยสั้นๆ อธิบายว่าทำไมถึงเลือกหมวดหมู่นี้

รายการ Categories ของผู้ใช้:
${JSON.stringify(params.categories)}

รายการ Wallets ของผู้ใช้:
${JSON.stringify(params.wallets)}`;

  const { object } = await generateObject({
    model: google('gemini-2.5-flash'),
    schema: slipExtractionSchema,
    system: systemPrompt,
    messages: [
      {
        role: 'user',
        content: [
          {
            type: 'text',
            text: 'กรุณาอ่านและแยกข้อมูลจากสลิปหรือใบเสร็จในรูปภาพนี้',
          },
          {
            type: 'image',
            image: params.imageBuffer,
            mimeType: params.mimeType,
          },
        ],
      },
    ],
  });

  return object;
}
