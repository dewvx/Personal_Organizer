import { describe, expect, it } from 'bun:test';
import { computeReceiptHash, slipExtractionSchema } from '../ai';

describe('AI Slip Scanner Schema & Hashing', () => {
  it('accepts a valid Thai bank slip payload', () => {
    const result = slipExtractionSchema.safeParse({
      documentType: 'bank_slip',
      transactionType: 'expense',
      merchantOrRecipient: 'ร้านข้าวมันไก่ป้าแดง',
      transactionDate: '2026-12-16',
      totalAmount: 65,
      referenceCode: '2026121600123456',
      suggestedCategoryId: 'cat_food_1',
      suggestedWalletId: 'wallet_kplus_1',
      items: [],
      confidence: 'high',
      reason: 'สลิปโอนจ่ายค่าอาหารกลางวัน ตรงกับหมวดอาหารและเครื่องดื่ม',
    });

    expect(result.success).toBe(true);
  });

  it('accepts a valid receipt payload with itemized lines', () => {
    const result = slipExtractionSchema.safeParse({
      documentType: 'receipt',
      transactionType: 'expense',
      merchantOrRecipient: '7-Eleven',
      transactionDate: '2026-12-16',
      totalAmount: 112.5,
      referenceCode: null,
      suggestedCategoryId: 'cat_food_1',
      suggestedWalletId: null,
      items: [
        { name: 'น้ำดื่ม 1.5L', quantity: 2, unitPrice: 14, totalPrice: 28 },
        { name: 'ข้าวกล่องกะเพราไก่', quantity: 1, unitPrice: 45, totalPrice: 45 },
      ],
      confidence: 'medium',
      reason: 'ใบเสร็จร้านสะดวกซื้อ',
    });

    expect(result.success).toBe(true);
  });

  it('rejects negative totalAmount and invalid documentType', () => {
    const negativeAmount = slipExtractionSchema.safeParse({
      documentType: 'bank_slip',
      transactionType: 'expense',
      merchantOrRecipient: 'Test',
      transactionDate: '2026-12-16',
      totalAmount: -50,
      referenceCode: null,
      suggestedCategoryId: null,
      suggestedWalletId: null,
      items: [],
      confidence: 'high',
      reason: 'test',
    });
    expect(negativeAmount.success).toBe(false);

    const invalidType = slipExtractionSchema.safeParse({
      documentType: 'invoice_pdf',
      transactionType: 'expense',
      merchantOrRecipient: 'Test',
      transactionDate: '2026-12-16',
      totalAmount: 100,
      referenceCode: null,
      suggestedCategoryId: null,
      suggestedWalletId: null,
      items: [],
      confidence: 'high',
      reason: 'test',
    });
    expect(invalidType.success).toBe(false);
  });

  it('produces a deterministic 64-char sha256 hex digest for receipt buffers', () => {
    const bufA = Buffer.from('sample-receipt-image-bytes');
    const bufB = Buffer.from('sample-receipt-image-bytes');
    const bufC = Buffer.from('different-receipt-image-bytes');

    const hashA = computeReceiptHash(bufA);
    const hashB = computeReceiptHash(bufB);
    const hashC = computeReceiptHash(bufC);

    expect(hashA).toHaveLength(64);
    expect(hashA).toMatch(/^[a-f0-9]{64}$/);
    expect(hashA).toBe(hashB);
    expect(hashA).not.toBe(hashC);
  });
});
