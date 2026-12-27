import React, { useState, useEffect } from 'react';
import { X, Maximize2, Minimize2, RefreshCw, ArrowLeft } from 'lucide-react';
import { Camera } from '../types/index.ts';
import { apiUrl } from '../utils/api.ts';

interface LiveStreamModalProps {
  camera: Camera | null;
  isOpen: boolean;
  onClose: () => void;
}

export const LiveStreamModal: React.FC<LiveStreamModalProps> = ({ camera, isOpen, onClose }) => {
  const [streamKey, setStreamKey] = useState(Date.now());
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen || !camera) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="live-stream-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-4 bg-black/90 backdrop-blur-xs"
    >
      <div
        className={`relative bg-[#111827] border border-slate-800 overflow-hidden shadow-2xl flex flex-col ${
          isFullscreen ? 'w-full h-full rounded-none' : 'w-full h-full sm:h-auto sm:max-h-[92vh] sm:rounded-xl sm:max-w-4xl'
        }`}
      >
        <div className="flex items-center justify-between px-4 py-3 bg-[#090d16] border-b border-slate-800 gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Close live stream"
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg bg-slate-800 text-slate-200 hover:bg-slate-700"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h3 id="live-stream-modal-title" className="text-sm font-bold text-white truncate">
                {camera.name} (CH-{camera.channel})
              </h3>
              <p className="text-[11px] font-mono text-emerald-400">
                LIVE · {camera.brand.toUpperCase()} · {camera.resolution}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setStreamKey(Date.now())}
              aria-label="Reconnect stream"
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg bg-slate-800 text-slate-200 hover:bg-slate-700"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setIsFullscreen(!isFullscreen)}
              aria-label="Toggle fullscreen"
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg bg-slate-800 text-slate-200 hover:bg-slate-700"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="hidden sm:flex min-w-[40px] min-h-[40px] items-center justify-center rounded-lg bg-slate-800 text-slate-300 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="relative flex-1 sm:aspect-video bg-black flex items-center justify-center overflow-hidden min-h-[240px]">
          <img
            key={streamKey}
            src={apiUrl(`/api/cameras/${camera.id}/live-stream?t=${streamKey}`, true)}
            alt={camera.name}
            className="w-full h-full object-contain select-none"
          />
        </div>
      </div>
    </div>
  );
};
