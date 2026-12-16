import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { computeReceiptHash, extractSlipWithGemini } from '@/lib/ai';
import { evaluateAiScanQuota } from '@/lib/quota';

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_FILE_SIZE_BYTES = 6 * 1024 * 1024; // 6 MB

export async function POST(req: Request) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'กรุณาเข้าสู่ระบบก่อนใช้งาน' }, { status: 401 });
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
    const [user, categories, wallets, existingByHash] = await Promise.all([
      prisma.user.findUnique({
        where: { id: session.user.id },
        select: { isPro: true, aiScanCountMonth: true, aiScanResetAt: true },
      }),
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

    if (!user) {
      return NextResponse.json({ error: 'ไม่พบข้อมูลผู้ใช้งาน' }, { status: 404 });
    }

    const quota = evaluateAiScanQuota(user, now);
    if (!quota.allowed) {
      return NextResponse.json(
        {
          error:
            'คุณใช้โควตาสแกนสลิป AI ฟรีครบ 20 ครั้งในเดือนนี้แล้ว กรุณาอัปเกรดเป็น Pro เพื่อสแกนไม่จำกัด',
          code: 'QUOTA_EXCEEDED',
          limit: quota.limit,
          used: quota.effectiveCount,
        },
        { status: 429 }
      );
    }

    const extraction = await extractSlipWithGemini({
      imageBuffer,
      mimeType: file.type,
      categories,
      wallets,
    });

    await prisma.user.update({
      where: { id: session.user.id },
      data: quota.needsReset
        ? {
            aiScanCountMonth: 1,
            aiScanResetAt: now,
          }
        : {
            aiScanCountMonth: { increment: 1 },
            ...(user.aiScanResetAt ? {} : { aiScanResetAt: now }),
          },
    });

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
    const message =
      err instanceof Error ? err.message : 'ไม่สามารถวิเคราะห์สลิปได้ กรุณาลองใหม่อีกครั้ง';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
