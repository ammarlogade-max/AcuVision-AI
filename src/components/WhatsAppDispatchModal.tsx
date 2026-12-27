import React, { useState } from 'react';
import { 
  X, MessageSquare, Send, CheckCircle2, ShieldAlert, 
  Smartphone, Webhook, BellRing, ExternalLink, Flame 
} from 'lucide-react';
import { Alert } from '../types/index.ts';

interface WhatsAppDispatchModalProps {
  onClose: () => void;
  latestAlert?: Alert;
}

export const WhatsAppDispatchModal: React.FC<WhatsAppDispatchModalProps> = ({
  onClose,
  latestAlert,
}) => {
  const [ownerPhone, setOwnerPhone] = useState('+91 98201 44821');
  const [guardPhone, setGuardPhone] = useState('+91 97654 32109');
  const [webhookUrl, setWebhookUrl] = useState('https://api.telegram.org/botXYZ/sendMessage');
  const [isDispatching, setIsDispatching] = useState(false);
  const [dispatchStatus, setDispatchStatus] = useState<string | null>(null);

  const sampleMessage = `🚨 *ACUVISION AI CRITICAL SECURITY ALERT* 🚨
📍 *Location:* Sharma Electronics & Goods
📷 *Camera:* CAM 01 - Cashier Desk (HIKVISION)
⚠️ *Incident:* ${latestAlert ? latestAlert.incidentType.toUpperCase() : 'VIOLENT ALTERCATION DETECTED'}
⏰ *Time:* Just now (11:24 PM)
🔍 *AI Finding:* ${latestAlert ? latestAlert.summary : 'Chaotic physical struggle and aggressive velocity detected between 2 individuals.'}
👮 *Protocol:* Review snapshot & verify premises.
🔗 *Live Stream:* https://acuvision.ai/site/sharma-store`;

  const handleSendTestDispatch = () => {
    setIsDispatching(true);
    setDispatchStatus(null);
    setTimeout(() => {
      setIsDispatching(false);
      setDispatchStatus('WhatsApp Alert Dispatched Successfully to ' + ownerPhone + ' with Snapshot Photo Attachment!');
    }, 1000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm overflow-y-auto animate-in fade-in duration-200">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-xl w-full p-4 sm:p-6 space-y-4 sm:space-y-5 shadow-2xl text-xs text-slate-200 max-h-[92vh] overflow-y-auto">
        
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-3 gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 bg-emerald-600/20 text-emerald-400 rounded-xl border border-emerald-500/30 shrink-0">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-slate-100 text-sm truncate">
                WhatsApp Incident Dispatch
              </h3>
              <p className="text-[11px] text-slate-400 line-clamp-1">
                Instant delivery of high-contrast incident alerts & snapshots to WhatsApp
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="flex items-center justify-center min-w-[38px] min-h-[38px] text-slate-300 hover:text-white rounded-xl bg-slate-800 border border-slate-700/60 transition-colors shrink-0"
            title="Close"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* WhatsApp Preview Card */}
        <div className="space-y-2">
          <span className="font-semibold text-slate-300 block">Live WhatsApp Message Payload Preview:</span>
          <div className="p-4 bg-emerald-950/40 border border-emerald-800/60 rounded-xl space-y-2 font-mono text-[11px] text-slate-200">
            <pre className="whitespace-pre-wrap leading-relaxed font-sans">{sampleMessage}</pre>
          </div>
        </div>

        {/* Phone Number Inputs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="font-semibold text-slate-300 block mb-1">Primary Owner WhatsApp (+91)</label>
            <input
              type="text"
              value={ownerPhone}
              onChange={(e) => setOwnerPhone(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-emerald-500"
            />
          </div>
          <div>
            <label className="font-semibold text-slate-300 block mb-1">On-Duty Guard / Manager Mobile</label>
            <input
              type="text"
              value={guardPhone}
              onChange={(e) => setGuardPhone(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-emerald-500"
            />
          </div>
        </div>

        {/* Custom Webhook URL */}
        <div>
          <label className="font-semibold text-slate-300 block mb-1 flex items-center gap-1.5">
            <Webhook className="w-3.5 h-3.5 text-indigo-400" />
            <span>Emergency HTTP Webhook (Telegram Bot, Discord, or Home Assistant)</span>
          </label>
          <input
            type="text"
            value={webhookUrl}
            onChange={(e) => setWebhookUrl(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 font-mono text-[11px] focus:outline-none focus:border-indigo-500"
          />
        </div>

        {/* Dispatch Result Feedback */}
        {dispatchStatus && (
          <div className="p-3 bg-emerald-950/80 border border-emerald-700 text-emerald-200 rounded-xl flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="font-medium text-[11px]">{dispatchStatus}</span>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-2 pt-2 border-t border-slate-800">
          <button
            onClick={onClose}
            className="w-full sm:w-auto px-4 py-2.5 text-slate-400 hover:text-slate-200 font-semibold text-center"
          >
            Cancel
          </button>
          <button
            onClick={handleSendTestDispatch}
            disabled={isDispatching}
            className="w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-2.5 font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-xl transition-colors shadow-sm disabled:opacity-50 min-h-[44px]"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{isDispatching ? 'Transmitting Alert...' : 'Send Test WhatsApp Dispatch'}</span>
          </button>
        </div>

      </div>
    </div>
  );
};
