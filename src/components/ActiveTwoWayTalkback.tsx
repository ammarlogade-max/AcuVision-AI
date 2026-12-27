import React, { useState } from 'react';
import { 
  Mic, MicOff, Volume2, ArrowUp, ArrowDown, ArrowLeft, ArrowRight, 
  ZoomIn, ZoomOut, Radio, AlertOctagon, CheckCircle2, Sliders, 
  Sparkles, ShieldAlert, PhoneCall, RefreshCw, Crosshair
} from 'lucide-react';
import { Camera } from '../types/index.ts';
import { playSecurityTone } from '../utils/audioAlert.ts';
import { AppLanguage, TRANSLATIONS, speakNotification } from '../utils/language.ts';
import { apiUrl } from '../utils/api.ts';

interface ActiveTwoWayTalkbackProps {
  cameras: Camera[];
  language?: AppLanguage;
}

export const ActiveTwoWayTalkback: React.FC<ActiveTwoWayTalkbackProps> = ({
  cameras,
  language = 'en',
}) => {
  const [activeCamId, setActiveCamId] = useState<string>(cameras[0]?.id || 'cam-01');
  const [isMicActive, setIsMicActive] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(1.0);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [activePreset, setActivePreset] = useState<string | null>(null);
  const [talkbackStatus, setTalkbackStatus] = useState<string>('Ready for broadcast');
  const [isBroadcastingDeterrent, setIsBroadcastingDeterrent] = useState(false);

  const t = TRANSLATIONS[language];
  const activeCamera = cameras.find((c) => c.id === activeCamId) || cameras[0];

  const presets = [
    { id: 'cash_drawer', name: 'Cash Drawer & Safe', x: 25, y: -15, zoom: 2.2 },
    { id: 'front_shutter', name: 'Front Glass Shutter', x: -30, y: 10, zoom: 1.5 },
    { id: 'back_alley', name: 'Rear Loading Bay', x: 40, y: 20, zoom: 1.8 },
    { id: 'wide_angle', name: 'Wide Overall View', x: 0, y: 0, zoom: 1.0 },
  ];

  const handleApplyPreset = (preset: typeof presets[0]) => {
    setActivePreset(preset.id);
    setPanOffset({ x: preset.x, y: preset.y });
    setZoomLevel(preset.zoom);
    setTalkbackStatus(`PTZ Preset: ${preset.name} applied`);
  };

  const handlePan = (dx: number, dy: number) => {
    setActivePreset(null);
    setPanOffset((prev) => ({
      x: Math.max(-50, Math.min(50, prev.x + dx)),
      y: Math.max(-50, Math.min(50, prev.y + dy)),
    }));
  };

  const handleZoom = (dz: number) => {
    setZoomLevel((prev) => Math.max(1.0, Math.min(4.0, parseFloat((prev + dz).toFixed(1)))));
  };

  const handleVoiceDeterrent = (type: 'intruder' | 'curfew' | 'police' | 'siren') => {
    setIsBroadcastingDeterrent(true);
    let message = '';

    if (type === 'intruder') {
      message = language === 'hi'
        ? 'चेतावनी! आप AcuVision AI की लाइव निगरानी में हैं। कृपया तुरंत पीछे हटें!'
        : 'Warning! You are under active AI camera surveillance. Step back immediately!';
      playSecurityTone('radar');
    } else if (type === 'curfew') {
      message = language === 'hi'
        ? 'दुकान बंद है! अनाधिकृत प्रवेश निषिद्ध है। परिसर तुरंत छोड़ें!'
        : 'Store is closed! Unauthorized trespassing detected. Vacate premises immediately!';
      playSecurityTone('siren');
    } else if (type === 'police') {
      message = language === 'hi'
        ? 'अलर्ट: स्थानीय पुलिस व सुरक्षा गार्ड को सूचित कर दिया गया है। वाहन आ रहा है!'
        : 'Security alert: Police and armed guards have been dispatched to this location!';
      playSecurityTone('siren');
    } else {
      message = language === 'hi' ? 'उच्च ध्वनि सायरन प्रसारित किया गया!' : 'High-decibel strobe siren activated!';
      playSecurityTone('siren');
    }

    setTalkbackStatus(`Broadcasting: "${message}"`);
    speakNotification(message, language);
    setTimeout(() => setIsBroadcastingDeterrent(false), 4500);
  };

  const toggleMic = () => {
    if (!isMicActive) {
      setIsMicActive(true);
      setTalkbackStatus('LIVE MIC ACTIVE: Speaking to camera speaker...');
      speakNotification(
        language === 'hi' ? 'लाइव माइक चालू है। बोलिए।' : 'Live talkback microphone active.',
        language
      );
    } else {
      setIsMicActive(false);
      setTalkbackStatus('Microphone closed.');
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-5 bg-gradient-to-r from-slate-900 via-indigo-950/40 to-slate-900 border border-slate-800 rounded-2xl">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-xl bg-indigo-600/30 border border-indigo-500/40 flex items-center justify-center text-indigo-400 shrink-0">
            <Radio className="w-6 h-6 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-slate-100">
                {language === 'hi' ? 'फेज 4: सक्रिय PTZ कैमरा व 2-वे वॉइस टॉकबैक' : 'Phase 4: Active Two-Way Talkback & PTZ Intercom'}
              </h2>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-indigo-950 text-indigo-300 border border-indigo-800">
                ACTIVE DEFENSE
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              {language === 'hi'
                ? 'कैमरा स्पीकर के जरिए चोरों को लाइव डांटें, सायरन बजाएं और कैमरे को घुमाकर ज़ूम करें।'
                : 'Directly address intruders through the camera speaker, broadcast AI voice warnings, and control PTZ Pan-Tilt-Zoom presets.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={toggleMic}
            className={`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-xl transition-all shadow-md ${
              isMicActive
                ? 'bg-rose-600 text-white animate-pulse shadow-rose-600/40'
                : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-indigo-600/30'
            }`}
          >
            {isMicActive ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            <span>{isMicActive ? (language === 'hi' ? 'माइक बंद करें' : 'Mute Mic') : (language === 'hi' ? 'माइक से लाइव बोलें' : 'Press to Talk Live')}</span>
          </button>
        </div>
      </div>

      {/* Main 2-Column Interface: Left = PTZ Viewport, Right = Controls & Deterrents */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left Column: Virtual PTZ Simulated Surveillance View */}
        <div className="lg:col-span-7 space-y-3">
          <div className="relative aspect-video bg-black rounded-2xl overflow-hidden border border-slate-800 shadow-xl group">
            
            {/* Camera View with Pan & Zoom Transform */}
            <div
              className="w-full h-full transition-transform duration-300 ease-out flex items-center justify-center bg-slate-950 relative"
              style={{
                transform: `scale(${zoomLevel}) translate(${panOffset.x}px, ${panOffset.y}px)`,
                transformOrigin: 'center center',
              }}
            >
              {activeCamera?.rtspUrl ? (
                <img
                  src={apiUrl(`/api/cameras/${activeCamera.id}/live-stream`)}
                  alt="PTZ View"
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    (e.target as HTMLElement).style.display = 'none';
                  }}
                />
              ) : null}
              <div className="text-center space-y-1.5 p-6 pointer-events-none z-10 text-slate-500">
                <Volume2 className="w-8 h-8 mx-auto text-indigo-400 opacity-70" />
                <span className="font-mono text-xs font-bold text-slate-300 block">TWO-WAY AUDIO TALKBACK ACTIVE</span>
                <p className="text-[11px] text-slate-500">Live mic audio broadcasts directly to camera 8Ω built-in speaker</p>
              </div>
            </div>

            {/* Live Status Watermark */}
            <div className="absolute top-3 left-3 flex items-center gap-2 bg-slate-950/85 backdrop-blur-md px-2.5 py-1 rounded border border-slate-800 text-[11px] font-mono text-slate-300">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
              <span className="text-emerald-400 font-bold">PTZ ONLINE</span>
              <span>·</span>
              <span>{activeCamera?.name}</span>
              <span>·</span>
              <span className="text-indigo-400 font-bold">{zoomLevel}x Zoom</span>
            </div>

            {/* Talkback Audio Waveform Indicator */}
            {(isMicActive || isBroadcastingDeterrent) && (
              <div className="absolute bottom-3 inset-x-3 bg-rose-950/90 border border-rose-600/80 rounded-xl px-4 py-2.5 flex items-center justify-between text-xs text-rose-200 animate-pulse">
                <div className="flex items-center gap-2">
                  <Volume2 className="w-4 h-4 text-rose-400" />
                  <span className="font-bold">{talkbackStatus}</span>
                </div>
                <span className="font-mono text-[10px] bg-rose-900 px-2 py-0.5 rounded font-black">
                  TRANSMITTING AUDIO
                </span>
              </div>
            )}

            {/* Virtual Target Reticle */}
            <div className="absolute inset-0 pointer-events-none flex items-center justify-center opacity-30">
              <Crosshair className="w-16 h-16 text-white" />
            </div>

          </div>

          {/* Quick PTZ Presets Bar */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
            <span className="text-slate-500 text-[11px] whitespace-nowrap">Guard Tour Presets:</span>
            {presets.map((preset) => (
              <button
                key={preset.id}
                onClick={() => handleApplyPreset(preset)}
                className={`px-3 py-1.5 rounded-lg border whitespace-nowrap transition-colors ${
                  activePreset === preset.id
                    ? 'bg-indigo-600 border-indigo-500 text-white font-bold shadow-xs'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                {preset.name}
              </button>
            ))}
          </div>
        </div>

        {/* Right Column: PTZ D-Pad Controller & Deterrent Intercom Soundboard */}
        <div className="lg:col-span-5 space-y-4">
          
          {/* PTZ D-Pad Navigation & Zoom Control */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                <Sliders className="w-4 h-4 text-indigo-400" />
                <span>{language === 'hi' ? 'PTZ कैमरा दिशा व ज़ूम नियंत्रण' : 'PTZ Direction & Zoom Controls'}</span>
              </h3>
              <button
                onClick={() => {
                  setPanOffset({ x: 0, y: 0 });
                  setZoomLevel(1.0);
                  setActivePreset('wide_angle');
                }}
                className="text-[11px] text-slate-400 hover:text-indigo-400 flex items-center gap-1"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Reset Center</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-4 items-center">
              
              {/* D-Pad Buttons */}
              <div className="flex flex-col items-center gap-1.5">
                <button
                  onClick={() => handlePan(0, 15)}
                  className="p-3 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-xl text-slate-200 active:scale-95 transition-all shadow-sm"
                  title="Tilt Up"
                >
                  <ArrowUp className="w-4 h-4" />
                </button>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => handlePan(15, 0)}
                    className="p-3 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-xl text-slate-200 active:scale-95 transition-all shadow-sm"
                    title="Pan Left"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <div className="w-8 h-8 rounded-full bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-[10px] font-mono text-indigo-300">
                    PTZ
                  </div>
                  <button
                    onClick={() => handlePan(-15, 0)}
                    className="p-3 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-xl text-slate-200 active:scale-95 transition-all shadow-sm"
                    title="Pan Right"
                  >
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
                <button
                  onClick={() => handlePan(0, -15)}
                  className="p-3 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-xl text-slate-200 active:scale-95 transition-all shadow-sm"
                  title="Tilt Down"
                >
                  <ArrowDown className="w-4 h-4" />
                </button>
              </div>

              {/* Zoom Controls */}
              <div className="space-y-3 p-3 bg-slate-950 rounded-xl border border-slate-800">
                <div className="text-center font-mono text-indigo-300 font-bold text-sm">
                  {zoomLevel}x Optical Zoom
                </div>
                <div className="flex items-center justify-center gap-2">
                  <button
                    onClick={() => handleZoom(-0.5)}
                    className="p-2.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-lg text-slate-200 transition-colors"
                    title="Zoom Out"
                  >
                    <ZoomOut className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleZoom(0.5)}
                    className="p-2.5 bg-indigo-600 hover:bg-indigo-500 rounded-lg text-white font-bold transition-colors shadow-sm"
                    title="Zoom In"
                  >
                    <ZoomIn className="w-4 h-4" />
                  </button>
                </div>
                <span className="text-[10px] text-slate-500 block text-center">4x Digital Enhancement</span>
              </div>

            </div>
          </div>

          {/* Active Deterrent Soundboard (Instant Audio Broadcast to Camera) */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
            <div>
              <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                <Volume2 className="w-4 h-4 text-rose-400" />
                <span>{language === 'hi' ? 'त्वरित ऑडियो चेतावनी व सायरन (चोर भगाएं)' : 'Instant Deterrent Voice Warnings (Scare Intruders)'}</span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Broadcast loud voice warnings through the CCTV camera speaker to halt crimes before they happen.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <button
                onClick={() => handleVoiceDeterrent('intruder')}
                disabled={isBroadcastingDeterrent}
                className="p-3 bg-slate-950 hover:bg-slate-850 border border-slate-800 hover:border-indigo-500 rounded-xl text-left text-xs space-y-1 transition-all active:scale-95"
              >
                <div className="font-bold text-slate-200 flex items-center gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5 text-indigo-400" />
                  <span>{language === 'hi' ? 'कैमरा निगरानी चेतावनी' : 'AI Surveillance Warning'}</span>
                </div>
                <p className="text-[10px] text-slate-400 leading-tight">
                  "You are under live surveillance. Step back!"
                </p>
              </button>

              <button
                onClick={() => handleVoiceDeterrent('curfew')}
                disabled={isBroadcastingDeterrent}
                className="p-3 bg-slate-950 hover:bg-slate-850 border border-slate-800 hover:border-amber-500 rounded-xl text-left text-xs space-y-1 transition-all active:scale-95"
              >
                <div className="font-bold text-slate-200 flex items-center gap-1.5">
                  <AlertOctagon className="w-3.5 h-3.5 text-amber-400" />
                  <span>{language === 'hi' ? 'दुकान बंद / कर्फ्यू आदेश' : 'Closed Store Trespass'}</span>
                </div>
                <p className="text-[10px] text-slate-400 leading-tight">
                  "Store is closed! Vacate premises immediately!"
                </p>
              </button>

              <button
                onClick={() => handleVoiceDeterrent('police')}
                disabled={isBroadcastingDeterrent}
                className="p-3 bg-slate-950 hover:bg-slate-850 border border-slate-800 hover:border-rose-500 rounded-xl text-left text-xs space-y-1 transition-all active:scale-95"
              >
                <div className="font-bold text-slate-200 flex items-center gap-1.5">
                  <PhoneCall className="w-3.5 h-3.5 text-rose-400" />
                  <span>{language === 'hi' ? 'पुलिस रवाना चेतावनी' : 'Police Dispatched Notice'}</span>
                </div>
                <p className="text-[10px] text-slate-400 leading-tight">
                  "Guards and police are en route to this shop!"
                </p>
              </button>

              <button
                onClick={() => handleVoiceDeterrent('siren')}
                disabled={isBroadcastingDeterrent}
                className="p-3 bg-rose-950/40 hover:bg-rose-900/50 border border-rose-800 rounded-xl text-left text-xs space-y-1 transition-all active:scale-95"
              >
                <div className="font-bold text-rose-200 flex items-center gap-1.5">
                  <Volume2 className="w-3.5 h-3.5 text-rose-400 animate-pulse" />
                  <span>{language === 'hi' ? '110dB आपातकालीन सायरन' : '110dB High Siren Burst'}</span>
                </div>
                <p className="text-[10px] text-rose-300 leading-tight">
                  Pulsing siren strobe to disorient burglars
                </p>
              </button>
            </div>
          </div>

        </div>

      </div>

    </div>
  );
};
