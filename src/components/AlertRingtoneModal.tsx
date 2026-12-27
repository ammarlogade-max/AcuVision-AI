import React, { useState, useEffect, useRef } from 'react';
import { 
  Volume2, VolumeX, Upload, Play, Square, Check, 
  Trash2, Bell, AlertTriangle, ShieldAlert, Sparkles, X, FileAudio
} from 'lucide-react';
import { 
  playSecurityTone, stopAllAlertSounds, getCustomRingtone, 
  saveCustomRingtone, removeCustomRingtone, getActiveRingtoneId, 
  setActiveRingtoneId, getAlertVolume, setAlertVolume,
  CustomRingtoneData, generatePreloadedLoudAlarmWav
} from '../utils/audioAlert.ts';
import { AppLanguage } from '../utils/language.ts';

interface AlertRingtoneModalProps {
  isOpen: boolean;
  onClose: () => void;
  language: AppLanguage;
  onRingtoneUpdated?: (activeId: string) => void;
}

export const AlertRingtoneModal: React.FC<AlertRingtoneModalProps> = ({
  isOpen,
  onClose,
  language,
  onRingtoneUpdated
}) => {
  const [activeToneId, setActiveToneId] = useState<string>(getActiveRingtoneId());
  const [customRingtone, setCustomRingtone] = useState<CustomRingtoneData | null>(getCustomRingtone());
  const [volume, setVolumeState] = useState<number>(getAlertVolume());
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playingToneId, setPlayingToneId] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setActiveToneId(getActiveRingtoneId());
      setCustomRingtone(getCustomRingtone());
      setVolumeState(getAlertVolume());
      setUploadError(null);
      setUploadSuccess(null);
    } else {
      stopAllAlertSounds();
      setIsPlaying(false);
      setPlayingToneId(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const presets = [
    {
      id: 'loud_siren',
      title: language === 'hi' ? '🚨 अत्यधिक तेज़ औद्योगिक सायरन (Ultra-Loud Siren)' : '🚨 Ultra-Loud Industrial Siren (Default)',
      desc: language === 'hi' ? '3-चरण उच्च-आवृत्ति आपातकालीन सायरन, बाज़ार व शोर वाले क्षेत्रों के लिए।' : 'Piercing 3-pulse emergency siren with dynamics boost (850Hz-1750Hz).',
      badge: language === 'hi' ? 'अनुशंसित (गंभीर खतरे)' : 'High Impact (Recommended)'
    },
    {
      id: 'strobe_klaxon',
      title: language === 'hi' ? '📢 हाई-डेसिबल स्ट्रोब क्लैक्सन (Strobe Klaxon)' : '📢 High-Decibel Strobe Klaxon',
      desc: language === 'hi' ? '5 तेज़ तीव्र पल्स, घुसपैठियों को तुरंत सतर्क करने हेतु।' : '5 rapid pulsing bursts (1400Hz-2200Hz) to startle intruders.',
      badge: language === 'hi' ? 'तेज़ चेतावनी' : 'Sharp Alert'
    },
    {
      id: 'bank_vault',
      title: language === 'hi' ? '⚡ बैंक वॉल्ट डुअल अलार्म (Bank Vault Alarm)' : '⚡ Bank Vault Dual Klaxon',
      desc: language === 'hi' ? 'यूरोपीय 2-टोन हेवी सिक्योरिटी अलार्म (650Hz / 950Hz)।' : 'Heavy two-tone oscillating security alarm for maximum presence.',
      badge: language === 'hi' ? 'भारी सुरक्षा' : 'High Urgency'
    },
    {
      id: 'radar',
      title: language === 'hi' ? '📡 सोनार रडार अलर्ट (High-Tech Radar)' : '📡 Modern Sonar Radar Ping',
      desc: language === 'hi' ? 'आधुनिक हाई-टेक सोनार स्वीप, मॉनिटरिंग रूम के लिए उपयुक्त।' : 'High-frequency descending sonar sweep for surveillance desks.',
      badge: language === 'hi' ? 'डिजिटल' : 'Digital'
    }
  ];

  const handleSelectRingtone = (id: string) => {
    setActiveToneId(id);
    setActiveRingtoneId(id);
    onRingtoneUpdated?.(id);
  };

  const handleTestPlay = (id: string) => {
    if (isPlaying && playingToneId === id) {
      stopAllAlertSounds();
      setIsPlaying(false);
      setPlayingToneId(null);
    } else {
      stopAllAlertSounds();
      setIsPlaying(true);
      setPlayingToneId(id);
      playSecurityTone(id, { forcePreview: true });

      // Auto reset playing indicator after 2.5s
      setTimeout(() => {
        setIsPlaying(false);
        setPlayingToneId(null);
      }, 2500);
    }
  };

  const handleVolumeChange = (newVal: number) => {
    setVolumeState(newVal);
    setAlertVolume(newVal);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadError(null);
    setUploadSuccess(null);

    // Limit to 4MB for localStorage safety
    if (file.size > 4.5 * 1024 * 1024) {
      setUploadError(
        language === 'hi' 
          ? 'फ़ाइल बहुत बड़ी है (अधिकतम 4.5 MB)। कृपया छोटी ऑडियो फ़ाइल चुनें।' 
          : 'File size exceeds 4.5 MB limit for local browser storage. Please select a shorter audio clip.'
      );
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      if (!dataUrl) return;

      const saved = saveCustomRingtone({
        name: file.name,
        dataUrl,
        size: file.size
      });

      setCustomRingtone(saved);
      setActiveToneId('custom');
      setActiveRingtoneId('custom');
      onRingtoneUpdated?.('custom');
      setUploadSuccess(
        language === 'hi'
          ? `सफलतापूर्वक अपलोड! "${file.name}" अब आपका प्राथमिक अलार्म रिंगटोन है।`
          : `Success! "${file.name}" is now saved and active as your loud alert ringtone.`
      );

      // Auto preview the uploaded sound immediately
      setTimeout(() => {
        handleTestPlay('custom');
      }, 200);
    };

    reader.onerror = () => {
      setUploadError(language === 'hi' ? 'ऑडियो फ़ाइल पढ़ने में त्रुटि हुई।' : 'Failed to read audio file.');
    };

    reader.readAsDataURL(file);
  };

  const handleRemoveCustom = () => {
    removeCustomRingtone();
    setCustomRingtone(null);
    setActiveToneId('loud_siren');
    setActiveRingtoneId('loud_siren');
    onRingtoneUpdated?.('loud_siren');
    setUploadSuccess(
      language === 'hi'
        ? 'कस्टम रिंगटोन हटा दिया गया। डिफ़ॉल्ट लाउड सायरन सक्रिय है।'
        : 'Custom ringtone removed. Reverted to Ultra-Loud Industrial Siren.'
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto shadow-2xl flex flex-col">
        
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between sticky top-0 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs z-10 gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/80 flex items-center justify-center text-rose-600 dark:text-rose-400 shrink-0">
              <Volume2 className="w-5 h-5 animate-pulse" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                {language === 'hi' ? 'अलर्ट रिंगटोन व सायरन सेटिंग्स' : 'Alert Ringtone & Loud Siren Settings'}
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
                {language === 'hi' 
                  ? 'दुकान की सुरक्षा के लिए उच्च-डेसिबल अलार्म रिंगटोन सेट करें' 
                  : 'Configure high-decibel intrusion ringtones or upload custom sound'}
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              stopAllAlertSounds();
              onClose();
            }}
            className="flex items-center justify-center min-w-[38px] min-h-[38px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-xl transition-colors shrink-0"
            title="Close"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-6">

          {/* Active Status Banner */}
          <div className="p-4 rounded-xl bg-gradient-to-r from-rose-50 to-amber-50 dark:from-rose-950/30 dark:to-amber-950/20 border border-rose-200/80 dark:border-rose-900/40 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping" />
                <span className="text-xs font-bold uppercase tracking-wider text-rose-700 dark:text-rose-400 font-mono">
                  {language === 'hi' ? 'सक्रिय अलार्म रिंगटोन' : 'Currently Active Alert Tone'}
                </span>
              </div>
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                {activeToneId === 'custom' && customRingtone 
                  ? `🎵 ${customRingtone.name}`
                  : presets.find(p => p.id === activeToneId)?.title || '🚨 Ultra-Loud Industrial Siren'}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {language === 'hi' ? 'सभी 4 कैमरों व कर्फ्यू अलर्ट पर स्वचालित रूप से बजता है।' : 'Plays instantly on all cameras for Curfew, Tripwire & Forced Entry triggers.'}
              </p>
            </div>

            <button
              onClick={() => handleTestPlay(activeToneId)}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-xs ${
                isPlaying
                  ? 'bg-rose-700 text-white ring-2 ring-rose-400 animate-pulse'
                  : 'bg-rose-600 hover:bg-rose-500 text-white'
              }`}
            >
              {isPlaying ? <Square className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
              <span>{isPlaying ? (language === 'hi' ? 'सायरन रोकें' : 'Stop Sound') : (language === 'hi' ? 'अभी टेस्ट करें' : 'Test Active Siren')}</span>
            </button>
          </div>

          {/* Feedback messages */}
          {uploadSuccess && (
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs rounded-xl flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{uploadSuccess}</span>
            </div>
          )}

          {uploadError && (
            <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300 text-xs rounded-xl flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{uploadError}</span>
            </div>
          )}

          {/* Section 1: Upload Custom Loud Ringtone */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Upload className="w-4 h-4 text-indigo-500" />
                  <span>{language === 'hi' ? 'कस्टम लाउड रिंगटोन अपलोड करें' : 'Upload Custom Loud Ringtone'}</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {language === 'hi' ? 'अपनी MP3 या WAV ऑडियो फ़ाइल चुनें (अधिकतम 4.5 MB)' : 'Select any MP3, WAV, or OGG audio file from your device'}
                </p>
              </div>
            </div>

            {/* Uploaded Card if exists */}
            {customRingtone ? (
              <div className={`p-4 rounded-xl border transition-all ${
                activeToneId === 'custom'
                  ? 'bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-400 dark:border-indigo-600 ring-1 ring-indigo-400'
                  : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700'
              }`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-indigo-100 dark:bg-indigo-900/60 text-indigo-600 dark:text-indigo-300 flex items-center justify-center">
                      <FileAudio className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-slate-900 dark:text-white truncate max-w-xs">
                          {customRingtone.name}
                        </span>
                        {activeToneId === 'custom' && (
                          <span className="text-[10px] font-mono font-bold bg-indigo-600 text-white px-2 py-0.5 rounded-full">
                            ACTIVE
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-2 font-mono">
                        <span>{(customRingtone.size / 1024).toFixed(1)} KB</span>
                        <span>·</span>
                        <span>Uploaded {new Date(customRingtone.uploadedAt).toLocaleDateString()}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleTestPlay('custom')}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 flex items-center gap-1.5 transition-colors"
                    >
                      {isPlaying && playingToneId === 'custom' ? (
                        <>
                          <Square className="w-3.5 h-3.5 fill-current text-rose-500" />
                          <span>Stop</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5 fill-current text-indigo-500" />
                          <span>Play</span>
                        </>
                      )}
                    </button>

                    {activeToneId !== 'custom' ? (
                      <button
                        onClick={() => handleSelectRingtone('custom')}
                        className="px-3 py-1.5 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white transition-colors"
                      >
                        {language === 'hi' ? 'सक्रिय करें' : 'Set as Active'}
                      </button>
                    ) : (
                      <span className="px-2.5 py-1 text-emerald-600 dark:text-emerald-400 text-xs font-bold flex items-center gap-1">
                        <Check className="w-3.5 h-3.5" />
                        {language === 'hi' ? 'सक्रिय' : 'Active'}
                      </span>
                    )}

                    <button
                      onClick={handleRemoveCustom}
                      title="Delete uploaded ringtone"
                      className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              /* Dropzone / Upload button */
              <div 
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-slate-200 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-600 rounded-2xl p-6 text-center cursor-pointer transition-all bg-slate-50/50 dark:bg-slate-900/50 hover:bg-indigo-50/20 dark:hover:bg-indigo-950/20 group"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="audio/*"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 mx-auto flex items-center justify-center mb-2 group-hover:scale-105 transition-transform">
                  <Upload className="w-6 h-6" />
                </div>
                <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
                  {language === 'hi' ? 'लाउड रिंगटोन फ़ाइल चुनें' : 'Click to Upload Loud Alert Ringtone'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  MP3, WAV, OGG, or M4A audio formats (Up to 4.5 MB)
                </p>
              </div>
            )}
          </div>

          {/* Section 2: Built-in High-Decibel Presets */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4 text-rose-500" />
              <span>{language === 'hi' ? 'अत्यधिक तेज़ सायरन प्रीसेट (High-Decibel Presets)' : 'High-Decibel Siren Presets'}</span>
            </h3>

            <div className="grid grid-cols-1 gap-2.5">
              {presets.map((preset) => {
                const isSelected = activeToneId === preset.id;
                const isItemPlaying = isPlaying && playingToneId === preset.id;

                return (
                  <div
                    key={preset.id}
                    className={`p-3.5 rounded-xl border transition-all flex flex-wrap items-center justify-between gap-3 ${
                      isSelected
                        ? 'bg-rose-50/60 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800 ring-1 ring-rose-400'
                        : 'bg-white dark:bg-slate-800/40 border-slate-200/90 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="space-y-0.5 max-w-md">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-slate-900 dark:text-white">
                          {preset.title}
                        </span>
                        <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          {preset.badge}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {preset.desc}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleTestPlay(preset.id)}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 flex items-center gap-1.5 transition-colors"
                      >
                        {isItemPlaying ? (
                          <>
                            <Square className="w-3.5 h-3.5 fill-current text-rose-500" />
                            <span>Stop</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-3.5 h-3.5 fill-current text-rose-600" />
                            <span>Test</span>
                          </>
                        )}
                      </button>

                      <button
                        onClick={() => handleSelectRingtone(preset.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                          isSelected
                            ? 'bg-rose-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-rose-50 hover:text-rose-600'
                        }`}
                      >
                        {isSelected ? (language === 'hi' ? 'सक्रिय' : 'Active') : (language === 'hi' ? 'चुनें' : 'Select')}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Section 3: Master Alert Volume & Booster */}
          <div className="p-4 bg-slate-50 dark:bg-slate-800/40 border border-slate-200/90 dark:border-slate-800 rounded-xl space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Volume2 className="w-4 h-4 text-indigo-500" />
                <span className="text-xs font-bold text-slate-900 dark:text-white uppercase font-mono">
                  {language === 'hi' ? 'मास्टर सायरन आवाज़ बूस्टर' : 'Master Siren Volume & Decibel Boost'}
                </span>
              </div>
              <span className="text-xs font-mono font-bold text-indigo-600 dark:text-indigo-400">
                {Math.round(volume * 100)}% {volume > 1.0 ? '(BOOSTED)' : ''}
              </span>
            </div>

            <div className="flex items-center gap-3">
              <span className="text-[11px] text-slate-400 font-mono">50%</span>
              <input
                type="range"
                min="0.5"
                max="1.5"
                step="0.05"
                value={volume}
                onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
                className="w-full accent-indigo-600 cursor-pointer"
              />
              <span className="text-[11px] text-rose-500 font-mono font-bold">150%</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {language === 'hi' 
                ? 'शोरगुल वाले बाज़ारों व दुकानों के लिए 150% बूस्टेड आवाज़ डायनेमिक्स कंप्रेसर के साथ बिना फटे तेज़ बजती है।' 
                : 'Up to 150% volume uses dynamics compression to maximize loudness without speaker clipping distortion.'}
            </p>
          </div>

        </div>

        {/* Footer */}
        <div className="p-3 sm:p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex flex-col sm:flex-row items-center justify-between gap-2.5 rounded-b-2xl">
          <div className="text-[11px] text-slate-500 flex items-center gap-1.5 self-start sm:self-auto">
            <Sparkles className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
            <span>{language === 'hi' ? 'परिवर्तन स्वतः सहेज लिए गए हैं' : 'All ringtone changes saved permanently to your device'}</span>
          </div>

          <button
            onClick={() => {
              stopAllAlertSounds();
              onClose();
            }}
            className="w-full sm:w-auto px-5 py-2.5 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-xl text-xs font-bold hover:bg-slate-800 dark:hover:bg-slate-200 transition-colors min-h-[44px] flex items-center justify-center"
          >
            {language === 'hi' ? 'पूर्ण (Done)' : 'Done'}
          </button>
        </div>

      </div>
    </div>
  );
};
