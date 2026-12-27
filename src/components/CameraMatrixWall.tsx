import React, { useState, useEffect } from 'react';
import { Sparkles, Maximize2, Video, Plus, AlertCircle } from 'lucide-react';
import { Camera as CameraType, Alert } from '../types/index.ts';
import { apiFetch, apiUrl } from '../utils/api.ts';

interface CameraMatrixWallProps {
  cameras: CameraType[];
  onAlertTriggered: (alert: Alert) => void;
  onSelectCamera: (cameraId: string) => void;
  onOpenAddCamera?: () => void;
}

const LiveClock: React.FC = () => {
  const [now, setNow] = useState(() => new Date().toLocaleTimeString());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date().toLocaleTimeString()), 1000);
    return () => clearInterval(id);
  }, []);
  return <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">{now}</span>;
};

export const CameraMatrixWall: React.FC<CameraMatrixWallProps> = ({
  cameras,
  onAlertTriggered,
  onSelectCamera,
  onOpenAddCamera,
}) => {
  const [layout, setLayout] = useState<'2x2' | '1+3' | '1x1'>('2x2');
  const [analyzingCamId, setAnalyzingCamId] = useState<string | null>(null);
  const [channelDetections, setChannelDetections] = useState<Record<string, any>>({});

  const handleScanChannel = async (cam: CameraType) => {
    setAnalyzingCamId(cam.id);
    try {
      const snapRes = await apiFetch(`/api/cameras/${cam.id}/snapshot`);
      if (!snapRes.ok) {
        throw new Error('Could not capture snapshot from camera');
      }
      const ctype = snapRes.headers.get('content-type') || '';
      if (!ctype.includes('image/jpeg') && !ctype.includes('image/png')) {
        throw new Error('Camera is awaiting live RTSP signal (standby feed cannot be scanned).');
      }
      const blob = await snapRes.blob();
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to encode snapshot'));
        reader.readAsDataURL(blob);
      });

      const res = await apiFetch('/api/detect-incident', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: base64, incidentHint: 'auto' }),
      });

      if (!res.ok) {
        throw new Error(`Detection server returned HTTP ${res.status}`);
      }
      const data = await res.json();
      setChannelDetections((prev) => ({ ...prev, [cam.id]: data }));

      if (data.incidentDetected && data.incidentType !== 'none') {
        onAlertTriggered({
          id: `alt-${Date.now()}`,
          cameraId: cam.id,
          cameraName: cam.name,
          cameraBrand: cam.brand,
          siteId: cam.siteId || 'site-01',
          siteName: 'Monitored Facility',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          incidentType: data.incidentType,
          severity: data.severity || 'high',
          status: 'new',
          confidence: data.confidence || 0.9,
          summary: data.summary,
          details: data.details,
          suggestedAction: data.suggestedAction,
          snapshotUrl: base64,
          boundingBoxes: data.boundingBoxes,
        });
      }
    } catch (err: any) {
      setChannelDetections((prev) => ({
        ...prev,
        [cam.id]: {
          incidentDetected: false,
          analysisError: true,
          summary: err?.message || 'Camera snapshot unavailable.',
        },
      }));
    } finally {
      setAnalyzingCamId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-[#090d16] p-1 rounded-lg border border-slate-200 dark:border-slate-800 text-xs">
            {(['2x2', '1+3', '1x1'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setLayout(mode)}
                className={`px-2.5 py-1.5 rounded-md font-mono font-semibold ${
                  layout === mode
                    ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
          <LiveClock />
        </div>

        {onOpenAddCamera && (
          <button
            type="button"
            onClick={onOpenAddCamera}
            className="px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Camera</span>
          </button>
        )}
      </div>

      {cameras.length === 0 ? (
        <div className="p-10 text-center bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
          <Video className="w-8 h-8 text-slate-400 mx-auto" />
          <div className="text-sm font-semibold text-slate-900 dark:text-white">No Cameras Added Yet</div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Connect an RTSP camera, on-site Edge Agent, or use your device webcam in Single Camera view.
          </p>
        </div>
      ) : (
        <div
          className={`grid gap-3 ${
            layout === '1x1' ? 'grid-cols-1' : layout === '1+3' ? 'grid-cols-1 lg:grid-cols-3' : 'grid-cols-1 md:grid-cols-2'
          }`}
        >
          {cameras.map((cam, idx) => {
            const det = channelDetections[cam.id];
            const isScanning = analyzingCamId === cam.id;
            const isBig = layout === '1+3' && idx === 0;

            return (
              <div
                key={cam.id}
                className={`relative bg-slate-950 rounded-xl overflow-hidden border border-slate-800 aspect-video ${
                  isBig ? 'lg:col-span-2 lg:row-span-2' : ''
                }`}
              >
                {cam.rtspUrl ? (
                  <img
                    src={apiUrl(`/api/cameras/${cam.id}/live-stream`, true)}
                    alt={cam.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center text-slate-500 text-xs p-4 text-center">
                    <Video className="w-6 h-6 mb-1.5" />
                    <span className="font-semibold text-slate-300">{cam.name}</span>
                    <span className="text-[11px] font-mono">{cam.resolution}</span>
                  </div>
                )}

                <div className="absolute top-2.5 left-2.5 px-2 py-1 rounded bg-black/75 text-white text-[11px] font-mono">
                  CH {cam.channel} · {cam.name}
                </div>

                <div className="absolute bottom-2.5 inset-x-2.5 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleScanChannel(cam)}
                    disabled={isScanning}
                    className="px-2.5 py-1.5 rounded-lg bg-blue-600/90 hover:bg-blue-600 text-white text-[11px] font-semibold flex items-center gap-1 disabled:opacity-50"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>{isScanning ? 'Scanning...' : 'Scan Frame'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onSelectCamera(cam.id)}
                    aria-label={`Open ${cam.name} full player`}
                    className="p-1.5 rounded-lg bg-black/75 text-slate-200 hover:text-white"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {det && (
                  <div
                    className={`absolute top-2.5 right-2.5 px-2 py-1 rounded text-[10px] font-semibold max-w-[55%] truncate ${
                      det.incidentDetected
                        ? 'bg-rose-600 text-white'
                        : det.analysisError
                        ? 'bg-amber-600 text-white flex items-center gap-1'
                        : 'bg-emerald-600/90 text-white'
                    }`}
                    title={det.summary}
                  >
                    {det.analysisError && <AlertCircle className="w-3 h-3 shrink-0" />}
                    <span>{det.summary}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
