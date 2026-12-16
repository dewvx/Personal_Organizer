'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useChat } from 'ai/react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Wrench,
  X,
} from 'lucide-react';

const QUICK_PROMPTS = [
  'สรุปรายจ่ายเดือนนี้ให้หน่อย',
  'บันทึกซื้อกาแฟ 65 บาทวันนี้',
  'ตอนนี้เพื่อนหอพักใครค้างเงินบ้าง',
] as const;

const TOOL_LABELS: Record<string, string> = {
  getMonthlySummary: 'ดึงสรุปรายรับ-รายจ่ายรายเดือน',
  createExpenseFromText: 'บันทึกรายจ่ายลงกระเป๋าเงิน',
  getDormDebtSummary: 'ตรวจสอบยอดค้างชำระหอพัก',
};

function parseChatErrorMessage(error: Error): string {
  const raw = error.message?.trim();
  if (!raw) {
    return 'เกิดข้อผิดพลาดในการเชื่อมต่อผู้ช่วย AI กรุณาลองใหม่อีกครั้ง';
  }

  try {
    const parsed = JSON.parse(raw) as { error?: unknown; message?: unknown };
    if (typeof parsed.error === 'string' && parsed.error.trim()) {
      return parsed.error;
    }
    if (typeof parsed.message === 'string' && parsed.message.trim()) {
      return parsed.message;
    }
  } catch {
    // Use raw message when response body is plain text.
  }

  return raw;
}

