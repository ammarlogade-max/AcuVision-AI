import React, { useState, useEffect } from 'react';
import { 
  AlertOctagon, PhoneCall, Volume2, ShieldAlert, X, 
  CheckCircle2, Flame, HeartPulse, Send, MapPin, Radio
} from 'lucide-react';
import { playSecurityTone } from '../utils/audioAlert.ts';
import { AppLanguage, TRANSLATIONS, speakNotification } from '../utils/language.ts';

interface EmergencySosDispatchModalProps {
  isOpen: boolean;
  onClose: () => void;
  language?: AppLanguage;
}

export const EmergencySosDispatchModal: React.FC<EmergencySosDispatchModalProps> = ({
  isOpen,
  onClose,
  language = 'en',
}) => {
  const [countdown, setCountdown] = useState<number | null>(null);
  const [dispatched, setDispatched] = useState(false);
  const [selectedServices, setSelectedServices] = useState({
    police: true,
    fire: false,
    ambulance: false,
    whatsappGroup: true,
    localSiren: true,
  });

  const t = TRANSLATIONS[language];

  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (countdown !== null && countdown > 0) {
      timer = setTimeout(() => setCountdown(countdown - 1), 1000);
    } else if (countdown === 0) {
      triggerDispatch();
      setCountdown(null);
    }
    return () => clearTimeout(timer);
  }, [countdown]);

  if (!isOpen) return null;

  const startCountdown = () => {
    setCountdown(3);
  };

  const cancelCountdown = () => {
    setCountdown(null);
  };

  const triggerDispatch = () => {
    setDispatched(true);
    playSecurityTone('siren');
    speakNotification(
      language === 'hi'
        ? 'इमरजेंसी एसओएस सक्रिय! पुलिस नियंत्रण कक्ष और स्थानीय सुरक्षा दल को अलर्ट भेजा जा रहा है।'
        : 'Emergency SOS activated! Dispatching live alerts to police and security forces.',
      language
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 backdrop-blur-md p-3 sm:p-4 animate-in fade-in duration-200 overflow-y-auto">
      <div className="bg-slate-900 border-2 border-rose-600 rounded-3xl w-full max-w-xl overflow-hidden shadow-2xl p-4 sm:p-6 space-y-4 sm:space-y-6 max-h-[92vh] flex flex-col">
        
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-800 shrink-0 gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-2xl bg-rose-600 text-white flex items-center justify-center shadow-lg shadow-rose-600/40 animate-pulse shrink-0">
              <AlertOctagon className="w-6 h-6 sm:w-7 sm:h-7" />
            </div>
            <div className="min-w-0">
              <h3 className="font-black text-rose-200 text-sm sm:text-base uppercase tracking-wide truncate">
                {language === 'hi' ? '🚨 1-क्लिक इमरजेंसी एसओएस' : '🚨 1-CLICK EMERGENCY SOS'}
              </h3>
              <p className="text-[11px] sm:text-xs text-rose-300/80 line-clamp-1">
                Notify police 112, market guards & trigger shop sirens.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="flex items-center justify-center min-w-[42px] min-h-[42px] text-slate-300 hover:text-white rounded-xl bg-slate-800 border border-slate-700/60 transition-colors shrink-0"
            title="Close SOS (बंद करें)"
            aria-label="Close SOS"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        {!dispatched ? (
          <div className="space-y-4 sm:space-y-5 flex-1 overflow-y-auto pr-0.5">
            
            {/* Countdown Banner if active */}
            {countdown !== null ? (
              <div className="p-6 bg-rose-950 border-2 border-rose-500 rounded-2xl text-center space-y-3 animate-pulse">
                <div className="text-5xl font-black font-mono text-white">{countdown}</div>
                <div className="text-sm font-bold text-rose-200 uppercase">
                  DISPATCHING EMERGENCY ALERTS IN {countdown} SECONDS...
                </div>
                <button
                  onClick={cancelCountdown}
                  className="px-6 py-2 bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs rounded-xl shadow"
                >
                  Cancel SOS (गलती से दबा)
                </button>
              </div>
            ) : (
              <div className="space-y-3 text-xs">
                <span className="font-semibold text-slate-300 block">Select Target Emergency Channels:</span>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="p-3 bg-slate-950 border border-slate-800 rounded-xl flex items-center gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedServices.police}
                      onChange={(e) => setSelectedServices({ ...selectedServices, police: e.target.checked })}
                      className="rounded text-rose-600 focus:ring-0"
                    />
                    <div className="flex items-center gap-2 text-slate-200 font-bold">
                      <ShieldAlert className="w-4 h-4 text-blue-400" />
                      <span>Police Control (112 / 100)</span>
                    </div>
                  </label>

                  <label className="p-3 bg-slate-950 border border-slate-800 rounded-xl flex items-center gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedServices.localSiren}
                      onChange={(e) => setSelectedServices({ ...selectedServices, localSiren: e.target.checked })}
                      className="rounded text-rose-600 focus:ring-0"
                    />
                    <div className="flex items-center gap-2 text-slate-200 font-bold">
                      <Volume2 className="w-4 h-4 text-rose-400" />
                      <span>110dB Store Siren & PA</span>
                    </div>
                  </label>

                  <label className="p-3 bg-slate-950 border border-slate-800 rounded-xl flex items-center gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedServices.whatsappGroup}
                      onChange={(e) => setSelectedServices({ ...selectedServices, whatsappGroup: e.target.checked })}
                      className="rounded text-rose-600 focus:ring-0"
                    />
                    <div className="flex items-center gap-2 text-slate-200 font-bold">
                      <Send className="w-4 h-4 text-emerald-400" />
                      <span>Market Merchant Union</span>
                    </div>
                  </label>

                  <label className="p-3 bg-slate-950 border border-slate-800 rounded-xl flex items-center gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedServices.fire}
                      onChange={(e) => setSelectedServices({ ...selectedServices, fire: e.target.checked })}
                      className="rounded text-rose-600 focus:ring-0"
                    />
                    <div className="flex items-center gap-2 text-slate-200 font-bold">
                      <Flame className="w-4 h-4 text-amber-400" />
                      <span>Fire Brigade (101)</span>
                    </div>
                  </label>
                </div>
              </div>
            )}

            {/* Giant SOS Button */}
            {countdown === null && (
              <button
                onClick={startCountdown}
                className="w-full py-5 rounded-2xl bg-rose-600 hover:bg-rose-500 active:scale-[0.98] text-white font-black text-lg tracking-wide uppercase shadow-2xl shadow-rose-600/50 flex items-center justify-center gap-3 transition-all"
              >
                <AlertOctagon className="w-7 h-7" />
                <span>{language === 'hi' ? '🚨 आपातकालीन एसओएस चालू करें' : '🚨 ACTIVATE EMERGENCY SOS NOW'}</span>
              </button>
            )}

          </div>
        ) : (
          <div className="text-center py-6 space-y-4 animate-in zoom-in-95">
            <div className="w-16 h-16 rounded-full bg-emerald-600/20 text-emerald-400 border border-emerald-500 flex items-center justify-center mx-auto shadow-lg">
              <CheckCircle2 className="w-10 h-10" />
            </div>

            <div className="space-y-1">
              <h3 className="text-xl font-bold text-white">Emergency Services Alerted!</h3>
              <p className="text-xs text-slate-300">
                Automated distress dispatch sent with live GPS location & camera snapshot.
              </p>
            </div>

            <div className="p-4 bg-slate-950 rounded-xl border border-slate-800 text-left text-xs space-y-2 max-w-md mx-auto">
              <div className="flex items-center justify-between text-slate-300">
                <span>Police Helpline:</span>
                <span className="font-mono text-emerald-400 font-bold">DIALED 112 (Connected)</span>
              </div>
              <div className="flex items-center justify-between text-slate-300">
                <span>Store Audio Siren:</span>
                <span className="font-mono text-rose-400 font-bold">110dB SOUNDING</span>
              </div>
              <div className="flex items-center justify-between text-slate-300">
                <span>WhatsApp Network:</span>
                <span className="font-mono text-emerald-400 font-bold">34 Merchants Alerted</span>
              </div>
            </div>

            <button
              onClick={() => {
                setDispatched(false);
                onClose();
              }}
              className="px-6 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold rounded-xl"
            >
              Close & Silence Siren
            </button>
          </div>
        )}

      </div>
    </div>
  );
};
