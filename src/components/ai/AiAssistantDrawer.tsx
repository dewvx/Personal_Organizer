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

interface AiAssistantDrawerProps {
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function AiAssistantDrawer({
  isOpen: controlledOpen,
  onOpenChange,
}: AiAssistantDrawerProps = {}) {
  const router = useRouter();
  const [internalOpen, setInternalOpen] = useState(false);
  const isOpen = controlledOpen ?? internalOpen;
  const setIsOpen = (next: boolean) => {
    if (onOpenChange) {
      onOpenChange(next);
    } else {
      setInternalOpen(next);
    }
  };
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
      {/* Floating Trigger Button (Desktop only — mobile uses top bar sparkle icon) */}
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        aria-label="เปิดผู้ช่วย AI Assistant"
        className="hero-gradient fixed bottom-6 right-6 z-30 hidden items-center gap-2 rounded-full px-5 py-3 text-sm font-medium transition hover:brightness-105 focus:outline-none focus:ring-2 focus:ring-[#7B6EF6] focus:ring-offset-2 md:inline-flex"
      >
        <Sparkles className="h-4 w-4" />
        <span>AI Assistant</span>
      </button>

      {/* Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#1D213A]/35 backdrop-blur-[2px] transition-opacity"
          onClick={() => setIsOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Bottom Sheet (mobile) / Slide-over Drawer (desktop) */}
      <aside
        role="dialog"
        aria-modal={isOpen}
        aria-hidden={!isOpen}
        inert={!isOpen}
        aria-label="ผู้ช่วยการเงิน AI Assistant"
        className={`fixed inset-x-0 bottom-0 z-50 flex h-[86dvh] flex-col rounded-t-[32px] border-t border-white bg-[#F6F7FF]/95 shadow-2xl backdrop-blur-2xl transition-all duration-250 ease-out md:inset-y-0 md:left-auto md:right-0 md:h-full md:w-full md:max-w-md md:rounded-none md:rounded-l-[28px] md:border-l md:border-t-0 ${
          isOpen
            ? 'visible translate-y-0 md:translate-x-0'
            : 'pointer-events-none invisible translate-y-full md:translate-y-0 md:translate-x-full'
        }`}
      >
        {/* Mobile Drag Handle */}
        <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-[#D8DDF4] md:hidden" />

        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/90 px-5 py-3.5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="hero-gradient flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl shadow-md">
              <Sparkles className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold text-[#1D213A]">
                ผู้ช่วยการเงิน AI
              </h2>
              <p className="truncate text-[11px] text-[#7D84A3]">
                Gemini 2.5 Flash • เชื่อมต่อข้อมูลจริงของคุณ
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={handleResetChat}
                title="เริ่มบทสนทนาใหม่"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/80 text-[#6B7294] shadow-sm transition hover:bg-white hover:text-[#1D213A]"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="ปิดหน้าต่างผู้ช่วย AI"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-white/80 text-[#6B7294] shadow-sm transition hover:bg-white hover:text-[#1D213A]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Messages Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
          {messages.length === 0 ? (
            <div className="flex min-h-full flex-col items-center justify-center px-2 py-6 text-center">
              <div className="relative flex h-24 w-24 items-center justify-center">
                <div className="absolute inset-0 rounded-full bg-gradient-to-br from-[#8B93FF]/35 via-[#C4A6FF]/30 to-[#FFD2C2]/35 blur-xl" />
                <div className="hero-gradient relative flex h-16 w-16 items-center justify-center rounded-[24px]">
                  <Sparkles className="h-8 w-8" />
                </div>
              </div>

              <h3 className="mt-5 text-lg font-semibold tracking-tight text-[#1D213A]">
                ให้ช่วยจัดการเรื่องเงินอะไรดี?
              </h3>
              <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-[#7D84A3]">
                ถามสรุปรายรับ-รายจ่ายเดือนนี้ สั่งบันทึกรายจ่ายด้วยภาษาธรรมชาติ
                หรือเช็กยอดค้างชำระหอพักได้ทันที
              </p>

              <div className="mt-6 flex flex-wrap justify-center gap-2">
                {QUICK_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleQuickPrompt(prompt)}
                    className="rounded-full border border-[#E6E8FA] bg-white px-4 py-2 text-xs font-medium text-[#555CE6] shadow-[0_4px_14px_rgba(99,107,255,0.08)] transition hover:border-[#C5CAFF] hover:bg-[#F3F4FF] active:scale-95 disabled:opacity-50"
                  >
                    {prompt}
                  </button>
                ))}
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
                            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium ${
                              isToolError
                                ? 'border-rose-200 bg-rose-50 text-rose-700'
                                : isDone
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                  : 'border-[#DCE0FF] bg-[#EEF0FF] text-[#5B63F6]'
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
                      className={`max-w-[88%] whitespace-pre-wrap px-4 py-2.5 text-sm leading-relaxed ${
                        isUser
                          ? 'hero-gradient rounded-[22px] rounded-br-md shadow-md'
                          : 'glass-row rounded-[22px] rounded-bl-md text-[#1D213A]'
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
              <div className="flex items-center gap-2 text-xs text-[#7D84A3]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#656CF6]" />
                <span>กำลังประมวลผล...</span>
              </div>
            )}

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <p className="leading-relaxed">{parseChatErrorMessage(error)}</p>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Quick Prompts Strip (when conversation has started) */}
        {messages.length > 0 && (
          <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 pb-2 pt-1">
            {QUICK_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={isBusy}
                onClick={() => handleQuickPrompt(prompt)}
                className="shrink-0 rounded-full border border-[#E6E8FA] bg-white px-3 py-1.5 text-[11px] font-medium text-[#5B63F6] shadow-sm transition hover:border-[#C5CAFF] hover:bg-[#F3F4FF] disabled:opacity-50"
              >
                {prompt}
              </button>
            ))}
          </div>
        )}

        {/* Input Form */}
        <div className="min-w-0 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2">
          <form
            onSubmit={handleSubmit}
            className="flex items-center gap-2 rounded-[24px] border border-[#E5E8FA] bg-white p-1.5 pl-4 shadow-[0_6px_22px_rgba(99,107,255,0.10)]"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={handleInputChange}
              placeholder="พิมพ์คำถามหรือสั่งบันทึกรายจ่าย..."
              disabled={isBusy}
              className="min-w-0 flex-1 bg-transparent py-2 text-base text-[#1D213A] placeholder:text-[#949AB8] focus:outline-none disabled:opacity-60 sm:text-sm"
            />

            {isBusy ? (
              <button
                type="button"
                onClick={stop}
                aria-label="หยุดการตอบกลับ"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose-500 text-white shadow-sm transition hover:bg-rose-600"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim()}
                aria-label="ส่งข้อความ"
                className="hero-gradient inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full shadow-md transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Send className="h-4 w-4" />
              </button>
            )}
          </form>
        </div>
      </aside>
    </>
  );
}
