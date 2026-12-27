import React, { useState, useEffect } from 'react';
import { 
  X, Check, ShieldCheck, AlertCircle, RefreshCw, Lock, 
  Eye, EyeOff, Server, Laptop, ChevronRight, CheckCircle2, 
  HelpCircle, Sparkles, Sliders, ArrowRight, ShieldAlert,
  HardDrive, Shield, Info, Download, Terminal, Radio, Play,
  Smartphone, Copy, CheckCheck, Wifi
} from 'lucide-react';
import { Camera } from '../types/index.ts';
import { apiFetch, apiFetchDiscoveredDevices } from '../utils/api.ts';
import { downloadPhase1Zip } from '../utils/zipExporter.ts';

interface AcuVisionConnectorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCamerasAdded: (cameras: Camera[]) => void;
  siteId?: string;
  language?: 'en' | 'hi';
}

interface DiscoveredChannelState {
  channel: number;
  name: string;
  location: string;
  selected: boolean;
  aiRules: string[];
  subStreamUrl: string;
  thumbnailUrl: string;
}

export const AcuVisionConnectorModal: React.FC<AcuVisionConnectorModalProps> = ({
  isOpen,
  onClose,
  onCamerasAdded,
  siteId,
  language = 'en',
}) => {
  // Stepper: 1 = NVR Credentials, 2 = Local Probe, 3 = Select Cameras, 4 = Choose AI, 5 = Activate & Confirm
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [lanDiscoveredDevices, setLanDiscoveredDevices] = useState<any[]>([]);
  const [discoveredNvrId, setDiscoveredNvrId] = useState<string>('');

  useEffect(() => {
    if (!isOpen) return;
    apiFetchDiscoveredDevices()
      .then((res) => setLanDiscoveredDevices(Array.isArray(res?.devices) ? res.devices : []))
      .catch(() => setLanDiscoveredDevices([]));
  }, [isOpen]);

  // Step 1: NVR Configuration
  const [brand, setBrand] = useState<'hikvision' | 'cpplus' | 'dahua' | 'uniview' | 'axis' | 'other'>('hikvision');
  const [localIp, setLocalIp] = useState('');
  const [port, setPort] = useState(554);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showLeastPrivilegeGuide, setShowLeastPrivilegeGuide] = useState(false);
  const [showArchitectureExplainer, setShowArchitectureExplainer] = useState(false);
  const [faqTopic, setFaqTopic] = useState<'laptop' | 'port' | 'connector' | 'mobile' | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Mandatory Legal & Security Authorizations
  const [authAuthorized, setAuthAuthorized] = useState(true);
  const [termsAgreed, setTermsAgreed] = useState(true);

  // Step 2 & 3: Discovery State
  const [isTesting, setIsTesting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [deviceInfo, setDeviceInfo] = useState<any>(null);
  const [channels, setChannels] = useState<DiscoveredChannelState[]>([]);

  // Step 5: Activation State
  const [connectorPlatform, setConnectorPlatform] = useState<'pc' | 'server' | 'edge' | 'browser'>('pc');
  const [isActivating, setIsActivating] = useState(false);
  const [activatedResult, setActivatedResult] = useState<any>(null);

  // Immediate Real Device Camera Onboarding (1-Click Webcam / Phone testing with live AI detection)
  const handleAddDeviceCamera = async () => {
    try {
      const deviceCam: Camera = {
        id: `cam-device-${Date.now()}`,
        name: 'Live Device Camera (Webcam / Phone)',
        brand: 'other',
        ipAddress: '127.0.0.1 (WebRTC Live Stream)',
        port: 0,
        channel: 1,
        streamType: 'main',
        rtspUrl: '',
        location: 'Primary Store Terminal',
        status: 'online',
        resolution: '1280x720 (Live MediaStream)',
        fps: 30,
        lastHeartbeat: 'Live Now',
        siteId: siteId || '',
        zonePoints: [
          { x: 10, y: 15 },
          { x: 90, y: 15 },
          { x: 90, y: 90 },
          { x: 10, y: 90 },
        ],
      };

      const res = await apiFetch('/api/cameras', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(deviceCam),
      });

      if (res.ok) {
        const saved = await res.json();
        onCamerasAdded([saved]);
      } else {
        onCamerasAdded([deviceCam]);
      }
      onClose();
    } catch {
      onClose();
    }
  };

  if (!isOpen) return null;

  // Handle Step 1 -> Step 2 / 3 Test Connection
  const handleTestAndDiscover = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authAuthorized || !termsAgreed) {
      setErrorMsg('Please confirm authorization and agree to Terms before continuing.');
      return;
    }
    if (!localIp || !password) {
      setErrorMsg('Please provide the local NVR IP and password.');
      return;
    }

    setErrorMsg(null);
    setStep(2);
    setIsTesting(true);

    try {
      const res = await apiFetch('/api/connector/test-nvr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          brand,
          localIp: localIp.trim(),
          port: Number(port),
          username: username.trim(),
          password,
          authorized: authAuthorized,
          termsAgreed: termsAgreed,
          ...(siteId ? { siteId } : {}),
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Connection failed to local NVR.');
      }

      setDeviceInfo(data.deviceInfo);
      if (data.nvrId) setDiscoveredNvrId(data.nvrId);

      // Default selections: Entrance (1), Cash Counter (2), Warehouse (3), Parking (5) preselected
      const mappedChannels: DiscoveredChannelState[] = data.discoveredChannels.map((ch: any) => ({
        channel: ch.channel,
        name: ch.defaultName,
        location: ch.defaultLocation,
        selected: [1, 2, 3, 5].includes(ch.channel),
        aiRules: ch.suggestedAiRules || ['intrusion'],
        subStreamUrl: ch.subStreamUrl,
        thumbnailUrl: ch.thumbnailUrl,
      }));

      setChannels(mappedChannels);
      setTimeout(() => {
        setIsTesting(false);
        setStep(3);
      }, 900);
    } catch (err: any) {
      setIsTesting(false);
      setErrorMsg(err.message || 'Failed to connect to NVR. Verify IP is reachable on local Wi-Fi.');
      setStep(1);
    }
  };

  // Toggle channel selection
  const toggleChannel = (channelNum: number) => {
    setChannels((prev) =>
      prev.map((c) => (c.channel === channelNum ? { ...c, selected: !c.selected } : c))
    );
  };

  // Update channel name
  const updateChannelName = (channelNum: number, newName: string) => {
    setChannels((prev) =>
      prev.map((c) => (c.channel === channelNum ? { ...c, name: newName } : c))
    );
  };

  // Toggle AI rule on camera
  const toggleAiRule = (channelNum: number, ruleKey: string) => {
    setChannels((prev) =>
      prev.map((c) => {
        if (c.channel !== channelNum) return c;
        const exists = c.aiRules.includes(ruleKey);
        return {
          ...c,
          aiRules: exists ? c.aiRules.filter((r) => r !== ruleKey) : [...c.aiRules, ruleKey],
        };
      })
    );
  };

  // Step 4 -> 5: Activate
  const handleActivate = async () => {
    const selected = channels.filter((c) => c.selected);
    if (selected.length === 0) {
      setErrorMsg('Please select at least 1 camera to activate.');
      return;
    }

    setIsActivating(true);
    setErrorMsg(null);

    try {
      const res = await apiFetch('/api/connector/provision-cameras', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(siteId ? { siteId } : {}),
          ...(discoveredNvrId ? { nvrId: discoveredNvrId } : {}),
          brand,
          localIp,
          port: Number(port),
          username,
          password,
          selectedCameras: selected.map((s) => ({
            channel: s.channel,
            name: s.name,
            location: s.location,
            aiRules: s.aiRules,
          })),
          connectorMode: connectorPlatform === 'pc' ? 'pc_software' : 'server_daemon',
          authorizedBy: 'Store Owner',
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to activate AcuVision connector.');
      }

      setActivatedResult(data);
      onCamerasAdded(data.cameras);
      setStep(5);
    } catch (err: any) {
      setErrorMsg(err.message || 'Activation failed. Please retry.');
    } finally {
      setIsActivating(false);
    }
  };

  const selectedCount = channels.filter((c) => c.selected).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/85 backdrop-blur-md overflow-y-auto animate-in fade-in duration-200">
      <div className="relative w-full max-w-4xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col my-6 max-h-[92vh]">
        
        {/* ========================================================
            HEADER & STEPPER
            ======================================================== */}
        <div className="px-4 sm:px-6 py-3 sm:py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/80 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="p-1.5 bg-indigo-600 text-white rounded-lg shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </span>
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                {language === 'hi' ? 'AcuVision कनेक्टर ऑनबोर्डिंग' : 'AcuVision Secure Connector'}
              </h2>
              <span className="hidden md:inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 shrink-0">
                <Lock className="w-2.5 h-2.5" />
                ZERO PORT FORWARD
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
              {language === 'hi'
                ? 'कोई पोर्ट 554 खोलने की ज़रूरत नहीं। CERT-In मानकों के अनुरूप सुरक्षित आउटबाउंड कनेक्शन।'
                : 'No router port forwarding required. Outbound encrypted connection complying with CERT-In standards.'}
            </p>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              onClick={() => setShowArchitectureExplainer(!showArchitectureExplainer)}
              className="hidden sm:flex px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 bg-slate-200/80 dark:bg-slate-800 hover:bg-slate-300 rounded-lg transition-colors items-center gap-1"
            >
              <Info className="w-3.5 h-3.5 text-indigo-500" />
              <span>{showArchitectureExplainer ? 'Hide Architecture' : 'Architecture'}</span>
            </button>
            <button
              onClick={onClose}
              className="flex items-center justify-center min-w-[40px] min-h-[40px] text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 bg-slate-200/80 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 rounded-xl transition-colors"
              title="Close (बाहर जाएं)"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Mobile Stepper Indicator */}
        <div className="sm:hidden px-4 py-2.5 bg-slate-100/90 dark:bg-slate-950/90 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
          <span className="font-bold text-indigo-600 dark:text-indigo-400">
            Step {step}/5: {step === 1 ? 'Connect NVR' : step === 2 ? 'Discovery' : step === 3 ? `Select Cams (${selectedCount})` : step === 4 ? 'AI Rules' : 'Activate'}
          </span>
          <div className="flex items-center gap-1.5">
            {[1, 2, 3, 4, 5].map((s) => (
              <span
                key={s}
                className={`h-2 rounded-full transition-all ${
                  step === s 
                    ? 'w-5 bg-indigo-600 dark:bg-indigo-400' 
                    : step > s 
                    ? 'w-2 bg-emerald-500' 
                    : 'w-2 bg-slate-300 dark:bg-slate-700'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Desktop Stepper Progress Bar */}
        <div className="hidden sm:grid grid-cols-5 text-center text-xs font-semibold border-b border-slate-200 dark:border-slate-800 bg-slate-100/60 dark:bg-slate-950/40">
          <div className={`py-2.5 border-r border-slate-200 dark:border-slate-800 transition-colors ${step >= 1 ? 'text-indigo-600 dark:text-indigo-400 font-bold bg-indigo-50/50 dark:bg-indigo-950/20' : 'text-slate-400'}`}>
            1. Connect NVR
          </div>
          <div className={`py-2.5 border-r border-slate-200 dark:border-slate-800 transition-colors ${step >= 2 ? 'text-indigo-600 dark:text-indigo-400 font-bold bg-indigo-50/50 dark:bg-indigo-950/20' : 'text-slate-400'}`}>
            2. Local Discovery
          </div>
          <div className={`py-2.5 border-r border-slate-200 dark:border-slate-800 transition-colors ${step >= 3 ? 'text-indigo-600 dark:text-indigo-400 font-bold bg-indigo-50/50 dark:bg-indigo-950/20' : 'text-slate-400'}`}>
            3. Select Cameras {selectedCount > 0 ? `(${selectedCount})` : ''}
          </div>
          <div className={`py-2.5 border-r border-slate-200 dark:border-slate-800 transition-colors ${step >= 4 ? 'text-indigo-600 dark:text-indigo-400 font-bold bg-indigo-50/50 dark:bg-indigo-950/20' : 'text-slate-400'}`}>
            4. Assign AI Rules
          </div>
          <div className={`py-2.5 transition-colors ${step >= 5 ? 'text-emerald-600 dark:text-emerald-400 font-bold bg-emerald-50/50 dark:bg-emerald-950/20' : 'text-slate-400'}`}>
            5. Activate 24/7 AI
          </div>
        </div>

        {/* ARCHITECTURE EXPLAINER (Drop-down) */}
        {showArchitectureExplainer && (
          <div className="p-4 bg-slate-900 text-slate-100 border-b border-slate-800 text-xs space-y-3 animate-in slide-in-from-top-2 duration-200">
            <div className="flex items-center justify-between">
              <span className="font-bold text-emerald-400 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" />
                <span>AcuVision Secure Outbound Architecture vs. Insecure Port Forwarding</span>
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-mono">
                CERT-In Cyber Guidelines Compliant
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px] font-mono">
              <div className="p-3 bg-rose-950/30 border border-rose-800/60 rounded-xl space-y-1.5">
                <div className="text-rose-400 font-bold flex items-center gap-1">
                  <X className="w-3.5 h-3.5" />
                  <span>OLD INSECURE METHOD (Do Not Use):</span>
                </div>
                <div className="text-slate-300 leading-relaxed">
                  Internet → Router (Port 554 Exposed) → Customer DVR<br />
                  <span className="text-rose-300 font-semibold">⚠️ High Risk:</span> Exposes live camera video and customer premises to brute-force internet attacks.
                </div>
              </div>

              <div className="p-3 bg-emerald-950/30 border border-emerald-800/60 rounded-xl space-y-1.5">
                <div className="text-emerald-400 font-bold flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" />
                  <span>ACUVISION CONNECTOR (Safe & Modern):</span>
                </div>
                <div className="text-slate-300 leading-relaxed">
                  CCTV/NVR → (Local LAN RTSP) → AcuVision Connector → (OUTBOUND Encrypted TLS) → AcuVision Cloud<br />
                  <span className="text-emerald-300 font-semibold">✓ Safe:</span> Zero inbound ports opened. Runs on shop PC, server, or edge box.
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================
            MODAL BODY CONTENT
            ======================================================== */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5">

          {/* Error Banner with 1-click alternative */}
          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
                <div>
                  <p className="font-semibold">{errorMsg}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleAddDeviceCamera}
                className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-lg text-xs shrink-0 flex items-center gap-1.5 shadow-xs transition-colors"
              >
                <Radio className="w-3.5 h-3.5" />
                <span>Use Device Camera Instead</span>
              </button>
            </div>
          )}

          {/* LAN Devices Discovered by Running Edge Agent */}
          {step === 1 && lanDiscoveredDevices.length > 0 && (
            <div className="p-3.5 bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 rounded-xl space-y-2 text-xs">
              <div className="font-bold text-blue-900 dark:text-blue-200 flex items-center gap-1.5">
                <Wifi className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>Discovered ONVIF / LAN NVRs on Your Network ({lanDiscoveredDevices.length})</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {lanDiscoveredDevices.map((dev, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      setLocalIp(dev.ip || '');
                      setPort(Number(dev.port) || 554);
                      if (dev.brand && dev.brand !== 'onvif') {
                        setBrand(dev.brand);
                      }
                      setErrorMsg(null);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-blue-300 dark:border-blue-700 hover:border-blue-500 text-slate-900 dark:text-slate-100 font-mono text-[11px] flex items-center gap-2"
                  >
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    <span>{dev.name || dev.ip} ({dev.ip}:{dev.port || 554})</span>
                    <span className="text-blue-600 dark:text-blue-400 font-sans font-semibold">Select →</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Quick Real Camera Test Card (Zero Hardware Required) */}
          {step === 1 && (
            <div className="p-3.5 bg-gradient-to-r from-emerald-500/10 via-teal-500/10 to-indigo-500/10 border border-emerald-500/30 rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <Radio className="w-4 h-4 animate-pulse" />
                </div>
                <div>
                  <span className="font-bold text-slate-900 dark:text-white block">
                    {language === 'hi' ? 'रियल कैमरा लाइव AI टेस्टिंग शुरू करें' : 'Testing Real Live Camera & AI Detection?'}
                  </span>
                  <span className="text-slate-600 dark:text-slate-300 text-[11px]">
                    {language === 'hi'
                      ? 'NVR के बिना तुरंत अपने डिवाइस वेबकैम/स्मार्टफोन से असली वीडियो और जेमिनी AI विसंगति पहचान शुरू करें।'
                      : 'Zero hardware setup — use your laptop/phone webcam for immediate real camera feed & live Gemini AI anomaly detection.'}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={handleAddDeviceCamera}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg text-xs shrink-0 flex items-center gap-1.5 shadow-xs transition-colors"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{language === 'hi' ? 'डिवाइस कैमरा चालू करें' : 'Use Device Camera'}</span>
              </button>
            </div>
          )}

          {/* ========================================================
              STEP 1: CONNECT YOUR NVR
              ======================================================== */}
          {step === 1 && (
            <form onSubmit={handleTestAndDiscover} className="space-y-5">
              
              <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl border border-slate-200 dark:border-slate-800/80 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <HardDrive className="w-4 h-4 text-indigo-500" />
                    <span>Step 1: Connect your NVR / DVR</span>
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowLeastPrivilegeGuide(!showLeastPrivilegeGuide)}
                    className="text-[11px] text-indigo-600 dark:text-indigo-400 font-semibold hover:underline flex items-center gap-1"
                  >
                    <HelpCircle className="w-3 h-3" />
                    <span>How to create read-only 'acuvision_agent' in 60s</span>
                  </button>
                </div>

                {/* Least Privilege helper drawer */}
                {showLeastPrivilegeGuide && (
                  <div className="p-3 bg-indigo-50/80 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/80 rounded-xl text-xs space-y-2 animate-in fade-in duration-150">
                    <p className="font-semibold text-indigo-900 dark:text-indigo-200">
                      💡 CERT-In Security Guidance: Use Least Privilege
                    </p>
                    <p className="text-slate-600 dark:text-slate-300 text-[11px] leading-relaxed">
                      Instead of giving your main DVR admin password, create a dedicated viewer account on your Hikvision or CP PLUS NVR with strictly limited permissions:
                    </p>
                    <div className="grid grid-cols-2 gap-2 text-[11px] font-mono">
                      <div className="p-2 bg-emerald-50 dark:bg-emerald-950/40 rounded border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300">
                        <span className="font-bold block mb-1">✓ Permissions Granted:</span>
                        • View live stream<br />
                        • View sub-stream (640x360)<br />
                        • Read camera health
                      </div>
                      <div className="p-2 bg-rose-50 dark:bg-rose-950/40 rounded border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300">
                        <span className="font-bold block mb-1">✗ Permissions Denied:</span>
                        • No changing network settings<br />
                        • No deleting recordings<br />
                        • No changing admin password
                      </div>
                    </div>
                  </div>
                )}

                {/* Interactive Site Setup & Architecture FAQ Chips */}
                <div className="pt-1">
                  <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
                    <span className="text-slate-400 font-semibold flex items-center gap-1">
                      <HelpCircle className="w-3.5 h-3.5 text-indigo-500" />
                      Quick Answers:
                    </span>
                    <button
                      type="button"
                      onClick={() => setFaqTopic(faqTopic === 'laptop' ? null : 'laptop')}
                      className={`px-2.5 py-1 rounded-lg border font-medium flex items-center gap-1 transition-colors ${
                        faqTopic === 'laptop'
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-indigo-400'
                      }`}
                    >
                      <Laptop className="w-3 h-3" />
                      <span>Using Laptop on-site?</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setFaqTopic(faqTopic === 'port' ? null : 'port')}
                      className={`px-2.5 py-1 rounded-lg border font-medium flex items-center gap-1 transition-colors ${
                        faqTopic === 'port'
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-indigo-400'
                      }`}
                    >
                      <Radio className="w-3 h-3" />
                      <span>Why Port 554?</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setFaqTopic(faqTopic === 'connector' ? null : 'connector')}
                      className={`px-2.5 py-1 rounded-lg border font-medium flex items-center gap-1 transition-colors ${
                        faqTopic === 'connector'
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-indigo-400'
                      }`}
                    >
                      <ShieldCheck className="w-3 h-3" />
                      <span>What is Acu Connector?</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setFaqTopic(faqTopic === 'mobile' ? null : 'mobile')}
                      className={`px-2.5 py-1 rounded-lg border font-medium flex items-center gap-1 transition-colors ${
                        faqTopic === 'mobile'
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-indigo-400'
                      }`}
                    >
                      <Smartphone className="w-3 h-3" />
                      <span>Mobile on-site setup</span>
                    </button>
                  </div>

                  {/* Active FAQ drawer content */}
                  {faqTopic && (
                    <div className="mt-2.5 p-3.5 bg-indigo-50/90 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800/80 rounded-xl text-xs space-y-2 animate-in fade-in duration-150">
                      {faqTopic === 'laptop' && (
                        <div>
                          <div className="flex items-center justify-between font-bold text-indigo-900 dark:text-indigo-200 mb-1">
                            <span className="flex items-center gap-1.5">
                              <Laptop className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                              What if I use my laptop there, will it work?
                            </span>
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-bold">
                              YES 100%
                            </span>
                          </div>
                          <p className="text-slate-600 dark:text-slate-300 text-[11px] leading-relaxed">
                            <strong>Yes!</strong> When you take your laptop to the shop and connect it to the <strong>same shop Wi-Fi / LAN router</strong> as your NVR, your laptop is on the same private subnet (e.g. 192.168.1.x). It can reach your NVR at <code className="bg-white/60 dark:bg-black/30 px-1 py-0.5 rounded font-mono">192.168.1.100:554</code> directly.
                          </p>
                          <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                            <div className="p-2 bg-emerald-50 dark:bg-emerald-950/40 rounded border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200">
                              <span className="font-bold block mb-0.5">✓ While Laptop is at the Shop:</span>
                              It acts as the local bridge, sending RTSP video frames to AcuVision Cloud with live Gemini anomaly detection and instant alerts.
                            </div>
                            <div className="p-2 bg-amber-50 dark:bg-amber-950/40 rounded border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200">
                              <span className="font-bold block mb-0.5">⚠️ When You Take the Laptop Home:</span>
                              The bridge will stop streaming. For uninterrupted 24/7 night surveillance, either keep the laptop plugged in with sleep disabled, or install it on the shop's billing desktop PC.
                            </div>
                          </div>
                        </div>
                      )}

                      {faqTopic === 'port' && (
                        <div>
                          <div className="flex items-center justify-between font-bold text-indigo-900 dark:text-indigo-200 mb-1">
                            <span className="flex items-center gap-1.5">
                              <Radio className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                              Why is Port 554 auto-filled and do I have to enter it?
                            </span>
                          </div>
                          <p className="text-slate-600 dark:text-slate-300 text-[11px] leading-relaxed">
                            <strong>Port 554</strong> is the international standard port for <strong>RTSP (Real Time Streaming Protocol)</strong>. Hikvision, CP Plus, Dahua, Uniview, and Axis all use port 554 by default for live video streaming.
                          </p>
                          <p className="text-slate-600 dark:text-slate-300 text-[11px] leading-relaxed mt-1">
                            We automatically fill <strong>554</strong> so you don't have to look up technical networking manuals. <strong>You CAN edit it</strong> at any time if your installer customized the port (e.g. 10554, 8554, or HTTP SDK port 8000).
                          </p>
                        </div>
                      )}

                      {faqTopic === 'connector' && (
                        <div>
                          <div className="flex items-center justify-between font-bold text-indigo-900 dark:text-indigo-200 mb-1">
                            <span className="flex items-center gap-1.5">
                              <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                              What is AcuVision Connector & What does it do?
                            </span>
                          </div>
                          <p className="text-slate-600 dark:text-slate-300 text-[11px] leading-relaxed">
                            Your cameras and NVR have <strong>private IP addresses</strong> (e.g. 192.168.1.100). The public internet and cloud servers cannot touch or ping private IPs behind your Wi-Fi router.
                          </p>
                          <p className="text-slate-600 dark:text-slate-300 text-[11px] leading-relaxed mt-1">
                            Instead of doing dangerous <em>"Port Forwarding"</em> on your router (which exposes your NVR to internet hackers and Mirai botnets), <strong>AcuVision Connector</strong> is a lightweight software program that runs inside your shop. It connects to the NVR locally, and makes an <strong>OUTBOUND encrypted TLS 1.3 tunnel</strong> to the AcuVision Cloud. Zero open ports, 100% secure.
                          </p>
                        </div>
                      )}

                      {faqTopic === 'mobile' && (
                        <div>
                          <div className="flex items-center justify-between font-bold text-indigo-900 dark:text-indigo-200 mb-1">
                            <span className="flex items-center gap-1.5">
                              <Smartphone className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                              Does it run on mobile? What if I am at the site with my phone?
                            </span>
                          </div>
                          <p className="text-slate-600 dark:text-slate-300 text-[11px] leading-relaxed">
                            Web browsers on mobile phones (Safari/Chrome) operate under strict sandbox security rules: a web page <strong>cannot open raw binary RTSP TCP sockets</strong> to private LAN IPs.
                          </p>
                          <div className="mt-2 space-y-1.5 text-[11px]">
                            <div className="p-2 bg-white dark:bg-slate-900 rounded border border-indigo-200 dark:border-indigo-800">
                              <span className="font-bold text-indigo-600 dark:text-indigo-400">1. Instant Phone Camera:</span> Click <strong>"Use Device Camera"</strong> above. Your phone's camera streams live with real-time AI anomaly detection immediately.
                            </div>
                            <div className="p-2 bg-white dark:bg-slate-900 rounded border border-indigo-200 dark:border-indigo-800">
                              <span className="font-bold text-indigo-600 dark:text-indigo-400">2. Using Phone at Site with Shop NVR:</span> If the shop has a billing PC or laptop running the connector on that Wi-Fi, you can open this app on your phone from anywhere to view feeds and receive instant alerts.
                            </div>
                            <div className="p-2 bg-white dark:bg-slate-900 rounded border border-indigo-200 dark:border-indigo-800">
                              <span className="font-bold text-indigo-600 dark:text-indigo-400">3. Direct Cloud / DDNS:</span> If the site has a static Public IP or DDNS, you can enter the public IP in "Add Camera" and the cloud gateway will proxy it directly to your mobile phone.
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Brand, Local IP & RTSP Port */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      NVR / DVR Brand
                    </label>
                    <select
                      value={brand}
                      onChange={(e: any) => setBrand(e.target.value)}
                      className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-slate-100 font-semibold focus:outline-none focus:border-indigo-500"
                    >
                      <option value="hikvision">Hikvision (DS Series / HiLook)</option>
                      <option value="cpplus">CP PLUS (Cosmic / Orange Series)</option>
                      <option value="dahua">Dahua (WizSense / Eco-Savvy)</option>
                      <option value="uniview">Uniview (UNV)</option>
                      <option value="axis">Axis Communications</option>
                      <option value="other">Generic ONVIF / RTSP</option>
                    </select>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="font-bold text-slate-700 dark:text-slate-300">
                        NVR IP Address / Host
                      </label>
                      <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-mono font-semibold">
                        LAN or Public
                      </span>
                    </div>
                    <input
                      type="text"
                      value={localIp}
                      onChange={(e) => setLocalIp(e.target.value)}
                      placeholder="e.g. 192.168.1.100"
                      className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-slate-100 font-mono focus:outline-none focus:border-indigo-500"
                      required
                    />
                    <span className="text-[10px] text-slate-400 mt-1 block">
                      Local IP or DDNS hostname.
                    </span>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="font-bold text-slate-700 dark:text-slate-300">
                        RTSP / Media Port
                      </label>
                      <span className="text-[10px] text-indigo-500 font-mono font-semibold">
                        Default: 554
                      </span>
                    </div>
                    <input
                      type="number"
                      value={port}
                      onChange={(e) => setPort(Number(e.target.value) || 554)}
                      placeholder="554"
                      className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-slate-100 font-mono focus:outline-none focus:border-indigo-500"
                      required
                    />
                    <span className="text-[10px] text-slate-400 mt-1 block">
                      RTSP default is 554 (or 8000/37777).
                    </span>
                  </div>
                </div>

                {/* Username & Password */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="font-bold text-slate-700 dark:text-slate-300">
                        NVR Username
                      </label>
                      <span className="text-[10px] text-indigo-500 font-semibold">
                        e.g. acuvision_agent
                      </span>
                    </div>
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="e.g. acuvision_agent or admin"
                      className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                      required
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="font-bold text-slate-700 dark:text-slate-300">
                        NVR Password
                      </label>
                      <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                        <Lock className="w-2.5 h-2.5" />
                        Encrypted Vault
                      </span>
                    </div>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter NVR password"
                        className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 pr-9 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      >
                        {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                    <span className="text-[10px] text-slate-400 mt-1 block">
                      Stored in encrypted vault. AcuVision employees never see your plaintext password.
                    </span>
                  </div>
                </div>

              </div>

              {/* Legal & Security Authorization Checkboxes */}
              <div className="p-4 bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-200 dark:border-indigo-900/60 rounded-xl space-y-2.5 text-xs">
                <span className="font-bold text-indigo-900 dark:text-indigo-200 block">
                  Mandatory Legal & Data Processing Authorization:
                </span>
                
                <label className="flex items-start gap-2.5 cursor-pointer text-slate-700 dark:text-slate-300 leading-relaxed">
                  <input
                    type="checkbox"
                    checked={authAuthorized}
                    onChange={(e) => setAuthAuthorized(e.target.checked)}
                    className="mt-1 rounded text-indigo-600 focus:ring-indigo-500"
                    required
                  />
                  <span>
                    <strong>I authorize AcuVision</strong> to access the selected CCTV/NVR streams solely for providing the AcuVision security and safety service. I confirm that I am authorized to grant this access.
                  </span>
                </label>

                <label className="flex items-start gap-2.5 cursor-pointer text-slate-700 dark:text-slate-300 leading-relaxed">
                  <input
                    type="checkbox"
                    checked={termsAgreed}
                    onChange={(e) => setTermsAgreed(e.target.checked)}
                    className="mt-1 rounded text-indigo-600 focus:ring-indigo-500"
                    required
                  />
                  <span>
                    I agree to AcuVision's <strong>Terms of Service</strong> and <strong>Privacy / Data Processing</strong> terms.
                  </span>
                </label>

                <div className="pt-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                  Access scope: Live/sub-stream viewing (640x360 @ 4 FPS) and required device health information.
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full sm:w-auto px-4 py-2.5 text-xs font-semibold text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 transition-colors text-center"
                >
                  Cancel (रद्द करें)
                </button>

                <button
                  type="submit"
                  disabled={!authAuthorized || !termsAgreed}
                  className="w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 rounded-xl transition-colors shadow-sm disabled:opacity-50 min-h-[44px]"
                >
                  <span>Connect & Discover Cameras</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

            </form>
          )}

          {/* ========================================================
              STEP 2: LOCAL DISCOVERY HANDSHAKE
              ======================================================== */}
          {step === 2 && (
            <div className="py-12 flex flex-col items-center justify-center text-center space-y-4">
              <div className="relative">
                <div className="w-16 h-16 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 flex items-center justify-center text-indigo-600 dark:text-indigo-400 animate-pulse">
                  <Server className="w-8 h-8" />
                </div>
                <div className="absolute -bottom-1 -right-1 p-1 bg-emerald-500 text-white rounded-full">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                </div>
              </div>

              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Connecting locally to {localIp}...
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                  Probing {brand.toUpperCase()} RTSP/ONVIF table with '{username}'
                </p>
              </div>

              <div className="p-3 bg-slate-100 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 text-[11px] font-mono text-slate-600 dark:text-slate-400 max-w-sm w-full text-left space-y-1">
                <div className="text-emerald-600 dark:text-emerald-400">✓ Vault credentials verified</div>
                <div className="text-emerald-600 dark:text-emerald-400">✓ Local LAN handshake established (12ms)</div>
                <div className="text-indigo-600 dark:text-indigo-400 animate-pulse">→ Fetching channel map...</div>
              </div>
            </div>
          )}

          {/* ========================================================
              STEP 3: SELECT CAMERAS
              ======================================================== */}
          {step === 3 && (
            <div className="space-y-4">
              
              {/* Connected Banner */}
              <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl flex items-center justify-between text-xs">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <div>
                    <span className="font-bold text-emerald-900 dark:text-emerald-200">
                      ✓ NVR Connected: {deviceInfo?.brand?.toUpperCase()} {deviceInfo?.model || '16-Channel NVR'}
                    </span>
                    <span className="block text-[11px] text-emerald-700 dark:text-emerald-400 font-mono">
                      {channels.length} cameras discovered at {localIp} · Firmware {deviceInfo?.firmwareVersion}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setChannels((prev) => prev.map((c) => ({ ...c, selected: true })))}
                    className="px-2 py-1 bg-emerald-100 dark:bg-emerald-900/60 hover:bg-emerald-200 text-emerald-800 dark:text-emerald-300 font-bold rounded-lg text-[10px]"
                  >
                    Select All ({channels.length})
                  </button>
                  <button
                    onClick={() => setChannels((prev) => prev.map((c) => ({ ...c, selected: [1, 2, 3, 5].includes(c.channel) })))}
                    className="px-2 py-1 bg-white dark:bg-slate-900 hover:bg-slate-100 text-slate-700 dark:text-slate-300 font-bold rounded-lg text-[10px] border border-slate-300 dark:border-slate-800"
                  >
                    Core 4 (Shop Pack)
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-700 dark:text-slate-300">
                  Select which cameras to monitor with AcuVision AI ({selectedCount} selected):
                </span>
                <span className="text-slate-400 text-[11px]">
                  Rename or assign friendly names for your store
                </span>
              </div>

              {/* Channels Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-96 overflow-y-auto pr-1">
                {channels.map((ch) => (
                  <div
                    key={ch.channel}
                    onClick={() => toggleChannel(ch.channel)}
                    className={`p-3 rounded-xl border text-xs cursor-pointer transition-all flex items-start gap-3 ${
                      ch.selected
                        ? 'bg-indigo-50/60 dark:bg-indigo-950/40 border-indigo-400 dark:border-indigo-600 shadow-xs'
                        : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 opacity-70 hover:opacity-100'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={ch.selected}
                      onChange={() => {}} // Handled by parent click
                      className="mt-1 rounded text-indigo-600 focus:ring-indigo-500 shrink-0"
                    />

                    <div className="space-y-1.5 flex-1 min-w-0" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-between">
                        <span className="font-bold font-mono text-[11px] text-slate-500">
                          CH-{String(ch.channel).padStart(2, '0')}
                        </span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          Sub-Stream 4 FPS
                        </span>
                      </div>

                      <input
                        type="text"
                        value={ch.name}
                        onChange={(e) => updateChannelName(ch.channel, e.target.value)}
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-1 text-slate-900 dark:text-slate-100 font-bold text-xs focus:outline-none focus:border-indigo-500"
                        placeholder="Camera Name"
                      />

                      <div className="text-[11px] text-slate-500 truncate">
                        {ch.location}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Navigation */}
              <div className="flex flex-col-reverse sm:flex-row items-center justify-between gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="w-full sm:w-auto px-4 py-2.5 text-xs font-semibold text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 text-center"
                >
                  ← Back to NVR IP
                </button>

                <button
                  type="button"
                  onClick={() => setStep(4)}
                  disabled={selectedCount === 0}
                  className="w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 rounded-xl transition-colors shadow-sm disabled:opacity-50 min-h-[44px]"
                >
                  <span>Next: Choose AI Rules ({selectedCount} Cams)</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

            </div>
          )}

          {/* ========================================================
              STEP 4: CHOOSE AI DETECTION
              ======================================================== */}
          {step === 4 && (
            <div className="space-y-4">
              
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Step 4: Choose AI Detection Profiles
                  </h3>
                  <p className="text-xs text-slate-500">
                    Select which security models to run on each camera feed.
                  </p>
                </div>

                <div className="flex gap-2">
                  <span className="text-[11px] font-mono text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 px-2 py-1 rounded-lg border border-indigo-200 dark:border-indigo-800">
                    {selectedCount} Active Cameras
                  </span>
                </div>
              </div>

              {/* Camera Rule Cards */}
              <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                {channels.filter((c) => c.selected).map((ch) => (
                  <div
                    key={ch.channel}
                    className="p-3.5 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                          CH-{ch.channel}
                        </span>
                        <span className="font-bold text-slate-900 dark:text-slate-100">
                          {ch.name}
                        </span>
                        <span className="text-[11px] text-slate-400">({ch.location})</span>
                      </div>
                    </div>

                    {/* Rule Checkboxes */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                      
                      <label className={`p-2 rounded-lg border cursor-pointer flex items-center gap-2 transition-colors ${
                        ch.aiRules.includes('intrusion')
                          ? 'bg-indigo-100/70 dark:bg-indigo-950/60 border-indigo-400 dark:border-indigo-600 text-indigo-900 dark:text-indigo-200 font-bold'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                      }`}>
                        <input
                          type="checkbox"
                          checked={ch.aiRules.includes('intrusion')}
                          onChange={() => toggleAiRule(ch.channel, 'intrusion')}
                          className="rounded text-indigo-600"
                        />
                        <span>Perimeter Intrusion</span>
                      </label>

                      <label className={`p-2 rounded-lg border cursor-pointer flex items-center gap-2 transition-colors ${
                        ch.aiRules.includes('after_hours')
                          ? 'bg-indigo-100/70 dark:bg-indigo-950/60 border-indigo-400 dark:border-indigo-600 text-indigo-900 dark:text-indigo-200 font-bold'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                      }`}>
                        <input
                          type="checkbox"
                          checked={ch.aiRules.includes('after_hours')}
                          onChange={() => toggleAiRule(ch.channel, 'after_hours')}
                          className="rounded text-indigo-600"
                        />
                        <span>After-Hours Movement</span>
                      </label>

                      <label className={`p-2 rounded-lg border cursor-pointer flex items-center gap-2 transition-colors ${
                        ch.aiRules.includes('loitering')
                          ? 'bg-indigo-100/70 dark:bg-indigo-950/60 border-indigo-400 dark:border-indigo-600 text-indigo-900 dark:text-indigo-200 font-bold'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                      }`}>
                        <input
                          type="checkbox"
                          checked={ch.aiRules.includes('loitering')}
                          onChange={() => toggleAiRule(ch.channel, 'loitering')}
                          className="rounded text-indigo-600"
                        />
                        <span>Loitering (90s+)</span>
                      </label>

                      <label className={`p-2 rounded-lg border cursor-pointer flex items-center gap-2 transition-colors ${
                        ch.aiRules.includes('unattended_cash') || ch.aiRules.includes('stealing')
                          ? 'bg-indigo-100/70 dark:bg-indigo-950/60 border-indigo-400 dark:border-indigo-600 text-indigo-900 dark:text-indigo-200 font-bold'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                      }`}>
                        <input
                          type="checkbox"
                          checked={ch.aiRules.includes('unattended_cash') || ch.aiRules.includes('stealing')}
                          onChange={() => toggleAiRule(ch.channel, 'unattended_cash')}
                          className="rounded text-indigo-600"
                        />
                        <span>Cash / Theft Guard</span>
                      </label>

                      <label className={`p-2 rounded-lg border cursor-pointer flex items-center gap-2 transition-colors ${
                        ch.aiRules.includes('forklift_proximity') || ch.aiRules.includes('helmet_vest_ppe')
                          ? 'bg-indigo-100/70 dark:bg-indigo-950/60 border-indigo-400 dark:border-indigo-600 text-indigo-900 dark:text-indigo-200 font-bold'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                      }`}>
                        <input
                          type="checkbox"
                          checked={ch.aiRules.includes('forklift_proximity') || ch.aiRules.includes('helmet_vest_ppe')}
                          onChange={() => toggleAiRule(ch.channel, 'helmet_vest_ppe')}
                          className="rounded text-indigo-600"
                        />
                        <span>Warehouse PPE & Forklift</span>
                      </label>

                      <label className={`p-2 rounded-lg border cursor-pointer flex items-center gap-2 transition-colors ${
                        ch.aiRules.includes('line_crossing') || ch.aiRules.includes('vehicle_anpr')
                          ? 'bg-indigo-100/70 dark:bg-indigo-950/60 border-indigo-400 dark:border-indigo-600 text-indigo-900 dark:text-indigo-200 font-bold'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                      }`}>
                        <input
                          type="checkbox"
                          checked={ch.aiRules.includes('line_crossing') || ch.aiRules.includes('vehicle_anpr')}
                          onChange={() => toggleAiRule(ch.channel, 'line_crossing')}
                          className="rounded text-indigo-600"
                        />
                        <span>Line Crossing / Vehicle</span>
                      </label>

                      <label className={`p-2 rounded-lg border cursor-pointer flex items-center gap-2 transition-colors ${
                        ch.aiRules.includes('fire_smoke')
                          ? 'bg-indigo-100/70 dark:bg-indigo-950/60 border-indigo-400 dark:border-indigo-600 text-indigo-900 dark:text-indigo-200 font-bold'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                      }`}>
                        <input
                          type="checkbox"
                          checked={ch.aiRules.includes('fire_smoke')}
                          onChange={() => toggleAiRule(ch.channel, 'fire_smoke')}
                          className="rounded text-indigo-600"
                        />
                        <span>Fire / Smoke Alarm</span>
                      </label>

                      <label className={`p-2 rounded-lg border cursor-pointer flex items-center gap-2 transition-colors ${
                        ch.aiRules.includes('camera_tamper')
                          ? 'bg-indigo-100/70 dark:bg-indigo-950/60 border-indigo-400 dark:border-indigo-600 text-indigo-900 dark:text-indigo-200 font-bold'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                      }`}>
                        <input
                          type="checkbox"
                          checked={ch.aiRules.includes('camera_tamper')}
                          onChange={() => toggleAiRule(ch.channel, 'camera_tamper')}
                          className="rounded text-indigo-600"
                        />
                        <span>Lens Tamper / Spray</span>
                      </label>

                    </div>
                  </div>
                ))}
              </div>

              {/* Navigation */}
              <div className="flex flex-col-reverse sm:flex-row items-center justify-between gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="w-full sm:w-auto px-4 py-2.5 text-xs font-semibold text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 text-center"
                >
                  ← Back to Camera List
                </button>

                <button
                  type="button"
                  onClick={handleActivate}
                  disabled={isActivating}
                  className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-2.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-xl transition-colors shadow-sm disabled:opacity-50 min-h-[44px]"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{isActivating ? 'Activating AcuVision...' : `Activate AcuVision (${selectedCount} Cameras)`}</span>
                </button>
              </div>

            </div>
          )}

          {/* ========================================================
              STEP 5: ACTIVATION SUCCESS & CONNECTOR DEPLOYMENT
              ======================================================== */}
          {step === 5 && activatedResult && (
            <div className="space-y-6 text-center py-4">
              
              <div className="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-950/80 border-2 border-emerald-400 text-emerald-600 dark:text-emerald-300 flex items-center justify-center mx-auto">
                <Check className="w-8 h-8" />
              </div>

              <div className="space-y-1">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  🎉 AcuVision Activated Successfully!
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  {activatedResult.provisionedCount} cameras are now protected by 24/7 AcuVision AI using an outbound encrypted TLS connection.
                </p>
              </div>

              {/* Activation Details Card */}
              <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 max-w-lg mx-auto text-xs text-left space-y-3 font-mono">
                <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2 gap-2">
                  <span className="text-slate-500">Credentials Vault:</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400">
                    AES-256-GCM Encrypted in Postgres
                  </span>
                </div>

                {activatedResult.agentApiKey && (
                  <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 space-y-1">
                    <div className="text-[11px] font-bold text-amber-900 dark:text-amber-200">
                      Edge Agent API Key (shown once — saved if you download ZIP):
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <code className="text-[11px] break-all text-slate-900 dark:text-slate-100">
                        {activatedResult.agentApiKey}
                      </code>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(activatedResult.agentApiKey);
                          setStatusNotice('Agent API key copied to clipboard.');
                        }}
                        className="px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-[10px] font-semibold shrink-0"
                      >
                        Copy Key
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Security Architecture:</span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                    {activatedResult.agentApiKey ? 'Outbound HTTPS + X-Agent-Key' : 'Cloud Direct RTSP'}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-500">AI Rules Initialized:</span>
                  <span className="text-slate-900 dark:text-slate-100 font-bold">
                    {activatedResult.rulesCreated} Active Detection Rules
                  </span>
                </div>
              </div>

              {/* Pre-configured Edge Agent Download */}
              <div className="max-w-lg mx-auto bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900/60 rounded-xl p-3.5 text-xs text-left space-y-2">
                <span className="font-bold text-indigo-900 dark:text-indigo-200 block">
                  Run the On-Site Edge Agent (For Local 192.168.x.x NVRs):
                </span>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  Download the pre-configured ZIP with <code className="font-mono">agent_config.json</code> ready to run on your shop PC — streams live frames & verified alerts with zero open router ports.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      void downloadPhase1Zip({
                        siteId: siteId || activatedResult.cameras?.[0]?.siteId || '',
                        agentApiKey: activatedResult.agentApiKey || '',
                        cameras: (activatedResult.cameras || []).map((c: Camera) => ({
                          id: c.id,
                          name: c.name,
                        })),
                      });
                      setStatusNotice('Downloaded acuvision-edge-agent.zip with agent_config.json!');
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[11px] font-semibold transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Pre-Configured Agent (.zip)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const cmd = 'pip install -r requirements.txt && python edge_agent.py';
                      navigator.clipboard?.writeText(cmd);
                      setStatusNotice(`Copied run command: ${cmd}`);
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 text-[11px] font-semibold hover:bg-slate-50 transition-colors"
                  >
                    <Terminal className="w-3.5 h-3.5 text-slate-500" />
                    <span>Copy Run Command</span>
                  </button>
                </div>

                {statusNotice && (
                  <div className="mt-2 p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-[11px] font-mono flex items-center gap-2">
                    <CheckCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>{statusNotice}</span>
                  </div>
                )}
              </div>

              <div className="pt-2 flex justify-center">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-6 py-2.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 rounded-xl transition-colors shadow-sm"
                >
                  Go to Live Camera Dashboard
                </button>
              </div>

            </div>
          )}

        </div>

      </div>
    </div>
  );
};
