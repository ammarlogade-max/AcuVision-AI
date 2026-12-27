import React, { useState, useEffect } from 'react';
import { AlertOctagon, PhoneCall, X, CheckCircle2, Send, AlertCircle } from 'lucide-react';
import { playSecurityTone } from '../utils/audioAlert.ts';
import { AppLanguage } from '../utils/language.ts';
import { apiBroadcastEmergencySos } from '../utils/api.ts';
import { Alert } from '../types/index.ts';

interface EmergencySosDispatchModalProps {
  isOpen: boolean;
  onClose: () => void;
  siteId?: string;
  onSosTriggered?: (alert: Alert) => void;
  language?: AppLanguage;
}

export const EmergencySosDispatchModal: React.FC<EmergencySosDispatchModalProps> = ({
  isOpen,
  onClose,
  siteId = 'site-01',
  onSosTriggered,
  language = 'en',
}) => {
  const [countdown, setCountdown] = useState<number | null>(null);
  const [dispatched, setDispatched] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [channels, setChannels] = useState({
    telegram: true,
    webPush: true,
    localSiren: true,
  });

  useEffect(() => {
    if (!isOpen) {
      setCountdown(null);
      setDispatched(false);
      setErrorMsg(null);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (countdown === null) return;
    if (countdown > 0) {
      const timer = setTimeout(() => setCountdown(countdown - 1), 1000);
      return () => clearTimeout(timer);
    }
    void triggerDispatch();
    setCountdown(null);
  }, [countdown]);

  if (!isOpen) return null;

  const triggerDispatch = async () => {
    setIsSending(true);
    setErrorMsg(null);
    if (channels.localSiren) {
      playSecurityTone('siren');
    }
    try {
      const res = await apiBroadcastEmergencySos(siteId, channels);
      if (res?.alert && onSosTriggered) {
        onSosTriggered(res.alert);
      }
      setDispatched(true);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to record SOS on backend.');
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sos-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-xs p-4"
    >
      <div className="bg-white dark:bg-[#111827] border-2 border-rose-600 rounded-xl w-full max-w-lg overflow-hidden shadow-2xl p-5 space-y-5 text-xs">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-rose-600 text-white flex items-center justify-center shrink-0">
              <AlertOctagon className="w-6 h-6" />
            </div>
            <div>
              <h3 id="sos-dialog-title" className="font-bold text-slate-900 dark:text-white text-sm">
                {language === 'hi' ? 'इमरजेंसी SOS अलर्ट' : 'Emergency SOS Alert'}
              </h3>
              <p className="text-slate-500 dark:text-slate-400 text-[11px]">
                Logs critical SOS incident, sounds siren, and notifies Telegram & Push subscribers.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close SOS dialog"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {errorMsg && (
          <div role="alert" className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {!dispatched ? (
          <div className="space-y-4">
            {countdown !== null ? (
              <div className="p-6 bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-700 rounded-xl text-center space-y-3">
                <div className="text-4xl font-bold font-mono text-rose-600 dark:text-rose-300">{countdown}</div>
                <p className="font-semibold text-rose-800 dark:text-rose-200">
                  Triggering SOS alert in {countdown} seconds...
                </p>
                <button
                  type="button"
                  onClick={() => setCountdown(null)}
                  className="px-4 py-2 bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-white font-semibold rounded-lg"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  <label className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090d16] flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={channels.telegram}
                      onChange={(e) => setChannels({ ...channels, telegram: e.target.checked })}
                    />
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      Dispatch Telegram Bot emergency broadcast
                    </span>
                  </label>
                  <label className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090d16] flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={channels.webPush}
                      onChange={(e) => setChannels({ ...channels, webPush: e.target.checked })}
                    />
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      Send Web Push alert to subscribed staff browsers
                    </span>
                  </label>
                  <label className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090d16] flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={channels.localSiren}
                      onChange={(e) => setChannels({ ...channels, localSiren: e.target.checked })}
                    />
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      Sound device siren alarm immediately
                    </span>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={isSending}
                    onClick={() => setCountdown(3)}
                    className="py-3 px-4 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold flex items-center justify-center gap-2"
                  >
                    <Send className="w-4 h-4" />
                    <span>{isSending ? 'Dispatching...' : 'Trigger SOS Alert'}</span>
                  </button>
                  <a
                    href="tel:112"
                    className="py-3 px-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#090d16] hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-900 dark:text-white font-bold flex items-center justify-center gap-2"
                  >
                    <PhoneCall className="w-4 h-4 text-rose-500" />
                    <span>Dial 112 Emergency</span>
                  </a>
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="p-5 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-xl text-center space-y-3">
            <CheckCircle2 className="w-10 h-10 text-emerald-600 dark:text-emerald-400 mx-auto" />
            <div className="text-sm font-bold text-slate-900 dark:text-white">SOS Incident Recorded & Dispatched</div>
            <p className="text-slate-600 dark:text-slate-300">
              Logged to your Incident Feed, audit trail, and configured Telegram / Web Push channels. If you need police dispatch, tap Dial 112 above.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 bg-slate-900 dark:bg-slate-800 text-white font-semibold rounded-lg"
            >
              Done
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
