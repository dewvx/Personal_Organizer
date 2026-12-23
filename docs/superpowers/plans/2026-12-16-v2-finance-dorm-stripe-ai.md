# Personal Organizer v2 (Finance, Entries, Dorm Mode, Stripe & AI Assistant) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Complete the core Personal Organizer v2 product features and full internship tech stack (`Finance & Categories`, `Entries & Sub-items`, `Dorm Mode`, `Stripe Test Mode Billing + AI Quota`, and `Vercel AI SDK Streaming Tool-Calling Assistant`) on top of the existing Bun + Next.js 15 + Prisma + NextAuth + Gemini AI Slip Scanner foundation.

**Architecture:** Single full-stack Next.js 15 App Router application running on Bun with PostgreSQL via Prisma 6. Server Components fetch user-scoped data directly through Prisma, Server Actions (`src/actions/*`) perform validated atomic mutations using `prisma.$transaction`, and Route Handlers (`src/app/api/*`) power Stripe webhooks and Vercel AI SDK streaming endpoints.

**Tech Stack:** Bun 1.4, Next.js 15 (App Router), React 19, TypeScript (strict), Tailwind CSS 3.4, Prisma 6, PostgreSQL, NextAuth v5 (JWT Edge Middleware), Vercel AI SDK v4 (`ai` + `@ai-sdk/google` `gemini-2.5-flash`), Zod 3, Stripe 18, `bun:test`.

**Spec:** Built from the existing v2 Prisma schema (`prisma/schema.prisma`), `docs/แผนพัฒนาโหมดหอพัก — Personal Organizer.md`, and the company stack goals (`Bun`, `Next.js`, `React`, `TypeScript`, `Tailwind CSS`, `Prisma`, `PostgreSQL`, `NextAuth`, `Vercel AI SDK`, `Stripe`).

## Global Constraints

- **Windows + Bun dev script:** Keep `"dev": "next dev"` in `package.json` (never `bunx --bun next dev`, which breaks Windows drive paths).
- **Edge Middleware isolation:** Never import `@/lib/prisma` or `bcryptjs` in `src/middleware.ts` or `src/lib/auth.config.ts`.
- **Multi-user scoping:** Every Prisma read/update/delete MUST filter by `session.user.id` (never trust client-supplied IDs without ownership verification).
- **Decimal serialization:** Convert all Prisma `Decimal` values with `Number(...)` and `Date` values with `.toISOString()` before passing from Server Components to Client Components.
- **No external font network dependency:** Keep system font stack in `tailwind.config.ts` so `bun run build` works offline.
- **Verification gate per task:** Every task must pass `bun test` and `bun run typecheck` before committing; final task also runs `bun run build`.
- **Type declarations:** Keep `src/types/bun-test.d.ts` updated if new `bun:test` matchers are used so `tsc --noEmit` stays at 0 errors.

## Review Focus

1. **Split-bill satang rounding drift:** Splitting ฿100 across 3 participants must yield `[33.34, 33.33, 33.33]` (sum strictly `100.00`), never `99.99` — pinned by unit test in **Task 1**.
2. **Self-transfer & transfer deletion balance corruption:** Transferring from a wallet to itself must be rejected; deleting a transfer must atomically restore source (`+amount`) AND reverse destination (`-amount`) in one `prisma.$transaction` — pinned by unit test in **Task 2**.
3. **Cross-user IDOR on Server Actions:** Submitting another user's `walletId`, `categoryId`, `transactionId`, `entryId`, or `shareId` must fail cleanly without mutating records — pinned by ownership assertions in **Task 2** and **Task 5**.
4. **Stripe Webhook invalid signature & duplicate event replay:** Invalid `stripe-signature` must return HTTP `400`; replaying `checkout.session.completed` for an already-Pro user must be idempotent and return HTTP `200` — pinned by test in **Task 6**.
5. **AI Scan Quota boundary & month rollover:** Free user (`isPro: false`) at `20` scans in the current month must receive HTTP `429` before calling Gemini; when `aiScanResetAt` is in a previous month, counter resets to `0`; Pro user (`isPro: true`) bypasses the cap — pinned by unit test in **Task 6**.

---

## File Structure

