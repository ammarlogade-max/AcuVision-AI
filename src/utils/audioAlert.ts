/**
 * AcuVision Loud Audio Alert & Ringtone Synthesizer Engine
 * 
 * Features:
 * 1. High-decibel, piercing multi-stage emergency alert siren with Dynamics Compressor boost.
 * 2. Full support for custom uploaded audio files (MP3, WAV, OGG, AAC) stored in localStorage.
 * 3. Preloaded loud presets: Ultra-Loud Industrial Siren, Piercing Strobe Klaxon, Bank Vault Multi-Tone.
 * 4. Master volume boost (up to 150%) and loop controls.
 */

export interface CustomRingtoneData {
  id: string;
  name: string;
  dataUrl: string; // base64 data URL
  size: number;
  duration?: number;
  uploadedAt: string;
}

const STORAGE_KEY_CUSTOM_RINGTONE = 'acuvision_custom_ringtone';
const STORAGE_KEY_ACTIVE_TONE = 'acuvision_active_ringtone_type';
const STORAGE_KEY_VOLUME = 'acuvision_alert_volume';
const STORAGE_KEY_MUTED = 'acuvision_alarm_muted';

// In-memory cache to guarantee audio dataUrl is instantly accessible without quota loss
let cachedCustomRingtone: CustomRingtoneData | null = null;

// Initialize cache from localStorage
try {
  const saved = localStorage.getItem(STORAGE_KEY_CUSTOM_RINGTONE);
  if (saved) {
    cachedCustomRingtone = JSON.parse(saved);
  }
} catch {}

// IndexedDB persistence for large audio files that exceed localStorage 5MB quota
const IDB_NAME = 'acuvision_audio_db';
const IDB_STORE = 'ringtones';

function openAudioDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      resolve(null);
      return;
    }
    const req = window.indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
}

// Preload from IndexedDB on startup
if (typeof window !== 'undefined') {
  openAudioDb().then((db) => {
    if (!db) return;
    const tx = db.transaction(IDB_STORE, 'readonly');
    const store = tx.objectStore(IDB_STORE);
    const getReq = store.get('custom_ringtone');
    getReq.onsuccess = () => {
      if (getReq.result && getReq.result.data) {
        cachedCustomRingtone = getReq.result.data;
      }
    };
  }).catch(() => {});
}

// Currently playing HTML Audio instances (for stopping)
let activeAudioElement: HTMLAudioElement | null = null;
let activeAudioContext: AudioContext | null = null;
let activePlayingTimer: ReturnType<typeof setTimeout> | null = null;
let isPlayingFlag = false;
let isMutedFlag = false;

try {
  isMutedFlag = localStorage.getItem(STORAGE_KEY_MUTED) === 'true';
} catch {}

export interface AlarmPlaybackState {
  isPlaying: boolean;
  isMuted: boolean;
}

type AlarmStateListener = (state: AlarmPlaybackState) => void;
const alarmStateListeners = new Set<AlarmStateListener>();

function emitAlarmState(): void {
  const snapshot: AlarmPlaybackState = {
    isPlaying: isPlayingFlag,
    isMuted: isMutedFlag,
  };
  alarmStateListeners.forEach((listener) => {
    try {
      listener(snapshot);
    } catch {}
  });
}

export function getAlarmState(): AlarmPlaybackState {
  return { isPlaying: isPlayingFlag, isMuted: isMutedFlag };
}

export function subscribeAlarmState(listener: AlarmStateListener): () => void {
  alarmStateListeners.add(listener);
  listener(getAlarmState());
  return () => {
    alarmStateListeners.delete(listener);
  };
}

export function isAlarmMuted(): boolean {
  return isMutedFlag;
}

export function setAlarmMuted(muted: boolean): void {
  isMutedFlag = muted;
  try {
    localStorage.setItem(STORAGE_KEY_MUTED, muted ? 'true' : 'false');
  } catch {}
  if (muted) {
    stopAllAlertSounds();
  } else {
    emitAlarmState();
  }
}

export function toggleAlarmMuted(): boolean {
  const next = !isMutedFlag;
  setAlarmMuted(next);
  return next;
}

function markAlarmPlaying(durationMs: number = 3000): void {
  if (activePlayingTimer) {
    clearTimeout(activePlayingTimer);
    activePlayingTimer = null;
  }
  isPlayingFlag = true;
  emitAlarmState();
  activePlayingTimer = setTimeout(() => {
    activePlayingTimer = null;
    if (isPlayingFlag) {
      isPlayingFlag = false;
      emitAlarmState();
    }
  }, durationMs);
}

