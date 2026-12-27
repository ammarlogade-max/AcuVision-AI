import React, { useState } from 'react';
import { 
  X, Check, AlertCircle, RefreshCw, Globe, Shield, Wifi, 
  HelpCircle, Eye, EyeOff, Camera as CameraIcon, Zap, Play 
} from 'lucide-react';
import { Camera } from '../types/index.ts';
import { apiFetch } from '../utils/api.ts';

interface CloudDirectSetupModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCameraAdded: (camera: Camera) => void;
  onSwitchToConnector?: () => void;
}

export const CloudDirectSetupModal: React.FC<CloudDirectSetupModalProps> = ({
  isOpen,
  onClose,
  onCameraAdded,
  onSwitchToConnector,
}) => {
  const [activeRouterTab, setActiveRouterTab] = useState<'jio' | 'airtel' | 'tplink' | 'dvr'>('jio');
  const [brand, setBrand] = useState<'hikvision' | 'cpplus'>('hikvision');
  const [publicIp, setPublicIp] = useState('');
  const [port, setPort] = useState(554);
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [channel, setChannel] = useState(1);
  const [cameraName, setCameraName] = useState('Front Cash Counter');
  const [location, setLocation] = useState('Main Store Entrance');
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [testResult, setTestResult] = useState<'idle' | 'success' | 'failed'>('idle');
  const [responseMsg, setResponseMsg] = useState('');
  const [snapshotPreview, setSnapshotPreview] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleTestAndConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!publicIp || !password) {
      setTestResult('failed');
      setResponseMsg('Please enter your shop Public IP / DDNS and DVR password.');
      return;
    }

    setLoading(true);
    setTestResult('idle');
    setResponseMsg('');
    setSnapshotPreview(null);

    try {
      const res = await apiFetch('/api/cameras/cloud-direct-setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          brand,
          publicIp: publicIp.trim(),
          port: Number(port),
          username: username.trim(),
          password,
          channel: Number(channel),
          name: cameraName.trim(),
          location: location.trim(),
          siteId: 'site-01',
        }),
      });

      const data = await res.json();

      if (res.ok && data.success) {
        setTestResult('success');
        setResponseMsg(`✓ ${data.message} (Latency: ${data.latencyMs}ms)`);
        if (data.snapshotBase64) {
          setSnapshotPreview(data.snapshotBase64);
        }
        onCameraAdded(data.camera);
      } else {
        setTestResult('failed');
        setResponseMsg(data.error || 'Connection failed.');
      }
    } catch (err: any) {
      setTestResult('failed');
      setResponseMsg('Network request failed. Ensure server is reachable.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto">
      <div className="relative w-full max-w-2xl bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl space-y-5 my-8">
        
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-indigo-600/20 text-indigo-400 rounded-xl border border-indigo-500/30">
              <Globe className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-slate-100">
                  Cloud-Direct RTSP Setup (Zero On-Site PC)
                </h3>
                <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-800">
                  PURE SOFTWARE
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Connect your customer's Hikvision or CP PLUS camera directly over the internet in 5 minutes.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* CERT-In Security Advisory on Port Forwarding */}
        <div className="p-3.5 bg-amber-950/40 border border-amber-800/80 rounded-xl text-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-bold text-amber-300 flex items-center gap-1.5">
              <Shield className="w-4 h-4 text-amber-400" />
              <span>Cybersecurity Advisory (CERT-In Standards)</span>
            </span>
            <span className="text-[10px] px-2 py-0.5 rounded bg-amber-900/60 text-amber-200 font-mono">
              High Attack Surface
            </span>
          </div>
          <p className="text-slate-300 text-[11px] leading-relaxed">
            Opening external port 554 exposes your camera network publicly to internet scans. 
            CERT-In recommends zero exposed inbound ports. We strongly recommend using the 
            <strong> AcuVision Connector (Outbound Encrypted)</strong> instead.
          </p>
          {onSwitchToConnector && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onSwitchToConnector();
              }}
              className="mt-1 w-full py-2 px-3 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-lg text-xs transition-colors flex items-center justify-center gap-1.5 shadow-sm"
            >
              <Zap className="w-3.5 h-3.5 text-amber-300" />
              <span>Switch to Recommended AcuVision Connector (Zero Port Forwarding)</span>
            </button>
          )}
        </div>

        {/* Step 1: On-Site Router Forwarding Instructions */}
        <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
              <Wifi className="w-3.5 h-3.5 text-indigo-400" />
              <span>Step 1: Ask friend on-site to add 1 Port Forward rule on Shop Wi-Fi</span>
            </span>
            <span className="text-[11px] text-amber-400 font-mono">1-Time 3-Min Task</span>
          </div>

          {/* Router Tabs */}
          <div className="flex gap-1 border-b border-slate-800/80 pb-2 text-[11px]">
            <button
              type="button"
              onClick={() => setActiveRouterTab('jio')}
              className={`px-2.5 py-1 rounded transition-colors ${activeRouterTab === 'jio' ? 'bg-indigo-600 text-white font-bold' : 'text-slate-400 hover:text-slate-200'}`}
            >
              JioFiber Router
            </button>
            <button
              type="button"
              onClick={() => setActiveRouterTab('airtel')}
              className={`px-2.5 py-1 rounded transition-colors ${activeRouterTab === 'airtel' ? 'bg-indigo-600 text-white font-bold' : 'text-slate-400 hover:text-slate-200'}`}
            >
              Airtel Xstream
            </button>
            <button
              type="button"
              onClick={() => setActiveRouterTab('tplink')}
              className={`px-2.5 py-1 rounded transition-colors ${activeRouterTab === 'tplink' ? 'bg-indigo-600 text-white font-bold' : 'text-slate-400 hover:text-slate-200'}`}
            >
              TP-Link / Other
            </button>
            <button
              type="button"
              onClick={() => setActiveRouterTab('dvr')}
              className={`px-2.5 py-1 rounded transition-colors ${activeRouterTab === 'dvr' ? 'bg-indigo-600 text-white font-bold' : 'text-slate-400 hover:text-slate-200'}`}
            >
              DVR IP & Sub-Stream
            </button>
          </div>

          <div className="text-[11px] text-slate-300 leading-relaxed font-mono bg-slate-900/60 p-2.5 rounded border border-slate-800/60">
            {activeRouterTab === 'jio' && (
              <p>
                1. Open phone browser on shop Wi-Fi & go to <span className="text-indigo-300 font-bold">192.168.29.1</span><br />
                2. Login with Jio router admin credentials.<br />
                3. Go to <span className="text-amber-300">Security → Port Forwarding → Add</span>.<br />
                4. Set: External Port: <span className="text-emerald-400 font-bold">554</span> | Internal Port: <span className="text-emerald-400 font-bold">554</span> | Protocol: <span className="text-emerald-400 font-bold">TCP</span> | Local IP: <span className="text-indigo-300 font-bold">DVR IP (e.g. 192.168.29.108)</span>. Click Save.
              </p>
            )}
            {activeRouterTab === 'airtel' && (
              <p>
                1. Open phone browser on shop Wi-Fi & go to <span className="text-indigo-300 font-bold">192.168.1.1</span><br />
                2. Login (default: admin / admin or router serial sticker).<br />
                3. Go to <span className="text-amber-300">Advanced → NAT / Virtual Server → Add New</span>.<br />
                4. Service Port: <span className="text-emerald-400 font-bold">554</span> | Internal: <span className="text-emerald-400 font-bold">554</span> | IP: <span className="text-indigo-300 font-bold">DVR Local IP</span> | Protocol: TCP. Click Save.
              </p>
            )}
            {activeRouterTab === 'tplink' && (
              <p>
                1. Go to <span className="text-indigo-300 font-bold">192.168.0.1</span> or <span className="text-indigo-300 font-bold">tplinkwifi.net</span><br />
                2. Navigate to <span className="text-amber-300">NAT Forwarding → Virtual Servers</span>.<br />
                3. Add rule for Port <span className="text-emerald-400 font-bold">554</span> pointing to DVR IP address.
              </p>
            )}
            {activeRouterTab === 'dvr' && (
              <p>
                • On the TV/monitor connected to DVR: Right Click → <span className="text-amber-300">Settings → Network → IPv4 Address</span> to see DVR IP.<br />
                • In <span className="text-amber-300">Encoding / Video Stream</span>, verify <span className="text-emerald-400 font-bold">Sub-Stream</span> is checked (Resolution: 640x360 or 704x480).
              </p>
            )}
          </div>
        </div>

        {/* Step 2: Form */}
        <form onSubmit={handleTestAndConnect} className="space-y-4 text-xs">
          
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-slate-300 font-medium mb-1">DVR / Camera Brand</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setBrand('hikvision')}
                  className={`p-2 rounded-lg border text-center font-medium transition-colors ${
                    brand === 'hikvision'
                      ? 'bg-rose-950/40 border-rose-500 text-rose-300 font-bold'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Hikvision
                </button>
                <button
                  type="button"
                  onClick={() => setBrand('cpplus')}
                  className={`p-2 rounded-lg border text-center font-medium transition-colors ${
                    brand === 'cpplus'
                      ? 'bg-amber-950/40 border-amber-500 text-amber-300 font-bold'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  CP PLUS / Dahua
                </button>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-slate-300 font-medium">Shop Public IP or DDNS</label>
                <span className="text-[10px] text-slate-400">Search "what is my ip"</span>
              </div>
              <input
                type="text"
                value={publicIp}
                onChange={(e) => setPublicIp(e.target.value)}
                placeholder="e.g. 103.21.200.45 or sharmastore.ddns.net"
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500 font-mono"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-slate-300 font-medium mb-1">RTSP Port</label>
              <input
                type="number"
                value={port}
                onChange={(e) => setPort(Number(e.target.value))}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-100 font-mono"
                required
              />
            </div>

            <div>
              <label className="block text-slate-300 font-medium mb-1">DVR Channel #</label>
              <select
                value={channel}
                onChange={(e) => setChannel(Number(e.target.value))}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-100"
              >
                {[1, 2, 3, 4, 5, 6, 7, 8].map((ch) => (
                  <option key={ch} value={ch}>
                    Channel {ch}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-slate-300 font-medium mb-1">DVR Username</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-100"
                required
              />
            </div>

            <div>
              <label className="block text-slate-300 font-medium mb-1">DVR Password</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="DVR Pass"
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-100 pr-8"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                >
                  {showPassword ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-slate-300 font-medium mb-1">Camera Display Name</label>
              <input
                type="text"
                value={cameraName}
                onChange={(e) => setCameraName(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-100"
                required
              />
            </div>

            <div>
              <label className="block text-slate-300 font-medium mb-1">Camera Location</label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-100"
                required
              />
            </div>
          </div>

          {/* Test & Verification Status Box */}
          {responseMsg && (
            <div className={`p-3 rounded-lg border text-xs font-mono leading-relaxed ${
              testResult === 'success' 
                ? 'bg-emerald-950/40 text-emerald-300 border-emerald-800/80' 
                : 'bg-rose-950/40 text-rose-300 border-rose-800/80'
            }`}>
              <div className="flex items-start gap-2">
                {testResult === 'success' ? (
                  <Check className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <div>
                  <p className="font-semibold">{responseMsg}</p>
                </div>
              </div>
            </div>
          )}

          {/* Live Snapshot Preview from Remote Store */}
          {snapshotPreview && (
            <div className="p-3 bg-slate-950 rounded-xl border border-emerald-800/60 space-y-2">
              <div className="flex items-center justify-between text-xs text-emerald-400 font-semibold">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  Live Frame Received from Customer Store!
                </span>
                <span className="text-[10px] font-mono text-slate-400">Sub-Stream 4 FPS</span>
              </div>
              <div className="rounded-lg overflow-hidden border border-slate-800 aspect-video bg-black max-h-48 relative">
                <img
                  src={snapshotPreview}
                  alt="Live On-Site Snapshot"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          )}

          {/* Footer Actions */}
          <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-400 hover:text-slate-200 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg transition-colors shadow-sm disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              {loading ? 'Testing Port 554 & Grabbing Stream...' : 'Verify & Activate 24/7 Cloud AI'}
            </button>
          </div>

        </form>

      </div>
    </div>
  );
};