- **Pure Domain & Formatting Helpers (Task 1)**
  - `src/lib/format.ts` — Baht currency formatter & safe `YYYY-MM-DD` date formatting
  - `src/lib/finance-math.ts` — Balance delta computation, transfer validation, split-bill satang rounding, daily dorm budget calculation
  - `src/lib/__tests__/finance-math.test.ts` — Unit tests for math & rounding invariants
- **Finance & Categories (Tasks 2–3)**
  - `src/actions/financeActions.ts` — Server Actions for Wallets, Categories, Transactions (income/expense/transfer + atomic delete), Monthly Budgets
  - `src/lib/__tests__/finance-actions.test.ts` — Unit tests for transaction validation, transfer guards, and balance reversal logic
  - `src/app/(app)/finance/page.tsx` — Server Component loading wallets, categories, budgets, and monthly transactions
  - `src/components/finance/FinanceClient.tsx` — Interactive Finance workspace (wallets, quick transfer/add form, monthly budget bars, category manager, filterable ledger)
- **Entries & Sub-items Checklist (Task 4)**
  - `src/actions/entryActions.ts` — Server Actions for Entries & nested `EntryItem` CRUD + auto-sum total
  - `src/lib/__tests__/entry-math.test.ts` — Unit tests for sub-item total calculation & progress
  - `src/app/(app)/entries/page.tsx` — Server Component loading entries with items and categories
  - `src/components/entries/EntriesClient.tsx` — Checklist cards (including items created from `/scan`), status filter, quick add form
- **Dorm Mode & Bill Splitting (Task 5)**
  - `src/actions/dormActions.ts` — Server Actions for Dorm toggle, Friends CRUD, Split Bills, Settle/Unsettle with optional wallet sync
  - `src/lib/__tests__/dorm-debt.test.ts` — Unit tests for net debt aggregation & Thai LINE summary formatting
  - `src/app/(app)/dorm/page.tsx` — Server Component loading daily budget, friends, bills, and wallets
  - `src/components/dorm/DormClient.tsx` — Tabs for Daily Budget, Split Bills, Friends, and 1-click copy Thai LINE summary
  - `src/app/(app)/dashboard/page.tsx` — Add optional Dorm Daily Budget + Pending Debts summary cards when `user.dormModeEnabled` is true
- **Stripe Pro Billing & AI Quota (Task 6)**
  - `src/lib/quota.ts` — Free vs Pro AI scan quota evaluation & monthly reset logic
  - `src/lib/stripe-webhook.ts` — Pure webhook event handler updating `User` Stripe fields via Prisma
  - `src/lib/__tests__/quota.test.ts` — Quota boundary, rollover, and Pro bypass tests
  - `src/lib/__tests__/stripe-webhook.test.ts` — Webhook handler idempotency & cancellation tests
  - `src/app/api/stripe/checkout/route.ts` — Create Stripe Checkout Session (`mode: 'subscription'`)
  - `src/app/api/stripe/portal/route.ts` — Create Stripe Billing Portal session
  - `src/app/api/stripe/webhook/route.ts` — Raw body signature verification (`stripe.webhooks.constructEvent`) + event dispatch
  - `src/app/api/ai/scan-slip/route.ts` — Enforce AI scan quota before calling Gemini and increment counter on success
  - `src/app/(app)/billing/page.tsx` — Plan status, AI scan usage meter, Upgrade to Pro & Manage Billing buttons
- **Vercel AI SDK Streaming Assistant (Task 7)**
  - `src/app/api/ai/assistant/route.ts` — `streamText` + `google('gemini-2.5-flash')` with user-scoped Zod tools (`getMonthlySummary`, `createExpenseFromText`, `getDormDebtSummary`)
  - `src/components/ai/AiAssistantDrawer.tsx` — Floating chat drawer using Vercel AI SDK (`useChat` from `ai/react`) for natural-language quick-add and financial insights
  - `src/app/(app)/layout.tsx` — Wire navigation links (`/finance`, `/entries`, `/dorm`, `/billing`) and mount `AiAssistantDrawer`

---

### Task 1: Commit v2 Foundation Baseline & Pure Finance/Dorm Math Helpers

