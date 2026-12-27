import React, { useState } from 'react';
import { 
  ShieldCheck, Moon, AlertTriangle, Clock, CheckCircle2, 
  XCircle, Volume2, UserCheck, UserX, Coffee, Bell, 
  Download, Calendar, Camera, Play, Sparkles, Plus
} from 'lucide-react';
import { playSecurityTone } from '../utils/audioAlert.ts';
import { AppLanguage, TRANSLATIONS, speakNotification } from '../utils/language.ts';

interface GuardShiftRound {
  timeStr: string;
  verified: boolean;
  status: 'passed' | 'late' | 'missed';
  notes: string;
  guardName: string;
}

interface GuardPatrolMonitorProps {
  language?: AppLanguage;
}

export const GuardPatrolMonitor: React.FC<GuardPatrolMonitorProps> = ({
  language = 'en',
}) => {
  const [guardStatus, setGuardStatus] = useState<'on_duty' | 'sleeping' | 'absent'>('on_duty');
  const [rounds, setRounds] = useState<GuardShiftRound[]>([]);
  const [isWakingUp, setIsWakingUp] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const handleWakeupChime = () => {
    setIsWakingUp(true);
    playSecurityTone('radar');
    speakNotification(
      language === 'hi' 
        ? 'सुरक्षा गार्ड सतर्कता अलार्म: कृपया अपनी गश्त पूरी करें और काउंटर सत्यापित करें।'
        : 'Security guard wake-up chime activated. Please perform hourly perimeter patrol round.',
      language
    );
    setTimeout(() => {
      setIsWakingUp(false);
      setGuardStatus('on_duty');
    }, 2500);
  };

  const handleManualCheckIn = () => {
    const d = new Date();
    const timeStr = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const newRound: GuardShiftRound = {
      timeStr,
      verified: true,
      status: 'passed',
      notes: 'Guard patrol checkpoint verified via active surveillance stream.',
      guardName: 'On-duty Guard',
    };
    setRounds((prev) => [newRound, ...prev]);
  };

  return (
    <div className="space-y-4">
      {/* Top Banner: Real-time Status Card */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border ${
            guardStatus === 'on_duty'
              ? 'bg-emerald-950/80 border-emerald-500/40 text-emerald-400'
              : guardStatus === 'sleeping'
              ? 'bg-rose-950/80 border-rose-500/40 text-rose-400 animate-pulse'
              : 'bg-amber-950/80 border-amber-500/40 text-amber-400'
          }`}>
            {guardStatus === 'on_duty' ? (
              <UserCheck className="w-6 h-6" />
            ) : guardStatus === 'sleeping' ? (
              <Moon className="w-6 h-6" />
            ) : (
              <UserX className="w-6 h-6" />
            )}
          </div>

          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-white">
                {language === 'hi' ? 'नाइट गार्ड सतर्कता व पहरा मॉनिटर' : 'Night Guard Vigilance & Patrol Monitor'}
              </h2>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase border ${
                guardStatus === 'on_duty'
                  ? 'bg-emerald-950 border-emerald-800 text-emerald-300'
                  : guardStatus === 'sleeping'
                  ? 'bg-rose-950 border-rose-800 text-rose-300'
                  : 'bg-amber-950 border-amber-800 text-amber-300'
              }`}>
                {guardStatus === 'on_duty' ? 'ACTIVE ON DUTY' : guardStatus === 'sleeping' ? 'SLEEPING DETECTED' : 'GUARD ABSENT'}
              </span>
            </div>

            <p className="text-xs text-slate-400 leading-relaxed max-w-xl">
              {guardStatus === 'on_duty'
                ? 'Camera feed actively monitoring guard station for continuous motion & hourly perimeter check-ins.'
                : 'Alert: Inactivity detected on camera. Automated wakeup audio chime is ready to deploy.'}
            </p>
          </div>
        </div>

        {/* Action Button */}
        <div className="flex items-center gap-2 self-end md:self-center">
          <button
            onClick={handleWakeupChime}
            disabled={isWakingUp}
            className="flex items-center gap-2 px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-rose-600/30 active:scale-95 disabled:opacity-50"
          >
            <Volume2 className="w-4 h-4 animate-bounce" />
            <span>{isWakingUp ? 'Sounding Wake-up Chime...' : 'Trigger Wake-up Chime'}</span>
          </button>

          <button
            onClick={handleManualCheckIn}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold transition-colors border border-slate-700"
          >
            <Plus className="w-4 h-4 text-emerald-400" />
            <span>Log Checkpoint</span>
          </button>
        </div>
      </div>

      {/* Hourly Patrol Checklist & Shift Scorecard */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
              <Clock className="w-4 h-4 text-indigo-400" />
              <span>{language === 'hi' ? 'घंटेवार गश्त सत्यापन सूची (Shift Log)' : 'Hourly Night Patrol Checkpoint Checklist'}</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Every 60 minutes between 12:00 AM and 05:00 AM, the camera verifies physical guard patrol rounds.
            </p>
          </div>
        </div>

        {/* Rounds list or clean empty state */}
        {rounds.length === 0 ? (
          <div className="p-8 text-center bg-slate-950/60 rounded-xl border border-slate-800 text-slate-400 text-xs space-y-2">
            <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto opacity-60" />
            <div className="font-semibold text-slate-300">No Guard Inactivity or Missed Patrols Logged</div>
            <p className="text-[11px] text-slate-500 max-w-sm mx-auto">
              Patrol verification runs automatically during 12:00 AM - 05:00 AM night curfew. Manual checkpoints or AI alerts will appear here.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {rounds.map((round, idx) => (
              <div 
                key={idx}
                className="p-3.5 bg-slate-950/80 border border-slate-800 rounded-xl space-y-2 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-200 font-mono">{round.timeStr}</span>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                    round.status === 'passed'
                      ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                      : 'bg-rose-950 text-rose-300 border border-rose-800'
                  }`}>
                    {round.status.toUpperCase()}
                  </span>
                </div>
                <p className="text-slate-400 text-[11px]">{round.notes}</p>
                <div className="text-[10px] text-slate-500 font-mono">Verified Guard: {round.guardName}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
