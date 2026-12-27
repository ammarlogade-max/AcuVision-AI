import React, { useState } from 'react';
import { 
  Activity, HardDrive, AlertOctagon, CheckCircle2, AlertTriangle, 
  RotateCcw, Sliders, ShieldAlert, Wifi, EyeOff, Sparkles, Volume2
} from 'lucide-react';
import { Camera } from '../types/index.ts';
import { playSecurityTone } from '../utils/audioAlert.ts';
import { AppLanguage, TRANSLATIONS, speakNotification } from '../utils/language.ts';

interface CameraDiagnosticState {
  cameraId: string;
  lensClarityPercent: number; // 100 = crystal clear, <40 = spray paint / cardboard
  isOccluded: boolean;
  dvrHddUsedGb: number;
  dvrHddTotalGb: number;
  daysRemaining: number;
  packetLossPercent: number;
  bitrateKbps: number;
  framerateFps: number;
}

interface CameraHealthDiagnosticsProps {
  cameras: Camera[];
  language?: AppLanguage;
}

export const CameraHealthDiagnostics: React.FC<CameraHealthDiagnosticsProps> = ({
  cameras,
  language = 'en',
}) => {
  const [diagnostics, setDiagnostics] = useState<Record<string, CameraDiagnosticState>>({
    'cam-01': {
      cameraId: 'cam-01',
      lensClarityPercent: 96,
      isOccluded: false,
      dvrHddUsedGb: 812,
      dvrHddTotalGb: 1000,
      daysRemaining: 6.4,
      packetLossPercent: 0.1,
      bitrateKbps: 512,
      framerateFps: 4,
    },
    'cam-02': {
      cameraId: 'cam-02',
      lensClarityPercent: 92,
      isOccluded: false,
      dvrHddUsedGb: 812,
      dvrHddTotalGb: 1000,
      daysRemaining: 6.4,
      packetLossPercent: 0.4,
      bitrateKbps: 480,
      framerateFps: 4,
    },
    'cam-03': {
      cameraId: 'cam-03',
      lensClarityPercent: 32, // Tampered!
      isOccluded: true,
      dvrHddUsedGb: 812,
      dvrHddTotalGb: 1000,
      daysRemaining: 6.4,
      packetLossPercent: 1.8,
      bitrateKbps: 120,
      framerateFps: 3,
    },
    'cam-04': {
      cameraId: 'cam-04',
      lensClarityPercent: 98,
      isOccluded: false,
      dvrHddUsedGb: 812,
      dvrHddTotalGb: 1000,
      daysRemaining: 6.4,
      packetLossPercent: 0.0,
      bitrateKbps: 520,
      framerateFps: 4,
    },
  });

  const [activeCamId, setActiveCamId] = useState<string>('cam-03');
  const t = TRANSLATIONS[language];

  const activeDiag = diagnostics[activeCamId] || diagnostics['cam-01'];
  const activeCamera = cameras.find((c) => c.id === activeCamId) || cameras[0];

  const simulateTampering = (camId: string) => {
    setDiagnostics((prev) => ({
      ...prev,
      [camId]: {
        ...prev[camId],
        lensClarityPercent: 24,
        isOccluded: true,
        bitrateKbps: 80,
      }
    }));
    playSecurityTone('siren');
    speakNotification(
      language === 'hi'
        ? `चेतावनी: कैमरा 3 के लेंस को ढक दिया गया है या स्प्रे किया गया है! कृपया तुरंत चेक करें।`
        : `Security Alert: Camera 3 lens occlusion or spray-paint tampering detected!`,
      language
    );
  };

  const clearTampering = (camId: string) => {
    setDiagnostics((prev) => ({
      ...prev,
      [camId]: {
        ...prev[camId],
        lensClarityPercent: 95,
        isOccluded: false,
        bitrateKbps: 512,
      }
    }));
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-5 bg-gradient-to-r from-slate-900 via-rose-950/20 to-slate-900 border border-slate-800 rounded-2xl">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-xl bg-rose-600/20 border border-rose-500/30 flex items-center justify-center text-rose-400 shrink-0">
            <AlertOctagon className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-slate-100">
                {language === 'hi' ? 'फेज 3: कैमरा टेम्परिंग व DVR हार्ड डिस्क स्वास्थ्य' : 'Phase 3: Camera Tampering & DVR Health Diagnostics'}
              </h2>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-rose-950 text-rose-300 border border-rose-800">
                SELF-HEALING HARDWARE
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              {language === 'hi'
                ? 'कैमरा लेंस पर स्प्रे पेंट, कपड़ा डालने, तार कटने या DVR हार्ड ड्राइव भरने की स्वचालित जांच।'
                : 'Defends against spray-paint occlusion, defocused lenses, cut cables, and DVR hard disk capacity exhaustion.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {activeDiag.isOccluded ? (
            <button
              onClick={() => clearTampering(activeCamId)}
              className="px-4 py-2 text-xs font-bold rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white transition-colors shadow"
            >
              Reset / Lens Cleaned
            </button>
          ) : (
            <button
              onClick={() => simulateTampering(activeCamId)}
              className="px-4 py-2 text-xs font-bold rounded-xl bg-rose-600 hover:bg-rose-500 text-white transition-colors shadow-md shadow-rose-600/30"
            >
              Test Spray Tamper Alert
            </button>
          )}
        </div>
      </div>

      {/* 4 Camera Channel Selector Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {cameras.map((cam) => {
          const diag = diagnostics[cam.id] || diagnostics['cam-01'];
          const isSelected = cam.id === activeCamId;

          return (
            <div
              key={cam.id}
              onClick={() => setActiveCamId(cam.id)}
              className={`p-4 rounded-xl border text-xs cursor-pointer transition-all ${
                isSelected
                  ? 'bg-slate-900 border-indigo-500 shadow-md ring-1 ring-indigo-500'
                  : 'bg-slate-900/60 hover:bg-slate-850 border-slate-800'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="font-bold text-slate-100">{cam.name}</span>
                {diag.isOccluded ? (
                  <span className="px-1.5 py-0.2 rounded font-mono font-bold text-[10px] bg-rose-950 text-rose-300 border border-rose-800 animate-pulse">
                    OCCLUDED
                  </span>
                ) : (
                  <span className="px-1.5 py-0.2 rounded font-mono font-bold text-[10px] bg-emerald-950 text-emerald-300 border border-emerald-800">
                    CLEAN
                  </span>
                )}
              </div>

              <div className="space-y-1.5 text-[11px] text-slate-400">
                <div className="flex items-center justify-between">
                  <span>Lens Clarity:</span>
                  <span className={`font-mono font-bold ${diag.lensClarityPercent > 80 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {diag.lensClarityPercent}%
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Network Ping:</span>
                  <span className="font-mono text-slate-300">
                    {diag.packetLossPercent === 0 ? '0% drop' : `${diag.packetLossPercent}% drop`}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>RTSP Bitrate:</span>
                  <span className="font-mono text-slate-300">{diag.bitrateKbps} kbps</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Selected Camera Deep Diagnostics & DVR Storage Telemetry */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800">
          <div>
            <h3 className="text-base font-bold text-slate-100 flex items-center gap-2">
              <Activity className="w-5 h-5 text-indigo-400" />
              <span>Diagnostic Telemetry: {activeCamera?.name}</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Live hardware diagnostics streamed from edge agent: {activeCamera?.brand.toUpperCase()} on {activeCamera?.ipAddress}:554
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-lg text-xs font-mono font-bold bg-slate-950 border border-slate-800 text-slate-300">
              Sub-stream: 4 FPS (₹0 Bandwidth)
            </span>
          </div>
        </div>

        {/* Big Alert Notice if Occluded */}
        {activeDiag.isOccluded && (
          <div className="p-4 rounded-xl bg-rose-950/60 border-2 border-rose-600 text-rose-200 flex items-center justify-between gap-3 animate-in fade-in">
            <div className="flex items-center gap-3">
              <EyeOff className="w-7 h-7 text-rose-400 shrink-0" />
              <div>
                <h4 className="font-bold text-sm text-white">
                  {language === 'hi' ? '🚨 चेतावनी: कैमरा लेंस ढक दिया गया है!' : '🚨 TAMPERING ALERT: Camera Lens Obstructed!'}
                </h4>
                <p className="text-xs text-rose-300/90 mt-0.5">
                  Visual contrast dropped to {activeDiag.lensClarityPercent}%. Spray-paint, cardboard, or dust obstruction detected on front dome.
                </p>
              </div>
            </div>

            <button
              onClick={() => clearTampering(activeCamId)}
              className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs whitespace-nowrap shadow"
            >
              Mark Cleaned
            </button>
          </div>
        )}

        {/* DVR HDD Capacity Progress Bar */}
        <div className="p-4 bg-slate-950 rounded-xl border border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-200 flex items-center gap-2">
              <HardDrive className="w-4 h-4 text-indigo-400" />
              DVR Hard Disk Drive Storage Telemetry
            </span>
            <span className="font-mono text-emerald-400 font-bold">
              {activeDiag.daysRemaining} Days of Recording Remaining
            </span>
          </div>

          <div className="w-full bg-slate-800 h-3 rounded-full overflow-hidden">
            <div 
              className="bg-indigo-500 h-full rounded-full transition-all duration-500"
              style={{ width: `${(activeDiag.dvrHddUsedGb / activeDiag.dvrHddTotalGb) * 100}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>Used: <strong>{activeDiag.dvrHddUsedGb} GB</strong> / {activeDiag.dvrHddTotalGb} GB (81.2%)</span>
            <span>Auto-Overwrite Policy: Circular FIFO (Delete oldest footage automatically)</span>
          </div>
        </div>

      </div>

    </div>
  );
};