**Files:**
- Create: `src/lib/format.ts`
- Create: `src/lib/finance-math.ts`
- Test: `src/lib/__tests__/finance-math.test.ts`
- Modify: `src/types/bun-test.d.ts` (if `toThrow` / `toBeCloseTo` matchers are needed)

**Interfaces:**
- Consumes: none (pure TypeScript utilities)
- Produces:
  - `formatBaht(value: number): string` in `src/lib/format.ts`
  - `toIsoDateString(date: Date): string` in `src/lib/format.ts`
  - `calculateBalanceDelta(type: 'income' | 'expense' | 'transfer', amount: number): { sourceDelta: number; targetDelta: number }` in `src/lib/finance-math.ts`
  - `calculateSplitAmounts(totalAmount: number, participantCount: number): number[]` in `src/lib/finance-math.ts`
  - `calculateDailyDormBudget(params: { availableBalance: number; spentToday: number; today: Date }): { remainingDaysInMonth: number; dailyQuota: number; remainingToday: number; status: 'safe' | 'warning' | 'over' }` in `src/lib/finance-math.ts`

- [ ] **Step 1: Commit the clean v2 Phase 0 + AI Slip Scanner baseline**

Run:
```bash
git add -A
git status -sb
git commit -m "feat: rebuild Personal Organizer v2 with Bun, Next.js 15, Prisma, NextAuth, and Gemini AI Slip Scanner"
```
Expected: Commit succeeds on `main`; `.env` is NOT included.

- [ ] **Step 2: Write failing unit tests in `src/lib/__tests__/finance-math.test.ts`**