export function AiAssistantDrawer() {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const {
    messages,
    input,
    handleInputChange,
    handleSubmit,
    append,
    setMessages,
    status,
    stop,
    error,
  } = useChat({
    api: '/api/ai/assistant',
    onFinish: (message) => {
      const didCreateExpense = message.toolInvocations?.some(
        (inv) =>
          inv.toolName === 'createExpenseFromText' &&
          (inv.state !== 'result' ||
            (inv.result as { ok?: boolean } | undefined)?.ok !== false)
      );
      if (didCreateExpense) {
        router.refresh();
      }
    },
  });

  const isBusy = status === 'submitted' || status === 'streaming';

  useEffect(() => {
    if (!isOpen) return;

    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [isOpen, messages, status]);

  useEffect(() => {
    if (!isOpen) return;

    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 50);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleQuickPrompt = async (prompt: string) => {
    if (isBusy) return;
    await append({ role: 'user', content: prompt });
  };

  const handleResetChat = () => {
    if (isBusy) {
      stop();
    }
    setMessages([]);
  };

  return (
    <>
      {/* Floating Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        aria-label="เปิดผู้ช่วย AI Assistant"
        className="fixed bottom-5 right-5 z-30 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:from-indigo-700 hover:to-violet-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
      >
        <Sparkles className="h-4 w-4" />
        <span>AI Assistant</span>
      </button>

      {/* Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/35 backdrop-blur-[1px] transition-opacity"
          onClick={() => setIsOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Slide-over Drawer */}
      <aside
        role="dialog"
        aria-modal={isOpen}
        aria-hidden={!isOpen}
        inert={!isOpen}
        aria-label="ผู้ช่วยการเงิน AI Assistant"
        className={`fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-slate-200 bg-slate-50 shadow-2xl transition-all duration-200 ease-out ${
          isOpen
            ? 'visible translate-x-0'
            : 'pointer-events-none invisible translate-x-full'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                ผู้ช่วยการเงิน AI
              </h2>
              <p className="text-[11px] text-slate-500">
                Gemini 2.5 Flash • เชื่อมต่อข้อมูลจริงของคุณ
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={handleResetChat}
                title="เริ่มบทสนทนาใหม่"
                className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="ปิดหน้าต่างผู้ช่วย AI"
              className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Messages Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
          {messages.length === 0 ? (
            <div className="space-y-4 rounded-2xl border border-indigo-100 bg-white p-4 shadow-sm">
              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div className="space-y-1 text-sm">
                  <p className="font-semibold text-slate-900">
                    สวัสดีครับ! ให้ช่วยจัดการเรื่องเงินอะไรดี?
                  </p>
                  <p className="text-xs leading-relaxed text-slate-500">
                    สามารถถามสรุปรายรับ-รายจ่ายเดือนนี้ สั่งบันทึกรายจ่ายด้วยภาษาธรรมชาติ
                    หรือเช็กยอดค้างชำระหอพักได้ทันที
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  ลองกดคำสั่งตัวอย่าง
                </p>
                <div className="flex flex-col gap-2">
                  {QUICK_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleQuickPrompt(prompt)}
                      className="rounded-xl border border-indigo-100 bg-indigo-50/60 px-3.5 py-2.5 text-left text-xs font-medium text-indigo-700 transition hover:border-indigo-200 hover:bg-indigo-100/70 disabled:opacity-50"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            messages.map((message) => {
              const isUser = message.role === 'user';
              const toolInvocations = message.toolInvocations ?? [];

              return (
                <div
                  key={message.id}
                  className={`flex flex-col gap-1.5 ${
                    isUser ? 'items-end' : 'items-start'
                  }`}
                >
                  {!isUser && toolInvocations.length > 0 && (
                    <div className="flex max-w-[90%] flex-col gap-1">
                      {toolInvocations.map((inv) => {
                        const label =
                          TOOL_LABELS[inv.toolName] ?? inv.toolName;
                        const isDone = inv.state === 'result';
                        const isToolError =
                          isDone &&
                          typeof inv.result === 'object' &&
                          inv.result !== null &&
                          (inv.result as { ok?: boolean }).ok === false;

                        return (
                          <div
                            key={inv.toolCallId}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
                              isToolError
                                ? 'border-rose-200 bg-rose-50 text-rose-700'
                                : isDone
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                  : 'border-indigo-200 bg-indigo-50 text-indigo-700'
                            }`}
                          >
                            {!isDone ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : isToolError ? (
                              <AlertCircle className="h-3 w-3" />
                            ) : (
                              <CheckCircle2 className="h-3 w-3" />
                            )}
                            <Wrench className="h-3 w-3 opacity-70" />
                            <span>{label}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {message.content && (
                    <div
                      className={`max-w-[88%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed shadow-sm ${
                        isUser
                          ? 'rounded-br-sm bg-indigo-600 text-white'
                          : 'rounded-bl-sm border border-slate-200 bg-white text-slate-800'
                      }`}
                    >
                      {message.content}
                    </div>
                  )}
                </div>
              );
            })
          )}

          {isBusy &&
            (messages[messages.length - 1]?.role === 'user' ||
              !messages[messages.length - 1]?.content) && (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" />
                <span>กำลังประมวลผล...</span>
              </div>
            )}

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <p className="leading-relaxed">{parseChatErrorMessage(error)}</p>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Quick Prompts Strip (when conversation has started) */}
        {messages.length > 0 && (
          <div className="flex gap-1.5 overflow-x-auto border-t border-slate-200 bg-white/80 px-4 py-2">
            {QUICK_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={isBusy}
                onClick={() => handleQuickPrompt(prompt)}
                className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700 disabled:opacity-50"
              >
                {prompt}
              </button>
            ))}
          </div>
        )}

        {/* Input Form */}
        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2 border-t border-slate-200 bg-white px-4 py-3"
        >
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={handleInputChange}
            placeholder="พิมพ์คำถามหรือสั่งบันทึกรายจ่าย..."
            disabled={isBusy}
            className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:opacity-60"
          />

          {isBusy ? (
            <button
              type="button"
              onClick={stop}
              aria-label="หยุดการตอบกลับ"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-600 text-white transition hover:bg-rose-700"
            >
              <Square className="h-4 w-4 fill-current" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              aria-label="ส่งข้อความ"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
            </button>
          )}
        </form>
      </aside>
    </>
  );
}