/**
 * Generate a loud 16-bit PCM WAV audio clip as a base64 Data URL.
 * Produces an authentic, high-impact piercing dual-sweep alarm siren.
 */
export function generatePreloadedLoudAlarmWav(): string {
  const sampleRate = 22050;
  const duration = 2.0; // 2 seconds of piercing alarm
  const numSamples = Math.floor(sampleRate * duration);
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  // RIFF identifier
  const writeString = (offset: number, string: string) => {
    for (let i = 0; i < string.length; i++) {
      view.setUint8(offset + i, string.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true); // Subchunk1Size (16 for PCM)
  view.setUint16(20, 1, true); // AudioFormat (1 for PCM)
  view.setUint16(22, 1, true); // NumChannels (1 = mono)
  view.setUint32(24, sampleRate, true); // SampleRate
  view.setUint32(28, sampleRate * 2, true); // ByteRate
  view.setUint16(32, 2, true); // BlockAlign
  view.setUint16(34, 16, true); // BitsPerSample
  writeString(36, 'data');
  view.setUint32(40, numSamples * 2, true); // Subchunk2Size

  // Write samples: Piercing two-tone industrial security siren with FM warble
  let phase = 0;
  let phase2 = 0;
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    
    // 3 distinct alarm pulses within 2 seconds
    const cycleTime = t % 0.65;
    const pulseGate = cycleTime < 0.58 ? 1.0 : 0.0;
    
    // Sweeping frequency from 850 Hz to 1750 Hz
    const freqSweep = 850 + (1750 - 850) * (cycleTime / 0.58);
    // 16 Hz rapid warble
    const vibrato = Math.sin(2 * Math.PI * 16 * t) * 120;
    const currentFreq = Math.max(400, freqSweep + vibrato);

    phase += 2 * Math.PI * currentFreq / sampleRate;
    // Harmonic overtone at 1.5x frequency
    phase2 += 2 * Math.PI * (currentFreq * 1.5) / sampleRate;

    // Rich dual-waveform (saw-like blend + square harmonic)
    const wave1 = Math.sin(phase) * 0.6;
    const wave2 = (Math.sin(phase2) > 0 ? 0.35 : -0.35);
    const sub = Math.sin(phase * 0.5) * 0.2;

    // Saturated composite with pulse gate
    let sampleVal = (wave1 + wave2 + sub) * pulseGate * 0.95;
    // Soft limiter
    sampleVal = Math.max(-0.98, Math.min(0.98, sampleVal));

    const int16Val = Math.floor(sampleVal * 32767);
    view.setInt16(44 + i * 2, int16Val, true);
  }

  // Convert buffer to base64
  let binary = '';
  const bytes = new Uint8Array(buffer);
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `data:audio/wav;base64,${btoa(binary)}`;
}

/**
 * Retrieve saved custom uploaded ringtone from memory, localStorage or IndexedDB
 */
export function getCustomRingtone(): CustomRingtoneData | null {
  if (cachedCustomRingtone && cachedCustomRingtone.dataUrl) {
    return cachedCustomRingtone;
  }
  try {
    const saved = localStorage.getItem(STORAGE_KEY_CUSTOM_RINGTONE);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && parsed.dataUrl) {
        cachedCustomRingtone = parsed;
        return parsed;
      }
    }
  } catch {}
  return cachedCustomRingtone;
}

/**
 * Save custom ringtone to memory, localStorage and IndexedDB
 */
export function saveCustomRingtone(data: { name: string; dataUrl: string; size: number; duration?: number }): CustomRingtoneData {
  const item: CustomRingtoneData = {
    id: `ringtone-${Date.now()}`,
    name: data.name,
    dataUrl: data.dataUrl,
    size: data.size,
    duration: data.duration,
    uploadedAt: new Date().toISOString()
  };
  cachedCustomRingtone = item;
  setActiveRingtoneId('custom');

  // Try saving to localStorage
  try {
    localStorage.setItem(STORAGE_KEY_CUSTOM_RINGTONE, JSON.stringify(item));
  } catch {
    // If quota exceeded, save metadata without heavy dataUrl to localStorage
    try {
      localStorage.setItem(STORAGE_KEY_CUSTOM_RINGTONE, JSON.stringify({ ...item, dataUrl: '' }));
    } catch {}
  }

  // Persist full binary data in IndexedDB
  if (typeof window !== 'undefined') {
    openAudioDb().then((db) => {
      if (!db) return;
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put({ key: 'custom_ringtone', data: item });
    }).catch((err) => console.warn('Failed to store audio in IndexedDB:', err));
  }

  return item;
}