```ts
import { describe, expect, it } from 'bun:test';
import {
  calculateBalanceDelta,
  calculateDailyDormBudget,
  calculateSplitAmounts,
} from '../finance-math';

describe('finance-math', () => {
  it('computes source and target wallet deltas for income, expense, and transfer', () => {
    expect(calculateBalanceDelta('expense', 150)).toEqual({ sourceDelta: -150, targetDelta: 0 });
    expect(calculateBalanceDelta('income', 500)).toEqual({ sourceDelta: 500, targetDelta: 0 });
    expect(calculateBalanceDelta('transfer', 300)).toEqual({ sourceDelta: -300, targetDelta: 300 });
  });

  it('splits 100 across 3 participants with zero satang loss (Review Focus #1)', () => {
    const shares = calculateSplitAmounts(100, 3);
    expect(shares).toEqual([33.34, 33.33, 33.33]);
    const total = Math.round(shares.reduce((s, n) => s + n, 0) * 100) / 100;
    expect(total).toBe(100);
  });

  it('calculates daily dorm budget quota and over-budget status', () => {
    const result = calculateDailyDormBudget({
      availableBalance: 3000,
      spentToday: 350,
      today: new Date('2026-12-22T10:00:00.000Z'), // 10 days left inclusive (22..31)
    });
    expect(result.remainingDaysInMonth).toBe(10);
    expect(result.dailyQuota).toBe(335); // (3000 + 350) / 10
    expect(result.remainingToday).toBe(-15);
    expect(result.status).toBe('over');
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `bun test src/lib/__tests__/finance-math.test.ts`
Expected: FAIL with module `../finance-math` not found.

- [ ] **Step 4: Implement `src/lib/format.ts` and `src/lib/finance-math.ts`**

- `src/lib/format.ts`: export `formatBaht(value: number): string` (`Intl.NumberFormat('th-TH', { style: 'currency', currency: 'THB', maximumFractionDigits: 2 })`) and `toIsoDateString(date: Date): string` (`date.toISOString().slice(0, 10)`).
- `src/lib/finance-math.ts`:
  - `calculateBalanceDelta`: validate `amount > 0`, return `{ sourceDelta, targetDelta }`.
  - `calculateSplitAmounts`: convert to integer satang (`Math.round(totalAmount * 100)`), compute `base = Math.floor(totalSatang / count)` and `remainder = totalSatang % count`, add `+1` satang to the first `remainder` entries, divide by `100`.
  - `calculateDailyDormBudget`: `lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate()`, `remainingDaysInMonth = Math.max(1, lastDay - today.getUTCDate() + 1)`, `dailyQuota = Math.round(((availableBalance + spentToday) / remainingDaysInMonth) * 100) / 100`, `remainingToday = Math.round((dailyQuota - spentToday) * 100) / 100`, `status`: `'over'` if `remainingToday < 0`, `'warning'` if `remainingToday <= dailyQuota * 0.2`, else `'safe'`.

- [ ] **Step 5: Verify tests and typecheck pass**

Run: `bun test; bun run typecheck`
Expected: All tests pass, `tsc --noEmit` exits 0.

- [ ] **Step 6: Commit**

```bash
git add src/lib/format.ts src/lib/finance-math.ts src/lib/__tests__/finance-math.test.ts src/types/bun-test.d.ts
git commit -m "feat: add pure finance, split-bill rounding, and dorm daily budget math helpers"
```

---

### Task 2: Finance & Categories Server Actions (Atomic Prisma `$transaction`)

**Files:**
- Create: `src/actions/financeActions.ts`
- Test: `src/lib/__tests__/finance-actions.test.ts`

**Interfaces:**
- Consumes:
  - `auth` from `@/lib/auth`
  - `prisma` from `@/lib/prisma`
  - `calculateBalanceDelta` from `@/lib/finance-math`
- Produces (all in `src/actions/financeActions.ts`):
  - `validateTransactionPayload(raw: unknown)` (exported pure validator for unit testing)
  - `createWallet(input: { name: string; type: string; balance: number; color?: string }): Promise<ActionResult<{ id: string }>>`
  - `archiveWallet(walletId: string): Promise<ActionResult>`
  - `createCategory(input: { name: string; type: 'expense' | 'income' | 'general'; color?: string; monthlyBudget?: number | null }): Promise<ActionResult<{ id: string }>>`
  - `deleteCategory(categoryId: string): Promise<ActionResult>`
  - `createTransaction(input: CreateTransactionInput): Promise<ActionResult<{ id: string }>>`
  - `deleteTransaction(transactionId: string): Promise<ActionResult>`
  - `upsertMonthlyBudget(input: { categoryId: string; yearMonth: string; budgetAmount: number }): Promise<ActionResult>`

- [ ] **Step 1: Write failing tests in `src/lib/__tests__/finance-actions.test.ts`**

Test:
1. `validateTransactionPayload` rejects `type: 'transfer'` when `toWalletId` is missing or equals `walletId` (Review Focus #2).
2. `validateTransactionPayload` rejects `amount <= 0` or invalid `transactionDate`.
3. `computeDeleteReversalDeltas(type, amount)` returns exact negated deltas (`transfer` returns `{ sourceDelta: +amount, targetDelta: -amount }` so both wallets are restored atomically — Review Focus #2).

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test src/lib/__tests__/finance-actions.test.ts`
Expected: FAIL (module or exports missing).

- [ ] **Step 3: Implement `src/actions/financeActions.ts`**

