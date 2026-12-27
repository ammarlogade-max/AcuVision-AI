import React, { useState, useEffect } from 'react';
import { X, Camera as CameraIcon, Check, AlertCircle, RefreshCw, Eye, EyeOff, Radio } from 'lucide-react';
import { Camera } from '../types/index.ts';
import { apiFetch } from '../utils/api.ts';

interface AddCameraModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddCamera: (camera: Camera) => void;
  onSwitchToConnector?: () => void;
}

export const AddCameraModal: React.FC<AddCameraModalProps> = ({ 
  isOpen, 
  onClose, 
  onAddCamera,
  onSwitchToConnector 
}) => {
  const [name, setName] = useState('');
  const [brand, setBrand] = useState<'hikvision' | 'cpplus' | 'dahua' | 'other'>('hikvision');
  const [ipAddress, setIpAddress] = useState('');
  const [port, setPort] = useState('554');
  const [channel, setChannel] = useState(1);
  const [streamType, setStreamType] = useState<'sub' | 'main'>('sub');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [location, setLocation] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<'idle' | 'success' | 'failed'>('idle');

  // Auto-generate correct RTSP URL according to manufacturer specs
  const generateRtspUrl = () => {
    const userPass = username ? `${username}:${password}@` : '';
    if (brand === 'hikvision') {
      // Hikvision channel format: 101 = main channel 1, 102 = sub channel 1
      const chanCode = streamType === 'sub' ? `${channel}02` : `${channel}01`;
      return `rtsp://${userPass}${ipAddress}:${port}/Streaming/Channels/${chanCode}`;
    } else if (brand === 'cpplus' || brand === 'dahua') {
      // Dahua / CP Plus format: subtype 0 = main, subtype 1 = sub
      const subCode = streamType === 'sub' ? 1 : 0;
      return `rtsp://${userPass}${ipAddress}:${port}/cam/realmonitor?channel=${channel}&subtype=${subCode}`;
    } else {
      return `rtsp://${userPass}${ipAddress}:${port}/live/${streamType}`;
    }
  };

  const rtspUrl = generateRtspUrl();
  const [testMessage, setTestMessage] = useState<string>('');

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult('idle');
    setTestMessage('');
    try {
      const res = await apiFetch('/api/test-rtsp-connection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rtspUrl }),
      });
      const data = await res.json();
      setTesting(false);
      if (data.connected) {
        setTestResult('success');
        setTestMessage(data.message || `RTSP port ${data.port} reachable (${data.latencyMs}ms latency)`);
      } else {
        setTestResult('failed');
        setTestMessage(data.error || 'Connection failed: Target DVR host unreachable');
      }
    } catch (err: any) {
      setTesting(false);
      setTestResult('failed');
      setTestMessage(err.message || 'Network request failed');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const newCam: Camera = {
      id: `cam-${Date.now()}`,
      name: name || `${brand === 'hikvision' ? 'Hikvision' : 'CP Plus'} Cam ${channel}`,
      brand,
      ipAddress,
      port: parseInt(port, 10) || 554,
      channel,
      streamType,
      rtspUrl,
      location,
      status: 'online',
      resolution: streamType === 'sub' ? '640x360 (sub-stream)' : '1920x1080 (main)',
      fps: 4,
      lastHeartbeat: 'Just now',
      siteId: 'site-01'
    };
    onAddCamera(newCam);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-4 animate-in fade-in duration-200">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-800 bg-slate-950/60 gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 shrink-0">
              <CameraIcon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-semibold text-slate-100 truncate">Add Camera / DVR Channel</h2>
              <p className="text-[11px] sm:text-xs text-slate-400 truncate">Supports Hikvision & CP Plus / Dahua RTSP</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="flex items-center justify-center min-w-[38px] min-h-[38px] text-slate-300 hover:text-white rounded-xl bg-slate-800 border border-slate-700/60 transition-colors shrink-0"
            title="Close"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-4 sm:p-6 overflow-y-auto space-y-4 text-xs flex-1">
          
          {/* AcuVision Connector Recommendation */}
          {onSwitchToConnector && (
            <div className="p-3 bg-indigo-950/40 border border-indigo-800/80 rounded-xl flex items-center justify-between gap-3 text-xs">
              <div>
                <span className="font-bold text-indigo-300 block">
                  💡 Recommended: 1-Click AcuVision Connector
                </span>
                <span className="text-[11px] text-slate-400">
                  Auto-discover all 16 cameras on your NVR without typing RTSP URLs or exposing ports.
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSwitchToConnector();
                }}
                className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-lg text-xs shrink-0 transition-colors shadow-xs"
              >
                Use Connector →
              </button>
            </div>
          )}
          
          {/* Brand Presets */}
          <div>
            <label className="block font-medium text-slate-300 mb-2">Camera / DVR Manufacturer</label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setBrand('hikvision')}
                className={`p-3 rounded-lg border text-left transition-all ${
                  brand === 'hikvision'
                    ? 'border-indigo-500 bg-indigo-950/30 text-indigo-200 ring-1 ring-indigo-500/50'
                    : 'border-slate-800 bg-slate-950 hover:border-slate-700 text-slate-400'
                }`}
              >
                <div className="font-semibold text-slate-200">Hikvision</div>
                <div className="text-[11px] text-slate-400 mt-0.5">ISAPI / Streaming</div>
              </button>

              <button
                type="button"
                onClick={() => setBrand('cpplus')}
                className={`p-3 rounded-lg border text-left transition-all ${
                  brand === 'cpplus'
                    ? 'border-indigo-500 bg-indigo-950/30 text-indigo-200 ring-1 ring-indigo-500/50'
                    : 'border-slate-800 bg-slate-950 hover:border-slate-700 text-slate-400'
                }`}
              >
                <div className="font-semibold text-slate-200">CP Plus</div>
                <div className="text-[11px] text-slate-400 mt-0.5">Dahua Hardware / ONVIF</div>
              </button>

              <button
                type="button"
                onClick={() => setBrand('other')}
                className={`p-3 rounded-lg border text-left transition-all ${
                  brand === 'other'
                    ? 'border-indigo-500 bg-indigo-950/30 text-indigo-200 ring-1 ring-indigo-500/50'
                    : 'border-slate-800 bg-slate-950 hover:border-slate-700 text-slate-400'
                }`}
              >
                <div className="font-semibold text-slate-200">Generic RTSP</div>
                <div className="text-[11px] text-slate-400 mt-0.5">Any IP Camera</div>
              </button>
            </div>
          </div>

          {/* Camera Name & Location */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 font-medium mb-1">Camera Friendly Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Front Cash Counter"
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-medium mb-1">Physical Location</label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Main Entrance"
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          {/* IP, Port & Channel */}
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-1">
              <label className="block text-slate-300 font-medium mb-1">Local IP Address</label>
              <input
                type="text"
                required
                value={ipAddress}
                onChange={(e) => setIpAddress(e.target.value)}
                placeholder="e.g. 192.168.1.64 or DDNS/IP"
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 font-mono text-xs focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-slate-300 font-medium">RTSP Port</label>
                <span className="text-[10px] text-indigo-400 font-mono">Default: 554</span>
              </div>
              <input
                type="number"
                value={port}
                onChange={(e) => setPort(e.target.value)}
                placeholder="554"
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 font-mono text-xs focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-medium mb-1">DVR Channel #</label>
              <select
                value={channel}
                onChange={(e) => setChannel(Number(e.target.value))}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
              >
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 16].map((ch) => (
                  <option key={ch} value={ch}>
                    Channel {ch}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Stream Type: Sub-stream vs Main */}
          <div>
            <label className="block text-slate-300 font-medium mb-1.5">Stream Resolution for AI Detection</label>
            <div className="grid grid-cols-2 gap-2">
              <label
                onClick={() => setStreamType('sub')}
                className={`flex items-center gap-2 p-2.5 rounded-lg border cursor-pointer transition-colors ${
                  streamType === 'sub'
                    ? 'border-indigo-500 bg-indigo-950/20 text-indigo-300'
                    : 'border-slate-800 bg-slate-950 text-slate-400'
                }`}
              >
                <Radio className={`w-3.5 h-3.5 ${streamType === 'sub' ? 'text-indigo-400' : 'text-slate-600'}`} />
                <div>
                  <div className="font-semibold text-slate-200">Sub-stream (Recommended)</div>
                  <div className="text-[10px] text-slate-400">Low CPU usage (&lt; 4% on laptop), 640x360 @ 4 fps</div>
                </div>
              </label>

              <label
                onClick={() => setStreamType('main')}
                className={`flex items-center gap-2 p-2.5 rounded-lg border cursor-pointer transition-colors ${
                  streamType === 'main'
                    ? 'border-indigo-500 bg-indigo-950/20 text-indigo-300'
                    : 'border-slate-800 bg-slate-950 text-slate-400'
                }`}
              >
                <Radio className={`w-3.5 h-3.5 ${streamType === 'main' ? 'text-indigo-400' : 'text-slate-600'}`} />
                <div>
                  <div className="font-semibold text-slate-200">Main-stream (1080p)</div>
                  <div className="text-[10px] text-slate-400">High bandwidth, higher CPU load</div>
                </div>
              </label>
            </div>
          </div>

          {/* Read-Only Credentials */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 font-medium mb-1">RTSP Username (Read-Only)</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="admin"
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-medium mb-1">RTSP Password</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-indigo-500 pr-8"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                >
                  {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          </div>

          {/* Generated RTSP URL */}
          <div className="p-3 bg-slate-950 rounded-lg border border-slate-800">
            <div className="flex items-center justify-between mb-1">
              <span className="font-medium text-slate-300">Generated RTSP Endpoint:</span>
              <span className="text-[10px] text-emerald-400 font-mono">Ready for Edge Agent</span>
            </div>
            <div className="font-mono text-[11px] text-slate-400 break-all bg-slate-900/80 p-2 rounded border border-slate-800/80">
              {rtspUrl}
            </div>
          </div>

          {/* Test Stream Connection */}
          <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {testResult === 'success' ? (
                  <div className="flex items-center gap-1.5 text-emerald-400 text-xs">
                    <Check className="w-4 h-4 shrink-0" />
                    <span className="font-semibold">Stream Verified: RTSP handshake OK</span>
                  </div>
                ) : testResult === 'failed' ? (
                  <div className="flex items-center gap-1.5 text-rose-400 text-xs">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span className="font-semibold">Connection Failed</span>
                  </div>
                ) : (
                  <span className="text-slate-400 text-xs">Test local RTSP stream connection (TCP port {port})</span>
                )}
              </div>

              <button
                type="button"
                onClick={handleTestConnection}
                disabled={testing}
                className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition-colors shrink-0 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${testing ? 'animate-spin' : ''}`} />
                {testing ? 'Testing...' : 'Test RTSP Socket'}
              </button>
            </div>

            {testMessage && (
              <p className={`text-[11px] font-mono leading-relaxed p-2 rounded ${testResult === 'success' ? 'bg-emerald-950/40 text-emerald-300 border border-emerald-800/60' : 'bg-rose-950/40 text-rose-300 border border-rose-800/60'}`}>
                {testMessage}
              </p>
            )}
          </div>

          {/* Action buttons */}
          <div className="pt-3 flex flex-col-reverse sm:flex-row items-center justify-end gap-2 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto px-4 py-2.5 text-xs font-medium text-slate-400 hover:text-slate-200 transition-colors text-center"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="w-full sm:w-auto px-5 py-2.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-xl transition-colors shadow-sm min-h-[44px] flex items-center justify-center"
            >
              Add Camera & Begin Monitoring
            </button>
          </div>

        </form>

      </div>
    </div>
  );
};