/**
 * Delete custom ringtone
 */
export function removeCustomRingtone(): void {
  cachedCustomRingtone = null;
  try {
    localStorage.removeItem(STORAGE_KEY_CUSTOM_RINGTONE);
    if (getActiveRingtoneId() === 'custom') {
      setActiveRingtoneId('loud_siren');
    }
    if (typeof window !== 'undefined') {
      openAudioDb().then((db) => {
        if (!db) return;
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).delete('custom_ringtone');
      }).catch(() => {});
    }
  } catch (err) {
    console.error(err);
  }
}

/**
 * Get active ringtone ID ('custom' | 'loud_siren' | 'strobe_klaxon' | 'bank_vault' | 'radar')
 * Default is 'custom' if user uploaded one, otherwise 'loud_siren'.
 */
export function getActiveRingtoneId(): string {
  try {
    const saved = localStorage.getItem(STORAGE_KEY_ACTIVE_TONE);
    if (saved) return saved;
    // If a custom ringtone was previously uploaded, default to it
    const custom = getCustomRingtone();
    if (custom && custom.dataUrl) return 'custom';
    return 'loud_siren';
  } catch {
    return 'loud_siren';
  }
}

/**
 * Set active ringtone ID
 */
export function setActiveRingtoneId(id: string): void {
  try {
    localStorage.setItem(STORAGE_KEY_ACTIVE_TONE, id);
  } catch (err) {
    console.error(err);
  }
}

/**
 * Get configured volume multiplier (0.2 to 1.5, default 1.0)
 */
export function getAlertVolume(): number {
  try {
    const saved = localStorage.getItem(STORAGE_KEY_VOLUME);
    if (saved) {
      const parsed = parseFloat(saved);
      if (!isNaN(parsed) && parsed >= 0.1 && parsed <= 2.0) return parsed;
    }
    return 1.0;
  } catch {
    return 1.0;
  }
}

/**
 * Set alert volume multiplier
 */
export function setAlertVolume(volume: number): void {
  try {
    localStorage.setItem(STORAGE_KEY_VOLUME, volume.toString());
  } catch (err) {
    console.error(err);
  }
}

/**
 * Stop any ongoing audio playback (sirens, uploaded audio, or synthetic tones)
 */
export function stopAllAlertSounds(): void {
  try {
    if (activePlayingTimer) {
      clearTimeout(activePlayingTimer);
      activePlayingTimer = null;
    }
    if (activeAudioElement) {
      activeAudioElement.pause();
      activeAudioElement.currentTime = 0;
      activeAudioElement = null;
    }
    if (activeAudioContext && activeAudioContext.state !== 'closed') {
      activeAudioContext.close().catch(() => {});
      activeAudioContext = null;
    }
  } catch (err) {
    console.warn('Error stopping alert sounds:', err);
  } finally {
    isPlayingFlag = false;
    emitAlarmState();
  }
}

/**
 * Primary Audio Trigger:
 * Plays the loud security alert ringtone or user's uploaded custom ringtone.
 * Respects global mute state unless forcePreview is true.
 */
