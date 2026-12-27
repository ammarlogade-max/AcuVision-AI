import React, { useState } from 'react';
import { X, Maximize2, Minimize2, Shield, RefreshCw, Radio, ArrowLeft, Wifi } from 'lucide-react';
import { Camera } from '../types/index.ts';
import { apiUrl } from '../utils/api.ts';

interface LiveStreamModalProps {
  camera: Camera | null;
  isOpen: boolean;
  onClose: () => void;
}

export const LiveStreamModal: React.FC<LiveStreamModalProps> = ({
  camera,
  isOpen,
  onClose,
}) => {
  const [streamKey, setStreamKey] = useState(Date.now());
  const [isFullscreen, setIsFullscreen] = useState(false);

  if (!isOpen || !camera) return null;

  const handleRefreshStream = () => {
    setStreamKey(Date.now());
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-4 bg-black/90 backdrop-blur-md animate-in fade-in duration-200">
      <div 
        className={`relative bg-slate-900 border border-slate-800 overflow-hidden shadow-2xl flex flex-col transition-all ${
          isFullscreen 
            ? 'w-full h-full rounded-none' 
            : 'w-full h-full sm:h-auto sm:max-h-[95vh] sm:rounded-2xl sm:max-w-4xl'
        }`}
      >
        
        {/* Stream Header (Touch-first mobile header with prominent Exit/Back button) */}
        <div className="flex items-center justify-between px-3 sm:px-4 py-3 bg-slate-950 border-b border-slate-800 shrink-0 gap-2">
          
          {/* Left: Mobile Exit / Back Button + Camera Title */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              onClick={onClose}
              className="flex items-center justify-center min-w-[44px] min-h-[44px] rounded-xl bg-slate-800/80 hover:bg-slate-700 active:bg-slate-600 text-slate-200 transition-colors border border-slate-700/60"
              title="Close Stream & Exit (बंद करें)"
              aria-label="Close Stream"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                <h3 className="text-xs sm:text-sm font-bold text-white truncate max-w-[150px] sm:max-w-xs">
                  {camera.name}
                </h3>
                <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-slate-800 text-slate-300 uppercase shrink-0">
                  CH-{camera.channel}
                </span>
              </div>
              <p className="text-[10px] text-emerald-400 font-mono hidden sm:block truncate mt-0.5">
                ● LIVE CLOUD INGEST · {camera.brand.toUpperCase()} · SUB-STREAM 4FPS
              </p>
            </div>
          </div>

          {/* Right Action Buttons with Touch-Friendly Hit Targets */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <button
              onClick={handleRefreshStream}
              className="flex items-center justify-center min-w-[40px] min-h-[40px] text-slate-300 hover:text-white bg-slate-800/60 hover:bg-slate-800 rounded-xl transition-colors border border-slate-700/50"
              title="Reconnect Stream"
              aria-label="Reconnect Stream"
            >
              <RefreshCw className="w-4 h-4" />
            </button>

            <button
              onClick={() => setIsFullscreen(!isFullscreen)}
              className="flex items-center justify-center min-w-[40px] min-h-[40px] text-slate-300 hover:text-white bg-slate-800/60 hover:bg-slate-800 rounded-xl transition-colors border border-slate-700/50"
              title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
              aria-label="Toggle Fullscreen"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            <button
              onClick={onClose}
              className="hidden sm:flex items-center justify-center min-w-[40px] min-h-[40px] text-slate-400 hover:text-white bg-slate-800/60 hover:bg-slate-800 rounded-xl transition-colors border border-slate-700/50"
              title="Close Stream"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Video Container - Responsive Aspect Ratio (Flex-1 on mobile fullscreen) */}
        <div className="relative flex-1 sm:aspect-video bg-black flex items-center justify-center overflow-hidden min-h-[220px]">
          {/* Live MJPEG Stream from Cloud Server FFmpeg */}
          <img
            key={streamKey}
            src={apiUrl(`/api/cameras/${camera.id}/live-stream?t=${streamKey}`)}
            alt={camera.name}
            className="w-full h-full object-contain select-none"
            onError={(e) => {
              console.warn('Stream reload fallback');
            }}
          />

          {/* Non-overlapping, Mobile-Optimized OSD Badge (Top-Left) */}
          <div className="absolute top-2 sm:top-3 left-2 sm:left-3 flex items-center gap-1.5 pointer-events-none">
            <span className="px-2 py-0.5 rounded bg-black/75 text-emerald-400 font-mono text-[10px] sm:text-[11px] backdrop-blur-sm border border-emerald-500/30 flex items-center gap-1 shadow-xs">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span>LIVE · 4 FPS</span>
            </span>
            <span className="hidden sm:inline-flex px-2 py-0.5 rounded bg-black/75 text-white font-mono text-[10px] backdrop-blur-sm border border-white/10">
              {camera.location} · {camera.resolution}
            </span>
          </div>

          {/* Clean Timestamp Watermark (Bottom-Right) */}
          <div className="absolute bottom-2 sm:bottom-3 right-2 sm:right-3 pointer-events-none">
            <span className="px-2 py-0.5 rounded bg-black/75 text-slate-300 font-mono text-[9px] sm:text-[10px] backdrop-blur-sm border border-white/10">
              {new Date().toLocaleTimeString()}
            </span>
          </div>

          {/* Mobile Fullscreen Exit Floating Button when in fullscreen mode */}
          {isFullscreen && (
            <button
              onClick={() => setIsFullscreen(false)}
              className="absolute top-2 right-2 sm:hidden z-20 flex items-center gap-1 px-3 py-1.5 rounded-xl bg-black/80 backdrop-blur-md text-white text-xs font-bold border border-white/20"
            >
              <Minimize2 className="w-3.5 h-3.5" />
              <span>Exit Fullscreen</span>
            </button>
          )}
        </div>

        {/* Stream Footer Info (Responsive, mobile friendly) */}
        <div className="px-3 sm:px-4 py-2.5 bg-slate-950 border-t border-slate-800 text-[11px] sm:text-xs text-slate-400 shrink-0">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-4">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono">
              <span><strong className="text-slate-300">Target:</strong> {camera.ipAddress}:{camera.port}</span>
              <span className="text-slate-600 hidden sm:inline">·</span>
              <span><strong className="text-slate-300">Rate:</strong> ~128 kbps (Sub-stream)</span>
              <span className="text-slate-600 hidden sm:inline">·</span>
              <span className="text-emerald-400">Zero Inbound Ports</span>
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-2 pt-1 sm:pt-0 border-t sm:border-0 border-slate-900">
              <span className="text-[10px] text-slate-500 font-mono">AcuVision Realtime Gateway</span>
              <button
                onClick={onClose}
                className="sm:hidden px-3 py-1 bg-slate-800 active:bg-slate-700 text-slate-200 rounded-lg text-xs font-bold"
              >
                Close (बंद करें)
              </button>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
};
