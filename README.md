# Personal Organizer v2 — Next.js + Bun + Prisma + Gemini AI

> **"One App, All Your Lists."** — เวอร์ชัน rearchitected (v2) บน Tech Stack สมัยใหม่: **Bun, Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, Prisma 6, PostgreSQL, NextAuth v5, Vercel AI SDK (Gemini) และ Stripe**

*(เวอร์ชันเดิม Express + Vite ถูกเก็บ tag ไว้ใน Git ที่ `v1-express-vite`)*

---

## Tech Stack

- **Runtime & Package Manager:** Bun (`bun install`, `bun test`, `bun run dev`)
- **Full-Stack Framework:** Next.js 15 App Router (Server Components, Server Actions, Route Handlers)
- **Language & Styling:** TypeScript + Tailwind CSS
- **Database & ORM:** PostgreSQL + Prisma (`prisma/schema.prisma`)
- **Authentication:** NextAuth v5 (`Credentials` + JWT Edge Middleware)
- **AI Engine:** Vercel AI SDK (`ai` + `@ai-sdk/google` ด้วย `gemini-2.5-flash`) + Zod Structured Output
- **Payments (Phase 4):** Stripe SDK (`src/lib/stripe.ts`)

---

## ฟีเจอร์ที่พร้อมใช้งานในเฟสปัจจุบัน

- **Multi-user Authentication:** สมัครสมาชิก / เข้าสู่ระบบด้วย NextAuth v5 (สร้างหมวดหมู่และกระเป๋าเงินเริ่มต้นอัตโนมัติเมื่อสมัคร)
- **Dashboard (Server Component):** สรุปยอดรวมกระเป๋าเงิน รายรับ-รายจ่ายเดือนปัจจุบัน และรายการธุรกรรมล่าสุด
- **AI Slip & Receipt Scanner (`/scan`):**
  - อัปโหลดหรือถ่ายภาพสลิปโอนเงินไทย / ใบเสร็จร้านค้า (ย่อรูปฝั่ง client ก่อนส่ง)
  - Gemini วิเคราะห์ยอดเงิน, วันที่ (แปลง พ.ศ. → ค.ศ.), เลขอ้างอิง, รายการสินค้าย่อย และเลือกหมวดหมู่/กระเป๋าเงินจริงของผู้ใช้ให้อัตโนมัติ
  - ตรวจจับสลิปซ้ำด้วย `SHA-256` hash + `referenceCode`
  - กดยืนยันเพื่อบันทึกลง PostgreSQL และอัปเดตยอดกระเป๋าเงินแบบ Atomic (`prisma.$transaction`)

---

## การติดตั้งและรันใช้งาน

1. **ติดตั้ง Dependencies:**
   ```bash
   bun install
   ```

2. **ตั้งค่า `.env`:** (คัดลอกจาก `.env.example`)
   - `DATABASE_URL`: PostgreSQL connection string
   - `AUTH_SECRET`: secret สำหรับ NextAuth v5
   - `GOOGLE_GENERATIVE_AI_API_KEY`: Gemini API Key สำหรับระบบสแกนสลิป

3. **เตรียม Database & ข้อมูลทดสอบ:**
   ```bash
   bun run db:reset
   ```
   จะได้บัญชีทดสอบ:
   - **Email:** `demo@personalorganizer.local`
   - **Password:** `demo1234`

4. **รัน Dev Server:**
   ```bash
   bun run dev
   ```
   เปิดใช้งานได้ที่ `http://localhost:3000`

5. **รัน Test / Typecheck / Build:**
   ```bash
   bun test
   bun run typecheck
   bun run build
   ```