export function playSecurityTone(type?: string, options?: { forcePreview?: boolean }): void {
  try {
    if (isMutedFlag && !options?.forcePreview) {
      return;
    }

    // Stop any previously playing siren so sounds don't overlap into noise
    stopAllAlertSounds();

    const activeId = getActiveRingtoneId();
    const volumeMultiplier = getAlertVolume();
    const custom = getCustomRingtone();

    // Priority Check: Should custom uploaded ringtone play?
    // If user has uploaded a custom ringtone and active ringtone is 'custom',
    // OR type is explicitly 'custom', OR generic alert was fired while custom is active:
    const isSpecificPreset = type && ['strobe_klaxon', 'bank_vault', 'radar', 'gentle', 'chime'].includes(type);
    const shouldUseCustom = custom && custom.dataUrl && (
      type === 'custom' ||
      activeId === 'custom' ||
      (!type && activeId === 'custom') ||
      (type === 'siren' && activeId === 'custom') ||
      (!isSpecificPreset && activeId === 'custom')
    );

    if (shouldUseCustom && custom && custom.dataUrl) {
      playAudioDataUrl(custom.dataUrl, volumeMultiplier);
      return;
    }

    const effectiveType = type || activeId;

    // High-decibel Web Audio API Synthesizer
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) {
      // Fallback to preloaded WAV audio element
      playAudioDataUrl(generatePreloadedLoudAlarmWav(), volumeMultiplier);
      return;
    }

    const ctx = new AudioContextClass();
    activeAudioContext = ctx;

    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;

    // Master Dynamics Compressor: Boosts RMS loudness while preventing digital distortion
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-12, now);
    compressor.knee.setValueAtTime(15, now);
    compressor.ratio.setValueAtTime(12, now);
    compressor.attack.setValueAtTime(0.003, now);
    compressor.release.setValueAtTime(0.2, now);

    const masterGain = ctx.createGain();
    // High-decibel output: 0.85 base gain scaled by user volume
    masterGain.gain.setValueAtTime(Math.min(1.0, 0.85 * volumeMultiplier), now);

    compressor.connect(masterGain);
    masterGain.connect(ctx.destination);

    if (effectiveType === 'strobe_klaxon') {
      markAlarmPlaying(1500);
      // High-Frequency Strobe Klaxon: 5 rapid pulsing bursts
      const burstCount = 5;
      const burstDuration = 0.22;
      const gap = 0.06;

      for (let i = 0; i < burstCount; i++) {
        const start = now + i * (burstDuration + gap);
        const osc = ctx.createOscillator();
        const burstGain = ctx.createGain();

        osc.type = 'square';
        osc.frequency.setValueAtTime(1400, start);
        osc.frequency.linearRampToValueAtTime(2200, start + burstDuration);

        burstGain.gain.setValueAtTime(0, start);
        burstGain.gain.linearRampToValueAtTime(0.8, start + 0.02);
        burstGain.gain.setValueAtTime(0.8, start + burstDuration - 0.02);
        burstGain.gain.linearRampToValueAtTime(0, start + burstDuration);

        osc.connect(burstGain);
        burstGain.connect(compressor);

        osc.start(start);
        osc.stop(start + burstDuration);
      }
    } else if (effectiveType === 'bank_vault') {
      markAlarmPlaying(1850);
      // Heavy Bank Vault Alarm: Alternating two-tone klaxon (650Hz / 950Hz)
      const steps = [
        { freq: 650, duration: 0.4 },
        { freq: 950, duration: 0.4 },
        { freq: 650, duration: 0.4 },
        { freq: 950, duration: 0.4 },
      ];
      let t = now;
      steps.forEach(({ freq, duration }) => {
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const stepGain = ctx.createGain();

        osc1.type = 'sawtooth';
        osc1.frequency.setValueAtTime(freq, t);

        osc2.type = 'square';
        osc2.frequency.setValueAtTime(freq * 1.5, t);

        stepGain.gain.setValueAtTime(0.7, t);
        stepGain.gain.linearRampToValueAtTime(0.01, t + duration);

        osc1.connect(stepGain);
        osc2.connect(stepGain);
        stepGain.connect(compressor);

        osc1.start(t);
        osc1.stop(t + duration);
        osc2.start(t);
        osc2.stop(t + duration);

        t += duration + 0.04;
      });
    } else if (effectiveType === 'radar') {
      markAlarmPlaying(800);
      // Modern High-Urgency Sonar Ping
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.connect(gain);
      gain.connect(compressor);

      osc.frequency.setValueAtTime(1600, now);
      osc.frequency.exponentialRampToValueAtTime(450, now + 0.7);

      gain.gain.setValueAtTime(0.8, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);

      osc.start(now);
      osc.stop(now + 0.7);
    } else if (effectiveType === 'gentle' || effectiveType === 'chime') {
      markAlarmPlaying(750);
      // Dual Door Chime
      [880, 1320].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.connect(gain);
        gain.connect(compressor);

        const startTime = now + i * 0.15;
        osc.frequency.setValueAtTime(freq, startTime);
        gain.gain.setValueAtTime(0.6, startTime);
        gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.5);

        osc.start(startTime);
        osc.stop(startTime + 0.5);
      });
    } else {
      markAlarmPlaying(2000);
      // DEFAULT: ULTRA-LOUD INDUSTRIAL EMERGENCY SIREN
      // 3 penetrating rising-warble pulses (850Hz to 1750Hz with 16Hz FM vibrato & square harmonics)
      const pulses = [
        { startOffset: 0.0, len: 0.52, fStart: 850, fEnd: 1650 },
        { startOffset: 0.58, len: 0.52, fStart: 950, fEnd: 1750 },
        { startOffset: 1.16, len: 0.75, fStart: 800, fEnd: 1950 }
      ];

      pulses.forEach(({ startOffset, len, fStart, fEnd }) => {
        const pStart = now + startOffset;
        const pEnd = pStart + len;

        // Primary sweeping sawtooth
        const oscSaw = ctx.createOscillator();
        oscSaw.type = 'sawtooth';
        oscSaw.frequency.setValueAtTime(fStart, pStart);
        oscSaw.frequency.linearRampToValueAtTime(fEnd, pEnd);

        // Secondary cutting square harmonic (1.5x frequency)
        const oscSq = ctx.createOscillator();
        oscSq.type = 'square';
        oscSq.frequency.setValueAtTime(fStart * 1.5, pStart);
        oscSq.frequency.linearRampToValueAtTime(fEnd * 1.5, pEnd);

        // 16Hz Rapid Vibrato / Warble LFO for piercing urgency
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.frequency.setValueAtTime(16, pStart);
        lfoGain.gain.setValueAtTime(120, pStart);
        lfo.connect(lfoGain);
        lfoGain.connect(oscSaw.frequency);
        lfoGain.connect(oscSq.frequency);

        // Pulse gain envelope with immediate sharp punch
        const pulseGain = ctx.createGain();
        pulseGain.gain.setValueAtTime(0, pStart);
        pulseGain.gain.linearRampToValueAtTime(0.85, pStart + 0.02);
        pulseGain.gain.setValueAtTime(0.85, pEnd - 0.05);
        pulseGain.gain.linearRampToValueAtTime(0.01, pEnd);

        oscSaw.connect(pulseGain);
        oscSq.connect(pulseGain);
        pulseGain.connect(compressor);

        lfo.start(pStart);
        lfo.stop(pEnd);
        oscSaw.start(pStart);
        oscSaw.stop(pEnd);
        oscSq.start(pStart);
        oscSq.stop(pEnd);
      });
    }
  } catch (err) {
    console.warn('Audio alert error or DOM autoplay restriction:', err);
    // Ultimate fallback to data URL playback
    try {
      playAudioDataUrl(generatePreloadedLoudAlarmWav(), getAlertVolume());
    } catch {}
  }
}

