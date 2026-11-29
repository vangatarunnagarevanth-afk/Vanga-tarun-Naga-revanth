import React, { useEffect, useRef, useState } from 'react';
import { Loader2, MessageSquareHeart, Send, ShieldAlert, Trash2 } from 'lucide-react';
import { api } from '../api/client.ts';
import type { ChatMessage } from '../types.ts';

interface AIAssistantTabProps {
  messages: ChatMessage[];
  onMessagesChange: (next: ChatMessage[]) => void;
}

const SUGGESTED_QUESTIONS = [
  'Help me organize my current medicine schedule by meal times',
  'What general precautions apply if I miss a scheduled dose?',
  'Explain the difference between before food and empty stomach',
  'Suggest daily hydration and sleep habits alongside medications',
];

export default function AIAssistantTab({
  messages,
  onMessagesChange,
}: AIAssistantTabProps) {
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, busy]);

  async function submitPrompt(text: string) {
    const trimmed = text.trim();
    if (!trimmed || busy) return;

    setError('');
    setBusy(true);
    setDraft('');

    try {
      const res = await api.sendAiMessage(trimmed);
      onMessagesChange([...messages, res.userMessage, res.assistantMessage]);
    } catch (err) {
      setDraft(trimmed);
      setError(err instanceof Error ? err.message : 'Unable to reach MediCare AI right now.');
    } finally {
      setBusy(false);
    }
  }

  async function handleClear() {
    if (busy) return;
    setError('');
    try {
      const res = await api.clearAiHistory();
      onMessagesChange(res.chatHistory);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset conversation.');
    }
  }

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    submitPrompt(draft);
  }

  return (
    <div className="flex flex-col h-[calc(100vh-11.5rem)] lg:h-[calc(100vh-8rem)] max-w-4xl mx-auto">
      {/* Safety Disclaimer Banner */}
      <div className="rounded-2xl border border-sky-200 dark:border-sky-900 bg-sky-50/80 dark:bg-sky-950/40 p-4 flex items-start justify-between gap-3 mb-4 shrink-0">
        <div className="flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-sky-700 dark:text-sky-400 shrink-0 mt-0.5" />
          <div>
            <p className="text-xs font-semibold text-slate-900 dark:text-white">
              MediCare AI Health Assistant
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
              Provides general medicine education, schedule organization, and wellness tips. Never diagnoses conditions or changes prescribed doses — always consult your doctor or pharmacist for medical advice.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleClear}
          title="Clear conversation"
          aria-label="Clear conversation"
          className="min-h-[38px] min-w-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-center text-slate-500 hover:text-rose-600 shrink-0 transition-colors"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>

      {/* Quick Prompts */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-3 shrink-0">
        {SUGGESTED_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={busy}
            onClick={() => submitPrompt(q)}
            className="min-h-[38px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-300 hover:border-sky-400 dark:hover:border-sky-600 hover:text-sky-700 dark:hover:text-sky-300 whitespace-nowrap shrink-0 transition-colors"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Message Feed */}
      <div className="flex-1 overflow-y-auto rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          return (
            <div key={msg.id} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[88%] sm:max-w-[78%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                  isUser
                    ? 'bg-sky-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                }`}
              >
                {!isUser && (
                  <div className="flex items-center gap-1.5 mb-1 text-[11px] font-semibold text-sky-700 dark:text-sky-400">
                    <MessageSquareHeart className="w-3.5 h-3.5" />
                    <span>MediCare AI</span>
                  </div>
                )}
                <div className="whitespace-pre-wrap break-words">{msg.text}</div>
              </div>
            </div>
          );
        })}

        {busy && (
          <div className="flex justify-start">
            <div className="rounded-2xl px-4 py-3 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-sm inline-flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-sky-600 dark:text-sky-400" />
              <span>Thinking safely...</span>
            </div>
          </div>
        )}

        <div ref={endRef} />
      </div>

      {error && (
        <div
          role="alert"
          className="mt-3 p-3 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-200 text-xs font-medium shrink-0"
        >
          {error}
        </div>
      )}

      {/* Composer */}
      <form onSubmit={handleFormSubmit} className="mt-3 flex items-center gap-2 shrink-0">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Ask about medicine instructions, schedule tips, or wellness..."
          className="flex-1 min-h-[48px] px-4 rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500"
        />
        <button
          type="submit"
          disabled={busy || !draft.trim()}
          aria-label="Send message"
          className="min-h-[48px] min-w-[48px] px-4 rounded-2xl bg-sky-600 hover:bg-sky-700 text-white font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50 transition-colors"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
