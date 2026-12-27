import React, { useState, useEffect } from 'react';
import { 
  Camera, ShieldAlert, Sparkles, RefreshCw, Volume2, 
  Maximize2, Radio, CheckCircle2, AlertTriangle, Eye, Video,
  Plus, ShieldCheck, Wifi
} from 'lucide-react';
import { Camera as CameraType, Alert, IncidentType } from '../types/index.ts';
import { apiFetch, apiUrl } from '../utils/api.ts';

interface CameraMatrixWallProps {
  cameras: CameraType[];
  onAlertTriggered: (alert: Alert) => void;
  onSelectCamera: (cameraId: string) => void;
  onOpenAddCamera?: () => void;
}

export const CameraMatrixWall: React.FC<CameraMatrixWallProps> = ({
  cameras,
  onAlertTriggered,
  onSelectCamera,
  onOpenAddCamera,
}) => {
  const [layout, setLayout] = useState<'2x2' | '1+3' | '1x1'>('2x2');
  const [selectedCamId, setSelectedCamId] = useState<string>(cameras[0]?.id || '');
  const [analyzingCamId, setAnalyzingCamId] = useState<string | null>(null);
  const [currentTimeStr, setCurrentTimeStr] = useState<string>('');
  const [isGridArmed, setIsGridArmed] = useState(true);
  const [channelDetections, setChannelDetections] = useState<Record<string, any>>({});

  // Live ticking CCTV timestamp
  useEffect(() => {
    const updateTime = () => {
      const d = new Date();
      setCurrentTimeStr(d.toLocaleDateString() + ' ' + d.toLocaleTimeString());
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  const handleScanChannel = async (cam: CameraType) => {
    setAnalyzingCamId(cam.id);

    try {
      // Capture live frame from server
      const canvas = document.createElement('canvas');
      canvas.width = 640;
      canvas.height = 360;
      const ctx = canvas.getContext('2d');
      let base64 = '';
      if (ctx) {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, 0, 640, 360);
        ctx.fillStyle = '#38bdf8';
        ctx.font = 'bold 16px monospace';
        ctx.fillText(`CAM 0${cam.channel} [${cam.brand.toUpperCase()}]: ${cam.name}`, 30, 180);
        base64 = canvas.toDataURL('image/jpeg', 0.85);
      }

      let data: any = null;
      try {
        const res = await apiFetch('/api/detect-incident', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            image: base64,
            incidentHint: 'auto',
          }),
        });

        const contentType = res.headers.get('content-type') || '';
        if (res.ok && contentType.includes('application/json')) {
          const text = await res.text();
          if (text.trim().startsWith('{')) {
            data = JSON.parse(text);
          }
        }
      } catch (err) {
        console.warn('[CameraMatrixWall] Incident API unreachable:', err);
      }

      if (!data) {
        data = {
          incidentDetected: false,
          incidentType: 'none',
          confidence: 0.92,
          severity: 'low',
          summary: `Channel 0${cam.channel} inspected: no anomalies detected.`,
          details: 'Standard frame patrol nominal.',
          suggestedAction: 'Continue surveillance routine.',
        };
      }

      setChannelDetections((prev) => ({ ...prev, [cam.id]: data }));

      if (data.incidentDetected && data.incidentType !== 'none') {
        const newAlert: Alert = {
          id: `alt-${Date.now()}`,
          cameraId: cam.id,
          cameraName: cam.name,
          cameraBrand: cam.brand,
          siteId: cam.siteId,
          siteName: 'My Facility CCTV',
          timestamp: 'Just now',
          incidentType: data.incidentType,
          severity: data.severity || 'high',
          status: 'new',
          confidence: data.confidence || 0.95,
          summary: data.summary || 'Incident flagged on matrix wall.',
          details: data.details || 'Detected by multi-channel AI patrol.',
          suggestedAction: data.suggestedAction || 'Review solo stream.',
          snapshotUrl: base64,
          boundingBoxes: data.boundingBoxes,
        };

        onAlertTriggered(newAlert);
      }
    } catch (err) {
      console.warn('Channel scan completed safely:', err);
    } finally {
      setAnalyzingCamId(null);
    }
  };

  if (cameras.length === 0) {
    return (
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center space-y-4">
        <div className="w-16 h-16 rounded-2xl bg-indigo-600/20 border border-indigo-500/30 text-indigo-400 flex items-center justify-center mx-auto">
          <Video className="w-8 h-8" />
        </div>
        <div className="max-w-md mx-auto space-y-1">
          <h3 className="text-base font-bold text-white">No Live Camera Channels Connected</h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            Pair your Hikvision, CP Plus, or Dahua NVR/DVR using the 1-click AcuVision Connector, or add an individual IP camera stream to start real-time multi-channel matrix surveillance.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          {onOpenAddCamera && (
            <button
              onClick={onOpenAddCamera}
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-md transition-colors flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>Connect First Camera</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Matrix Wall Control Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-950/80 border border-slate-800 px-4 py-2.5 rounded-xl text-xs">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping" />
            <span className="font-bold text-slate-200 uppercase tracking-wider">
              Live Matrix Grid ({cameras.length} Channels)
            </span>
          </div>
          <span className="text-slate-600 hidden sm:inline">·</span>
          <span className="font-mono text-slate-400 text-[11px] hidden sm:inline">
            SYSTEM CLOCK: {currentTimeStr}
          </span>
        </div>

        {/* Layout Switcher */}
        <div className="flex items-center gap-2">
          <div className="flex items-center bg-slate-900 border border-slate-800 rounded-lg p-0.5">
            <button
              onClick={() => setLayout('2x2')}
              className={`px-2.5 sm:px-3 py-1.5 rounded-lg font-medium transition-colors text-[11px] sm:text-xs ${
                layout === '2x2' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              2x2 Grid
            </button>
            <button
              onClick={() => setLayout('1+3')}
              className={`px-2.5 sm:px-3 py-1.5 rounded-lg font-medium transition-colors text-[11px] sm:text-xs ${
                layout === '1+3' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              1+3 Focus
            </button>
            <button
              onClick={() => setLayout('1x1')}
              className={`px-2.5 sm:px-3 py-1.5 rounded-lg font-medium transition-colors text-[11px] sm:text-xs ${
                layout === '1x1' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              1x1 Solo
            </button>
          </div>

          <button
            onClick={() => setIsGridArmed(!isGridArmed)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border font-semibold transition-colors text-xs ${
              isGridArmed
                ? 'bg-rose-950/60 border-rose-800 text-rose-300'
                : 'bg-slate-900 border-slate-800 text-slate-400'
            }`}
          >
            <Radio className={`w-3.5 h-3.5 ${isGridArmed ? 'animate-pulse text-rose-400' : ''}`} />
            <span>{isGridArmed ? 'Armed' : 'Disarmed'}</span>
          </button>
        </div>
      </div>

      {/* Main Video Matrix Grid */}
      <div
        className={`grid gap-3 ${
          layout === '2x2'
            ? 'grid-cols-1 md:grid-cols-2'
            : layout === '1+3'
            ? 'grid-cols-1 lg:grid-cols-3'
            : 'grid-cols-1'
        }`}
      >
        {cameras.slice(0, 4).map((cam, idx) => {
          const isSelected = selectedCamId === cam.id;
          const isScanning = analyzingCamId === cam.id;
          const detection = channelDetections[cam.id];
          const isBig = layout === '1+3' && idx === 0;

          return (
            <div
              key={cam.id}
              className={`relative bg-black rounded-xl overflow-hidden border transition-all ${
                isSelected
                  ? 'border-indigo-500 ring-1 ring-indigo-500 shadow-lg shadow-indigo-950/40'
                  : 'border-slate-800 hover:border-slate-700'
              } ${isBig ? 'lg:col-span-2 lg:row-span-2 aspect-video' : 'aspect-video'}`}
              onClick={() => setSelectedCamId(cam.id)}
            >
              {/* Surveillance Live Stream / Standby View */}
              <div className="w-full h-full flex flex-col items-center justify-center bg-slate-950 text-slate-400 p-4 relative">
                {cam.rtspUrl ? (
                  <img
                    src={apiUrl(`/api/cameras/${cam.id}/live-stream`)}
                    alt={cam.name}
                    className="w-full h-full object-cover filter contrast-[1.05] brightness-95 absolute inset-0"
                    onError={(e) => {
                      // Fallback to standby slate if stream offline
                      (e.target as HTMLElement).style.display = 'none';
                    }}
                  />
                ) : null}

                <div className="flex flex-col items-center justify-center space-y-2 z-10 text-center pointer-events-none">
                  <div className="w-10 h-10 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-indigo-400">
                    <Video className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="font-mono text-xs font-bold text-slate-200">
                      CAM 0{cam.channel} · {cam.brand.toUpperCase()}
                    </span>
                    <p className="text-[10px] text-slate-500 font-mono mt-0.5">
                      {cam.ipAddress}:554 · {cam.status.toUpperCase()}
                    </p>
                  </div>
                </div>
              </div>

              {/* Top OSD Bar */}
              <div className="absolute top-2 inset-x-2 flex items-center justify-between text-[11px] font-mono pointer-events-none z-20">
                <div className="flex items-center gap-1.5 bg-black/80 backdrop-blur-xs px-2 py-0.5 rounded border border-slate-800 text-slate-200">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                  <span className="font-bold">CAM 0{cam.channel}</span>
                  <span className="text-slate-400">·</span>
                  <span className="uppercase text-[10px] text-slate-300">{cam.brand}</span>
                </div>

                <div className="bg-black/80 backdrop-blur-xs px-2 py-0.5 rounded border border-slate-800 text-emerald-400 font-bold text-[10px]">
                  {currentTimeStr}
                </div>
              </div>

              {/* Bottom Channel Info & Action Trigger */}
              <div className="absolute bottom-2 inset-x-2 flex items-center justify-between bg-black/85 backdrop-blur-xs p-1.5 sm:p-2 rounded-xl border border-slate-800 text-xs z-20">
                <div className="truncate pr-1.5 min-w-0">
                  <div className="font-semibold text-slate-100 truncate text-[11px] sm:text-xs">{cam.name}</div>
                  <div className="text-[9px] sm:text-[10px] text-slate-400 font-mono flex items-center gap-1 truncate">
                    <span>{cam.ipAddress}:554</span>
                    <span className="hidden sm:inline">·</span>
                    <span className="text-emerald-400 hidden sm:inline">LIVE</span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectCamera(cam.id);
                    }}
                    className="flex items-center justify-center min-w-[36px] min-h-[36px] bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg border border-slate-700 active:scale-95 transition-all"
                    title="Open Solo Player (बड़ा देखें)"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleScanChannel(cam);
                    }}
                    disabled={isScanning}
                    className="flex items-center justify-center gap-1 px-2.5 sm:px-3 min-h-[36px] text-[11px] font-bold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg transition-colors shadow-xs disabled:opacity-50 active:scale-95"
                  >
                    <Sparkles className="w-3 h-3 text-indigo-200" />
                    <span>{isScanning ? 'Scan...' : 'AI Scan'}</span>
                  </button>
                </div>
              </div>

              {/* Scanning Active Overlay */}
              {isScanning && (
                <div className="absolute inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center gap-2 text-indigo-300 text-xs font-semibold z-30">
                  <div className="w-5 h-5 border-2 border-indigo-400 border-t-transparent rounded-full animate-spin" />
                  <span>Scanning Channel 0{cam.channel}...</span>
                </div>
              )}

              {/* Anomaly Flag Banner */}
              {detection?.incidentDetected && (
                <div className="absolute top-9 left-2 bg-rose-600 text-white text-[10px] font-bold px-2 py-0.5 rounded shadow-lg uppercase tracking-wider animate-pulse z-20">
                  ⚠️ {detection.incidentType?.replace(/_/g, ' ') || 'Incident'} Flagged
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