/**
 * Play audio from data URL or audio file with volume control
 */
function playAudioDataUrl(url: string, volume: number = 1.0): void {
  try {
    if (activeAudioElement) {
      activeAudioElement.pause();
      activeAudioElement.currentTime = 0;
      activeAudioElement = null;
    }

    const audio = new Audio();
    audio.src = url;
    audio.volume = Math.min(1.0, Math.max(0.0, volume));
    activeAudioElement = audio;
    audio.onended = () => {
      if (activeAudioElement === audio) {
        activeAudioElement = null;
        isPlayingFlag = false;
        emitAlarmState();
      }
    };
    markAlarmPlaying(15000);

    const playPromise = audio.play();
    if (playPromise !== undefined) {
      playPromise.catch((err) => {
        console.warn('Audio play restricted by browser policy, attempting Web Audio API decoding:', err);
        playViaWebAudio(url, volume);
      });
    }
  } catch (err) {
    console.error('Failed to play audio data url, falling back to Web Audio API:', err);
    playViaWebAudio(url, volume);
  }
}

/**
 * Web Audio API buffer fallback decoder for base64 audio data URLs
 */
function playViaWebAudio(dataUrl: string, volume: number = 1.0): void {
  try {
    if (!dataUrl || !dataUrl.startsWith('data:')) return;
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) return;

    const ctx = new AudioContextClass();
    activeAudioContext = ctx;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const base64Index = dataUrl.indexOf('base64,');
    if (base64Index === -1) return;
    const base64 = dataUrl.substring(base64Index + 7);
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }

    ctx.decodeAudioData(
      bytes.buffer.slice(0),
      (buffer) => {
        const source = ctx.createBufferSource();
        source.buffer = buffer;

        const gainNode = ctx.createGain();
        gainNode.gain.setValueAtTime(Math.min(1.0, volume), ctx.currentTime);

        source.connect(gainNode);
        gainNode.connect(ctx.destination);
        source.start(0);
      },
      (err) => {
        console.warn('Web Audio buffer decode failed:', err);
      }
    );
  } catch (e) {
    console.warn('playViaWebAudio error:', e);
  }
}