- Enforce `const session = await auth(); if (!session?.user?.id) return { ok: false, error: '...' }` on every exported Server Action.
- Verify ownership (`where: { id, userId: session.user.id }`) on `walletId`, `toWalletId`, `categoryId`, and `transactionId` before mutating (Review Focus #3).
- In `createTransaction`: inside `prisma.$transaction`, create `Transaction` and update source wallet (`increment: sourceDelta`) and destination wallet if `type === 'transfer'` (`increment: targetDelta`).
- In `deleteTransaction`: inside `prisma.$transaction`, fetch transaction scoped by `{ id: transactionId, userId }`, delete it, and apply `computeDeleteReversalDeltas` to source (and `toWalletId` if transfer).
- Call `revalidatePath('/finance')` and `revalidatePath('/dashboard')` after every successful mutation.

- [ ] **Step 4: Run tests and typecheck**

Run: `bun test; bun run typecheck`
Expected: PASS, 0 TypeScript errors.

- [ ] **Step 5: Commit**

```bash
git add src/actions/financeActions.ts src/lib/__tests__/finance-actions.test.ts
git commit -m "feat: add atomic Finance and Categories Server Actions with transfer reversal"
```

---

### Task 3: Finance & Categories UI (`/finance`) + Navigation Wiring

**Files:**
- Create: `src/app/(app)/finance/page.tsx`
- Create: `src/components/finance/FinanceClient.tsx`
- Modify: `src/app/(app)/layout.tsx` (enable `/finance` link in desktop sidebar & mobile header)

**Interfaces:**
- Consumes:
  - All Server Actions from `src/actions/financeActions.ts`
  - `formatBaht`, `toIsoDateString` from `src/lib/format.ts`
- Produces:
  - Route `/finance` (`force-dynamic`) displaying Wallets, Quick Transaction / Transfer form, Monthly Budgets progress bars, Categories manager, and Transaction Ledger with filter & delete.

- [ ] **Step 1: Implement `src/app/(app)/finance/page.tsx`**

Query user's active `wallets`, `categories`, current-month `monthlyBudgets`, and latest 50 `transactions` (including `wallet` and `category`), compute current-month spent per category, serialize all `Decimal` → `number` and `Date` → `YYYY-MM-DD`, and render `<FinanceClient ... />`.

- [ ] **Step 2: Implement `src/components/finance/FinanceClient.tsx`**

Build clean tabbed or sectioned Tailwind UI:
1. Wallet cards + "+ เพิ่มกระเป๋า" inline modal/form + archive button.
2. Quick Add Transaction form supporting `expense`, `income`, and `transfer` (showing destination wallet dropdown when `transfer` is selected).
3. Monthly Budget section showing spent vs budget progress bar per category + quick edit budget button (`upsertMonthlyBudget`).
4. Category pills + "+ เพิ่มหมวดหมู่" / delete button.
5. Transaction ledger with type filter (`all`, `expense`, `income`, `transfer`) and delete button (calls `deleteTransaction` + `router.refresh()`).

- [ ] **Step 3: Enable `/finance` link in `src/app/(app)/layout.tsx`**

Replace the placeholder `กระเป๋า & งบประมาณ` item in `src/app/(app)/layout.tsx` with a real `<Link href="/finance">` (and add to mobile header nav).

- [ ] **Step 4: Verify typecheck and build**

Run: `bun test; bun run typecheck; bun run build`
Expected: PASS, `/finance` appears in Next.js build output.

- [ ] **Step 5: Commit**

```bash
git add src/app/(app)/finance/page.tsx src/components/finance/FinanceClient.tsx src/app/(app)/layout.tsx
git commit -m "feat: build Finance and Categories page with budgets and transfers"
```

---

### Task 4: Entries & Sub-items Checklist (`/entries`)

**Files:**
- Create: `src/lib/entry-math.ts`
- Create: `src/actions/entryActions.ts`
- Create: `src/app/(app)/entries/page.tsx`
- Create: `src/components/entries/EntriesClient.tsx`
- Modify: `src/app/(app)/layout.tsx` (enable `/entries` link)
- Test: `src/lib/__tests__/entry-math.test.ts`

**Interfaces:**
- Consumes: `auth`, `prisma`, `formatBaht`
- Produces:
  - `summarizeEntryItems(items: Array<{ amount: number; quantity: number; isCompleted: boolean }>): { totalAmount: number; completedCount: number; totalCount: number; progressPercent: number }` in `src/lib/entry-math.ts`
  - `createEntry`, `toggleEntryStatus`, `toggleEntryItem`, `deleteEntry` in `src/actions/entryActions.ts`

- [ ] **Step 1: Write failing unit test in `src/lib/__tests__/entry-math.test.ts`**

Assert `summarizeEntryItems` sums `amount` across items, computes `completedCount` / `totalCount`, and returns `progressPercent: 0` when empty and `50` when 1 of 2 items is completed.

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test src/lib/__tests__/entry-math.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `src/lib/entry-math.ts` and `src/actions/entryActions.ts`**

- `createEntry`: validates title, optional categoryId (ownership-checked), dueDate, priority, and optional `items[]`; calculates `amount` from items if items are provided; creates `Entry` + nested `EntryItem`s.
- `toggleEntryItem`: verifies `item.entry.userId === session.user.id`, toggles `isCompleted`, and revalidates `/entries`.
- `toggleEntryStatus` & `deleteEntry`: scoped by `userId`, revalidates `/entries`.

- [ ] **Step 4: Implement `/entries` page, `EntriesClient.tsx`, and enable nav link in `src/app/(app)/layout.tsx`**

Display filterable Entry cards (All / Pending / Completed) showing checklist sub-items with live checkboxes, progress bar, total amount, category badge, and `ai-slip` tag for receipts saved from `/scan`.

- [ ] **Step 5: Verify tests and typecheck**

Run: `bun test; bun run typecheck`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/lib/entry-math.ts src/lib/__tests__/entry-math.test.ts src/actions/entryActions.ts src/app/(app)/entries/page.tsx src/components/entries/EntriesClient.tsx src/app/(app)/layout.tsx
git commit -m "feat: add Entries and Sub-items checklist workspace"
```

---

### Task 5: Dorm Mode — Daily Budget, Friends & Bill Splitting (`/dorm`)

**Files:**
- Create: `src/lib/dorm-debt.ts`
- Create: `src/actions/dormActions.ts`
- Create: `src/app/(app)/dorm/page.tsx`
- Create: `src/components/dorm/DormClient.tsx`
- Modify: `src/app/(app)/layout.tsx` (enable `/dorm` link)
- Modify: `src/app/(app)/dashboard/page.tsx` (render compact Daily Budget + Pending Debts cards when `user.dormModeEnabled` is true)
- Test: `src/lib/__tests__/dorm-debt.test.ts`

**Interfaces:**
- Consumes: `calculateSplitAmounts`, `calculateDailyDormBudget` from `src/lib/finance-math.ts`, `formatBaht` from `src/lib/format.ts`
- Produces:
  - `summarizeDormDebts(bills: DormBillSummaryInput[]): { owedToMeTotal: number; iOweTotal: number; byFriend: Array<{ friendId: string; friendName: string; promptpayNumber: string | null; netAmount: number }> }` in `src/lib/dorm-debt.ts`
  - `buildLineDebtSummary(byFriend: Array<{ friendName: string; promptpayNumber: string | null; netAmount: number }>): string` in `src/lib/dorm-debt.ts`
  - `toggleDormMode`, `createDormFriend`, `deleteDormFriend`, `createDormBill`, `settleDormShare`, `unsettleDormShare`, `deleteDormBill` in `src/actions/dormActions.ts`

- [ ] **Step 1: Write failing unit tests in `src/lib/__tests__/dorm-debt.test.ts`**

Test:
1. `summarizeDormDebts` computes positive `netAmount` when friend owes me (`paidByMe: true`, unsettled share) and negative `netAmount` when I owe friend (`paidByMe: false`, unsettled share), ignoring settled shares.
2. `buildLineDebtSummary` formats a clean Thai summary message containing friend names, Baht amounts, and PromptPay numbers for copying into LINE.

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test src/lib/__tests__/dorm-debt.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `src/lib/dorm-debt.ts` and `src/actions/dormActions.ts`**

- Every action enforces `auth()` and verifies `userId` ownership on `friendId`, `billId`, `shareId` (`share.bill.userId === userId`), and `walletId` (Review Focus #3).
- `createDormBill`: supports `equal` split (using `calculateSplitAmounts` including "me" if `includeMe: true`) or `custom` per-friend amounts; creates `DormBill` + `DormBillShare[]` inside `prisma.$transaction`.
- `settleDormShare`: inside `prisma.$transaction`, marks share `isSettled: true`, `settledAt: new Date()`, and if `settledWalletId` is provided, creates a `Transaction` (`source: 'dorm_settle'`, `type: paidByMe ? 'income' : 'expense'`) and updates `Wallet.balance` atomically.
- `unsettleDormShare`: marks `isSettled: false`, `settledAt: null`, `settledWalletId: null`.

- [ ] **Step 4: Implement `/dorm` page, `DormClient.tsx`, Dashboard dorm widgets, and layout nav**

- `/dorm` displays: Daily Budget card ("วันนี้ใช้ได้อีก ฿xxx"), Debt Summary with 1-click "คัดลอกสรุปส่ง LINE" button, Split Bills list with Settle/Unsettle actions, "+ หารบิลใหม่" form, and Friends Contacts tab.
- Dashboard conditionally renders the 2 compact Dorm widgets (Daily Budget + Pending Debts linking to `/dorm`) when `user.dormModeEnabled === true`.

- [ ] **Step 5: Verify tests and typecheck**

Run: `bun test; bun run typecheck`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/lib/dorm-debt.ts src/lib/__tests__/dorm-debt.test.ts src/actions/dormActions.ts src/app/(app)/dorm/page.tsx src/components/dorm/DormClient.tsx src/app/(app)/dashboard/page.tsx src/app/(app)/layout.tsx
git commit -m "feat: add Dorm Mode with daily budget, bill splitting, wallet settle, and LINE summary"
```

---

### Task 6: Stripe Test Mode Billing & AI Scan Monthly Quota Gating

**Files:**
- Create: `src/lib/quota.ts`
- Create: `src/lib/stripe-webhook.ts`
- Create: `src/app/api/stripe/checkout/route.ts`
- Create: `src/app/api/stripe/portal/route.ts`
- Create: `src/app/api/stripe/webhook/route.ts`
- Create: `src/app/(app)/billing/page.tsx`
- Create: `src/components/billing/BillingClient.tsx`
- Modify: `src/app/api/ai/scan-slip/route.ts` (enforce quota before calling Gemini + increment on success)
- Modify: `src/app/(app)/layout.tsx` (add `/billing` link with Free/Pro badge)
- Test: `src/lib/__tests__/quota.test.ts`
- Test: `src/lib/__tests__/stripe-webhook.test.ts`

**Interfaces:**
- Consumes: `getStripe` from `src/lib/stripe.ts`, `prisma`, `auth`
- Produces:
  - `FREE_MONTHLY_AI_SCAN_LIMIT = 20` in `src/lib/quota.ts`
  - `evaluateAiScanQuota(user: { isPro: boolean; aiScanCountMonth: number; aiScanResetAt: Date | null }, now?: Date): { allowed: boolean; effectiveCount: number; needsReset: boolean; limit: number | null }` in `src/lib/quota.ts`
  - `processStripeWebhookEvent(event: Stripe.Event, db?: typeof prisma): Promise<{ handled: boolean; action: string }>` in `src/lib/stripe-webhook.ts`

- [ ] **Step 1: Write failing tests in `src/lib/__tests__/quota.test.ts` and `src/lib/__tests__/stripe-webhook.test.ts`**

- `quota.test.ts` (Review Focus #5):
  - Free user with `aiScanCountMonth: 20` and `aiScanResetAt` in current month → `{ allowed: false, effectiveCount: 20, needsReset: false, limit: 20 }`.
  - Free user with `aiScanCountMonth: 20` and `aiScanResetAt` in previous month → `{ allowed: true, effectiveCount: 0, needsReset: true, limit: 20 }`.
  - Pro user with `aiScanCountMonth: 99` → `{ allowed: true, limit: null }`.
- `stripe-webhook.test.ts` (Review Focus #4):
  - `checkout.session.completed` with `metadata.userId` calls user update setting `isPro: true`, `stripeCustomerId`, `stripeSubscriptionId` (and calling twice is idempotent).
  - `customer.subscription.deleted` sets `isPro: false`.
  - Unrecognized event returns `{ handled: false, action: 'ignored' }`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `bun test src/lib/__tests__/quota.test.ts src/lib/__tests__/stripe-webhook.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `src/lib/quota.ts`, `src/lib/stripe-webhook.ts`, and Stripe Route Handlers**

- `POST /api/stripe/checkout`: requires `auth()`, ensures `STRIPE_PRO_PRICE_ID` is set, creates/reuses `stripeCustomerId`, returns `{ url: session.url }` with `metadata: { userId: session.user.id }`.
- `POST /api/stripe/portal`: requires `auth()`, requires user's `stripeCustomerId`, returns Billing Portal `{ url }`.
- `POST /api/stripe/webhook`: reads raw text body (`await req.text()`), verifies `stripe-signature` header against `STRIPE_WEBHOOK_SECRET` with `stripe.webhooks.constructEvent` (returns HTTP `400` on invalid/missing signature — Review Focus #4), delegates to `processStripeWebhookEvent`, returns HTTP `200`.
- Update `src/app/api/ai/scan-slip/route.ts`: check `evaluateAiScanQuota` before calling `extractSlipWithGemini` (return HTTP `429` with upgrade message when `!allowed`); on success update `aiScanCountMonth` (`needsReset ? 1 : { increment: 1 }`) and `aiScanResetAt`.

- [ ] **Step 4: Implement `/billing` page (`BillingClient.tsx`) and sidebar link**

Show Free vs Pro comparison, current month's AI Scan usage bar (`X / 20` or `ไม่จำกัด`), "อัปเกรดเป็น Pro (Stripe Test Mode)" button, and "จัดการการสมัครสมาชิก" Portal button (with clear helper note if `STRIPE_SECRET_KEY` is not yet configured in `.env`).

- [ ] **Step 5: Verify tests and typecheck**

Run: `bun test; bun run typecheck`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/lib/quota.ts src/lib/stripe-webhook.ts src/lib/__tests__/quota.test.ts src/lib/__tests__/stripe-webhook.test.ts src/app/api/stripe src/app/api/ai/scan-slip/route.ts src/app/(app)/billing/page.tsx src/components/billing/BillingClient.tsx src/app/(app)/layout.tsx
git commit -m "feat: add Stripe Test Mode billing, webhook handler, and AI scan monthly quota"
```

---

### Task 7: Vercel AI SDK Streaming Assistant with Tool Calling (`/api/ai/assistant`)

**Files:**
- Create: `src/app/api/ai/assistant/route.ts`
- Create: `src/components/ai/AiAssistantDrawer.tsx`
- Modify: `src/app/(app)/layout.tsx` (mount `<AiAssistantDrawer />`)

**Interfaces:**
- Consumes: `auth`, `prisma`, `summarizeDormDebts` from `src/lib/dorm-debt.ts`, `streamText` & `tool` from `ai`, `google` from `@ai-sdk/google`
- Produces:
  - `POST /api/ai/assistant` streaming response (`result.toDataStreamResponse()`) with 3 user-scoped tools:
    1. `getMonthlySummary`: queries current month's income, expense, net, and top spending categories from Prisma.
    2. `createExpenseFromText`: Zod-validated `{ merchant, amount, categoryName?, walletName?, transactionDate? }` that finds best matching user category/wallet and atomically creates a `Transaction` + decrements `Wallet.balance`.
    3. `getDormDebtSummary`: returns who owes whom from unsettled `DormBillShare` records.

- [ ] **Step 1: Implement `src/app/api/ai/assistant/route.ts`**

- Guard with `auth()` (401 if unauthenticated) and check `GOOGLE_GENERATIVE_AI_API_KEY` (500 with clear Thai message if missing).
- Call `streamText({ model: google('gemini-2.5-flash'), maxSteps: 4, system: ..., messages, tools: { getMonthlySummary, createExpenseFromText, getDormDebtSummary } })` and return `result.toDataStreamResponse()`.

- [ ] **Step 2: Implement `src/components/ai/AiAssistantDrawer.tsx` and mount in `src/app/(app)/layout.tsx`**

- Floating button ("AI Assistant") opening a slide-over chat panel powered by `useChat({ api: '/api/ai/assistant' })` from `ai/react`.
- Include 3 Thai quick-prompt chips (e.g., *"สรุปรายจ่ายเดือนนี้ให้หน่อย"*, *"บันทึกซื้อกาแฟ 65 บาทวันนี้"*, *"ตอนนี้เพื่อนหอพักใครค้างเงินบ้าง"*).

- [ ] **Step 3: Run full verification suite**

Run: `bun test; bun run typecheck; bun run build`
Expected:
- All `bun test` suites pass (0 fail)
- `tsc --noEmit` exits 0
- `next build` compiles all routes (`/dashboard`, `/scan`, `/finance`, `/entries`, `/dorm`, `/billing`, `/api/ai/scan-slip`, `/api/ai/assistant`, `/api/stripe/checkout`, `/api/stripe/portal`, `/api/stripe/webhook`) with 0 errors.

- [ ] **Step 4: Commit**

```bash
git add src/app/api/ai/assistant/route.ts src/components/ai/AiAssistantDrawer.tsx src/app/(app)/layout.tsx
git commit -m "feat: add Vercel AI SDK streaming assistant with Prisma tool calling"
```
