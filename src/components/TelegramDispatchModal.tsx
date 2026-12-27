import React, { useState, useEffect } from 'react';
import { Send, X, CheckCircle2, AlertCircle, Bot, ExternalLink } from 'lucide-react';
import { Alert } from '../types/index.ts';
import { apiFetchNotifications, apiTestTelegram, apiUpdateNotifications } from '../utils/api.ts';

interface TelegramDispatchModalProps {
  isOpen: boolean;
  onClose: () => void;
  sampleAlert?: Alert | null;
}

export const TelegramDispatchModal: React.FC<TelegramDispatchModalProps> = ({
  isOpen,
  onClose,
  sampleAlert,
}) => {
  const [botToken, setBotToken] = useState('');
  const [chatId, setChatId] = useState('');
  const [enabled, setEnabled] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    apiFetchNotifications()
      .then((n) => {
        if (n.telegramBotToken) setBotToken(n.telegramBotToken);
        if (n.telegramChatId) setChatId(n.telegramChatId);
        if (typeof n.telegramEnabled === 'boolean') setEnabled(n.telegramEnabled);
      })
      .catch(() => {});

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSaveAndTest = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setStatusMessage(null);
    try {
      await apiUpdateNotifications({
        telegramEnabled: enabled,
        telegramBotToken: botToken.trim(),
        telegramChatId: chatId.trim(),
      });
      await apiTestTelegram(botToken.trim(), chatId.trim());
      setStatusMessage({ type: 'ok', text: 'Saved and sent real test message to Telegram!' });
    } catch (err: any) {
      setStatusMessage({ type: 'err', text: err.message || 'Failed to verify Telegram configuration' });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="telegram-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-xs p-4"
    >
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-lg shadow-2xl overflow-hidden text-xs">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0d1320]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-sky-600/15 text-sky-600 dark:text-sky-400 flex items-center justify-center">
              <Bot className="w-4 h-4" />
            </div>
            <div>
              <h3 id="telegram-modal-title" className="text-sm font-bold text-slate-900 dark:text-white">
                Telegram Instant Alerts (Free)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Receive snapshot photos and threat summaries on Telegram at zero cost.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Telegram settings"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/60 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSaveAndTest} className="p-5 space-y-4">
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#090d16] border border-slate-200 dark:border-slate-800 space-y-1.5 text-[11px] text-slate-600 dark:text-slate-300">
            <div className="font-semibold text-slate-900 dark:text-slate-100">Quick 60-second setup:</div>
            <p>1. Open <strong>@BotFather</strong> on Telegram, send <code>/newbot</code>, and copy the Bot Token.</p>
            <p>2. Send any message to your new bot, or message <strong>@userinfobot</strong> to get your Chat ID.</p>
            <a
              href="https://t.me/BotFather"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 font-semibold hover:underline"
            >
              <span>Open @BotFather</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          {sampleAlert && (
            <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 text-[11px] text-blue-800 dark:text-blue-200">
              Future alerts like <strong>{sampleAlert.incidentType.replace(/_/g, ' ')}</strong> on{' '}
              <strong>{sampleAlert.cameraName}</strong> will include the captured JPEG snapshot automatically.
            </div>
          )}

          <div>
            <label htmlFor="tg-token" className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              Telegram Bot Token
            </label>
            <input
              id="tg-token"
              type="text"
              required
              value={botToken}
              onChange={(e) => setBotToken(e.target.value)}
              placeholder="123456789:ABCdefGHIjklMNOpqrsTUVwxyz"
              className="w-full px-3 py-2 rounded-lg font-mono bg-slate-50 dark:bg-[#090d16] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label htmlFor="tg-chat" className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              Telegram Chat ID (or Group ID)
            </label>
            <input
              id="tg-chat"
              type="text"
              required
              value={chatId}
              onChange={(e) => setChatId(e.target.value)}
              placeholder="e.g. 987654321 or -1001234567890"
              className="w-full px-3 py-2 rounded-lg font-mono bg-slate-50 dark:bg-[#090d16] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="rounded border-slate-400 text-blue-600 focus:ring-blue-600"
            />
            <span className="text-slate-700 dark:text-slate-300 font-medium">
              Enable automatic Telegram alerts on every incident
            </span>
          </label>

          {statusMessage && (
            <div
              role="status"
              className={`p-3 rounded-lg flex items-center gap-2 border ${
                statusMessage.type === 'ok'
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                  : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
              }`}
            >
              {statusMessage.type === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
              <span>{statusMessage.text}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold flex items-center gap-1.5 disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isSaving ? 'Sending...' : 'Save & Send Test'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
