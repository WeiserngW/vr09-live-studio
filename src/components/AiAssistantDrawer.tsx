import { useEffect, useRef, useState } from 'react';
import { Send, Sparkles, Wifi, WifiOff, X } from 'lucide-react';
import { sendAiChatMessage, type AiChatMessage } from '../ai/offlineAdvisor';
import { useStudioStore } from '../store/useStudioStore';

export interface AiAssistantDrawerProps {
  open: boolean;
  onClose: () => void;
}

const QUICK_PROMPTS = [
  'สูตร Drawbar ร็อก/แจ๊ส',
  'ตั้งค่า Multi-Layer เกิน 2 เสียง',
  'กัน Polyphony ตัดเสียง',
  'ปั้นเสียง Worship Pad',
];

export function AiAssistantDrawer({ open, onClose }: AiAssistantDrawerProps) {
  const activeMode = useStudioStore((s) => s.activeMode);
  const activePresetId = useStudioStore((s) => s.activePresetId);
  const presets = useStudioStore((s) => s.presets);
  const layers = useStudioStore((s) => s.layers);
  const globalTranspose = useStudioStore((s) => s.globalTranspose);

  const [messages, setMessages] = useState<AiChatMessage[]>([
    {
      role: 'assistant',
      text: 'สวัสดีครับ! ถามเรื่องสูตร Drawbar, ตั้งค่า Multi-Layer (Mode 2), คุม Polyphony หรือแต่งเสียง VA Synth บน VR-09 ได้เลยครับ (รองรับทั้ง Online AI และ Offline Advisor อัตโนมัติ)',
      mode: 'offline',
      provider: 'offline-advisor',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [lastMode, setLastMode] = useState<'online' | 'offline' | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, loading]);

  if (!open) return null;

  const activePreset = presets.find((p) => p.id === activePresetId);

  const handleSend = async (textOverride?: string) => {
    const trimmed = (textOverride ?? input).trim();
    if (!trimmed || loading) return;

    const nextHistory: AiChatMessage[] = [...messages, { role: 'user', text: trimmed }];
    setMessages(nextHistory);
    if (!textOverride) setInput('');
    setLoading(true);

    try {
      const res = await sendAiChatMessage({
        message: trimmed,
        history: nextHistory,
        context: {
          activeMode,
          presetName: activePreset?.name || 'Custom',
          layerCount: layers.length,
          globalTranspose,
        },
      });
      setLastMode(res.mode);
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: res.reply,
          mode: res.mode,
          provider: res.provider,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="VR-09 AI Sound Assistant"
    >
      <aside
        className="w-full max-w-md h-full bg-[var(--vr-panel)] border-l border-[var(--vr-border)] flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-[var(--vr-border)] flex items-center justify-between gap-2 bg-[var(--vr-bg)]">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="h-4 w-4 text-[var(--vr-amber)] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-[var(--vr-text)] truncate">
                VR-09 AI Assistant
              </h2>
              <div className="flex items-center gap-1.5 text-[11px] text-[var(--vr-muted)]">
                {lastMode === 'online' ? (
                  <>
                    <Wifi className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                    <span className="text-emerald-300">Online • Gemini API</span>
                  </>
                ) : (
                  <>
                    <WifiOff className="h-3 w-3 text-[var(--vr-amber)]" aria-hidden="true" />
                    <span>Auto Online / Offline Fallback</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI Assistant"
            className="min-h-[44px] min-w-[44px] rounded-lg border border-[var(--vr-border)] bg-[var(--vr-panel)] text-[var(--vr-muted)] hover:text-white flex items-center justify-center cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Quick Prompt Chips */}
        <div className="px-3 py-2 border-b border-[var(--vr-border)] flex flex-wrap gap-1.5 bg-[var(--vr-bg)]/50">
          {QUICK_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={loading}
              onClick={() => void handleSend(prompt)}
              className="min-h-[36px] px-2.5 py-1 rounded-md border border-[var(--vr-border)] bg-[var(--vr-panel)] hover:border-[var(--vr-amber)]/60 text-[11px] text-[var(--vr-text)] transition-colors cursor-pointer disabled:opacity-50"
            >
              {prompt}
            </button>
          ))}
        </div>

        {/* Messages */}
        <div ref={listRef} className="flex-1 overflow-y-auto p-3 space-y-3">
          {messages.map((msg, idx) => (
            <div
              key={idx}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[90%] rounded-xl px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'bg-[var(--vr-red)]/20 border border-[var(--vr-red)]/50 text-white'
                    : 'bg-[var(--vr-bg)] border border-[var(--vr-border)] text-[var(--vr-text)]'
                }`}
              >
                {msg.text}
              </div>
              {msg.role === 'assistant' && msg.mode && (
                <span className="mt-1 px-1 text-[10px] font-mono text-[var(--vr-muted)]">
                  {msg.mode === 'online' ? `Online (${msg.provider ?? 'api'})` : 'Offline Advisor'}
                </span>
              )}
            </div>
          ))}
          {loading && (
            <div className="text-xs text-[var(--vr-amber)] animate-pulse px-2">
              กำลังคิดคำแนะนำสำหรับ VR-09...
            </div>
          )}
        </div>

        {/* Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSend();
          }}
          className="p-3 border-t border-[var(--vr-border)] bg-[var(--vr-bg)] flex items-center gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="ถามสูตรเสียง, Drawbars, Multi-Layer..."
            className="flex-1 min-h-[44px] px-3 rounded-lg border border-[var(--vr-border)] bg-[var(--vr-panel)] text-sm text-[var(--vr-text)] placeholder:text-[var(--vr-muted)] focus:outline-none focus:border-[var(--vr-amber)]"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            aria-label="Send message"
            className="min-h-[44px] min-w-[44px] px-3 rounded-lg bg-[var(--vr-red)] hover:bg-[#f02e36] disabled:opacity-40 text-white flex items-center justify-center cursor-pointer transition-colors"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
          </button>
        </form>
      </aside>
    </div>
  );
}
