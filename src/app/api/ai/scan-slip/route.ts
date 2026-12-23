import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { computeReceiptHash, extractSlipWithGemini } from '@/lib/ai';
import { refundAiScanQuota, reserveAiScanQuota } from '@/lib/quota';

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_FILE_SIZE_BYTES = 6 * 1024 * 1024; // 6 MB

export async function POST(req: Request) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'กรุณาเข้าสู่ระบบก่อนใช้งาน' }, { status: 401 });
    }

    if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY) {
      return NextResponse.json(
        {
          error:
            'ยังไม่ได้ตั้งค่า GOOGLE_GENERATIVE_AI_API_KEY ในไฟล์ .env กรุณาใส่ Gemini API Key ก่อนใช้งานสแกนสลิป AI',
        },
        { status: 500 }
      );
    }

    const formData = await req.formData();
    const file = formData.get('file');

    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'กรุณาแนบไฟล์รูปภาพสลิปหรือใบเสร็จ' }, { status: 400 });
    }

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      return NextResponse.json(
        { error: 'รองรับเฉพาะไฟล์รูปภาพ JPEG, PNG และ WebP เท่านั้น' },
        { status: 400 }
      );
    }

    if (file.size === 0 || file.size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { error: 'ขนาดไฟล์ต้องไม่เกิน 6 MB' },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const imageBuffer = Buffer.from(arrayBuffer);
    const receiptHash = computeReceiptHash(imageBuffer);

    const now = new Date();
    const reservation = await reserveAiScanQuota(session.user.id, now);
    if (!reservation.allowed) {
      if (reservation.reason === 'not_found') {
        return NextResponse.json({ error: 'ไม่พบข้อมูลผู้ใช้งาน' }, { status: 404 });
      }
      return NextResponse.json(
        {
          error:
            'คุณใช้โควตาสแกนสลิป AI ฟรีครบ 20 ครั้งในเดือนนี้แล้ว กรุณาอัปเกรดเป็น Pro เพื่อสแกนไม่จำกัด',
          code: 'QUOTA_EXCEEDED',
          limit: reservation.limit,
          used: reservation.used,
        },
        { status: 429 }
      );
    }

    const [categories, wallets, existingByHash] = await Promise.all([
      prisma.category.findMany({
        where: { userId: session.user.id },
        orderBy: { sortOrder: 'asc' },
        select: { id: true, name: true, description: true, type: true },
      }),
      prisma.wallet.findMany({
        where: { userId: session.user.id, isArchived: false },
        orderBy: { sortOrder: 'asc' },
        select: { id: true, name: true, type: true },
      }),
      prisma.transaction.findFirst({
        where: { userId: session.user.id, receiptHash },
        select: { id: true, merchant: true, amount: true, transactionDate: true },
      }),
    ]);

    let extraction;
    try {
      extraction = await extractSlipWithGemini({
        imageBuffer,
        mimeType: file.type,
        categories,
        wallets,
      });
    } catch (geminiErr) {
      if (reservation.reserved) {
        try {
          await refundAiScanQuota(session.user.id);
        } catch (refundErr) {
          console.error('[AI Scan Slip Refund Error]:', refundErr);
        }
      }
      throw geminiErr;
    }

    if (reservation.isPro) {
      const startOfUtcMonth = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)
      );
      const resetResult = await prisma.user.updateMany({
        where: {
          id: session.user.id,
          isPro: true,
          OR: [{ aiScanResetAt: null }, { aiScanResetAt: { lt: startOfUtcMonth } }],
        },
        data: {
          aiScanCountMonth: 1,
          aiScanResetAt: now,
        },
      });
      if (resetResult.count === 0) {
        await prisma.user.updateMany({
          where: { id: session.user.id, isPro: true },
          data: { aiScanCountMonth: { increment: 1 } },
        });
      }
    }

    const validCategoryIds = new Set(categories.map((c) => c.id));
    const validWalletIds = new Set(wallets.map((w) => w.id));

    const sanitizedExtraction = {
      ...extraction,
      suggestedCategoryId:
        extraction.suggestedCategoryId && validCategoryIds.has(extraction.suggestedCategoryId)
          ? extraction.suggestedCategoryId
          : null,
      suggestedWalletId:
        extraction.suggestedWalletId && validWalletIds.has(extraction.suggestedWalletId)
          ? extraction.suggestedWalletId
          : null,
    };

    let duplicateTx = existingByHash;
    if (!duplicateTx && sanitizedExtraction.referenceCode) {
      duplicateTx = await prisma.transaction.findFirst({
        where: {
          userId: session.user.id,
          referenceCode: sanitizedExtraction.referenceCode,
        },
        select: { id: true, merchant: true, amount: true, transactionDate: true },
      });
    }

    return NextResponse.json({
      extraction: sanitizedExtraction,
      receiptHash,
      duplicateWarning: duplicateTx
        ? {
            id: duplicateTx.id,
            merchant: duplicateTx.merchant,
            amount: Number(duplicateTx.amount),
            transactionDate: duplicateTx.transactionDate.toISOString().slice(0, 10),
          }
        : null,
    });
  } catch (err) {
    console.error('[AI Scan Slip Error]:', err);
    return NextResponse.json(
      { error: 'ไม่สามารถวิเคราะห์สลิปได้ กรุณาลองใหม่อีกครั้ง' },
      { status: 500 }
    );
  }
}
