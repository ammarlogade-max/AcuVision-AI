import React, { useState, useEffect } from 'react';
import { Crosshair, RotateCcw, Undo2, Save, CheckCircle2, AlertCircle, Clock } from 'lucide-react';
import { Camera } from '../types/index.ts';
import { apiUrl } from '../utils/api.ts';

interface RestrictedZoneEditorProps {
  cameras: Camera[];
  onSaveZone: (
    cameraId: string,
    points: Array<{ x: number; y: number }>,
    name: string,
    curfewStart: string,
    curfewEnd: string
  ) => Promise<void> | void;
}

const DEFAULT_ZONE: Array<{ x: number; y: number }> = [
  { x: 15, y: 25 },
  { x: 85, y: 25 },
  { x: 85, y: 80 },
  { x: 15, y: 80 },
];

export const RestrictedZoneEditor: React.FC<RestrictedZoneEditorProps> = ({ cameras, onSaveZone }) => {
  const [selectedCamId, setSelectedCamId] = useState<string>(cameras[0]?.id || '');
  const selectedCam = cameras.find((c) => c.id === selectedCamId) || cameras[0];

  const [points, setPoints] = useState<Array<{ x: number; y: number }>>(
    selectedCam?.zonePoints?.length ? selectedCam.zonePoints : DEFAULT_ZONE
  );
  const [zoneName, setZoneName] = useState('Cash Counter / Entry Zone');
  const [curfewStart, setCurfewStart] = useState('22:00');
  const [curfewEnd, setCurfewEnd] = useState('06:00');
  const [isSaving, setIsSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!selectedCam && cameras[0]) {
      setSelectedCamId(cameras[0].id);
    }
  }, [cameras, selectedCam]);

  useEffect(() => {
    if (selectedCam?.zonePoints && selectedCam.zonePoints.length >= 3) {
      setPoints(selectedCam.zonePoints);
    } else {
      setPoints(DEFAULT_ZONE);
    }
    setSaveFeedback(null);
  }, [selectedCam?.id]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (points.length >= 8) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, Math.round(((e.clientX - rect.left) / rect.width) * 100)));
    const y = Math.max(0, Math.min(100, Math.round(((e.clientY - rect.top) / rect.height) * 100)));
    setPoints((prev) => [...prev, { x, y }]);
    setSaveFeedback(null);
  };

  const handleUndo = () => {
    if (points.length <= 3) return;
    setPoints((prev) => prev.slice(0, -1));
    setSaveFeedback(null);
  };

  const handleReset = () => {
    setPoints(DEFAULT_ZONE);
    setSaveFeedback(null);
  };

  const handlePresetSelect = (preset: 'counter' | 'doorway' | 'perimeter') => {
    if (preset === 'counter') {
      setZoneName('Cash Counter Zone');
      setPoints([
        { x: 25, y: 35 },
        { x: 75, y: 35 },
        { x: 75, y: 85 },
        { x: 25, y: 85 },
      ]);
    } else if (preset === 'doorway') {
      setZoneName('Entry Door Tripwire');
      setPoints([
        { x: 10, y: 70 },
        { x: 90, y: 70 },
        { x: 90, y: 82 },
        { x: 10, y: 82 },
      ]);
    } else {
      setZoneName('Full Perimeter Zone');
      setPoints([
        { x: 10, y: 15 },
        { x: 90, y: 15 },
        { x: 90, y: 90 },
        { x: 10, y: 90 },
      ]);
    }
    setSaveFeedback(null);
  };

  const handleSave = async () => {
    if (!selectedCam) return;
    setIsSaving(true);
    setSaveFeedback(null);
    try {
      await onSaveZone(selectedCam.id, points, zoneName, curfewStart, curfewEnd);
      setSaveFeedback({ type: 'ok', text: `Zone saved for ${selectedCam.name}.` });
    } catch (err: any) {
      setSaveFeedback({ type: 'err', text: err?.message || 'Failed to save restricted zone.' });
    } finally {
      setIsSaving(false);
    }
  };

  const polygonPointsAttr = points.map((p) => `${p.x},${p.y}`).join(' ');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-blue-600/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
            <Crosshair className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Restricted Zone Polygon Editor</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Click on the camera frame to place up to 8 polygon vertices. Saved directly to your camera config.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <select
            aria-label="Select camera for zone editing"
            value={selectedCam?.id || ''}
            onChange={(e) => setSelectedCamId(e.target.value)}
            disabled={cameras.length === 0}
            className="bg-slate-50 dark:bg-[#090d16] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100 font-medium focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:opacity-50"
          >
            {cameras.length === 0 ? (
              <option value="">No cameras connected</option>
            ) : (
              cameras.map((c) => (
                <option key={c.id} value={c.id}>
                  CH {c.channel}: {c.name}
                </option>
              ))
            )}
          </select>
        </div>
      </div>

      {cameras.length === 0 ? (
        <div className="p-8 text-center bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-500 dark:text-slate-400">
          Add a camera first in <strong>Cameras & Alerts</strong> to draw and save restricted zone polygons.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Interactive Polygon Canvas */}
          <div className="lg:col-span-8 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-3 space-y-3">
            <div
              onClick={handleCanvasClick}
              className="relative aspect-video bg-slate-950 rounded-lg overflow-hidden border border-slate-800 cursor-crosshair select-none"
            >
              {selectedCam?.rtspUrl ? (
                <img
                  src={apiUrl(`/api/cameras/${selectedCam.id}/snapshot`, true)}
                  alt={selectedCam.name}
                  className="w-full h-full object-cover opacity-80 pointer-events-none"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-xs text-slate-500 font-mono">
                  {selectedCam?.name} · Click to place vertices ({points.length}/8)
                </div>
              )}

              <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full pointer-events-none">
                <polygon
                  points={polygonPointsAttr}
                  fill="rgba(37, 99, 235, 0.22)"
                  stroke="#3b82f6"
                  strokeWidth="0.7"
                  strokeDasharray="1.8 1.2"
                />
                {points.map((p, idx) => (
                  <g key={idx}>
                    <circle cx={p.x} cy={p.y} r="2.2" fill="#2563eb" stroke="#ffffff" strokeWidth="0.6" />
                  </g>
                ))}
              </svg>

              <div className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded bg-black/75 text-white text-[11px] font-mono pointer-events-none">
                {zoneName} · {points.length}/8 vertices
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={points.length <= 3}
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#090d16] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 disabled:opacity-40"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  <span>Undo Point</span>
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#090d16] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleSave}
                disabled={isSaving}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold flex items-center gap-1.5 disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{isSaving ? 'Saving...' : 'Save Restricted Zone'}</span>
              </button>
            </div>

            {saveFeedback && (
              <div
                role="status"
                className={`p-2.5 rounded-lg text-xs flex items-center gap-2 border ${
                  saveFeedback.type === 'ok'
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                    : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                }`}
              >
                {saveFeedback.type === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
                <span>{saveFeedback.text}</span>
              </div>
            )}
          </div>

          {/* Zone Presets & Schedule */}
          <div className="lg:col-span-4 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4 text-xs">
            <div>
              <label htmlFor="zone-label" className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Zone Label
              </label>
              <input
                id="zone-label"
                type="text"
                value={zoneName}
                onChange={(e) => setZoneName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#090d16] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="space-y-2">
              <span className="block font-semibold text-slate-700 dark:text-slate-300">Quick Presets</span>
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => handlePresetSelect('counter')}
                  className="p-2.5 text-left rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090d16] hover:border-blue-500 text-slate-800 dark:text-slate-200 font-medium"
                >
                  Cash Counter & Register Box
                </button>
                <button
                  type="button"
                  onClick={() => handlePresetSelect('doorway')}
                  className="p-2.5 text-left rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090d16] hover:border-blue-500 text-slate-800 dark:text-slate-200 font-medium"
                >
                  Main Shutter / Doorway Line
                </button>
                <button
                  type="button"
                  onClick={() => handlePresetSelect('perimeter')}
                  className="p-2.5 text-left rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090d16] hover:border-blue-500 text-slate-800 dark:text-slate-200 font-medium"
                >
                  Full Frame Perimeter
                </button>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-300">
                <Clock className="w-3.5 h-3.5 text-blue-500" />
                <span>Curfew Hours</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="curfew-start" className="text-[11px] text-slate-500 block mb-1">Start</label>
                  <input
                    id="curfew-start"
                    type="time"
                    value={curfewStart}
                    onChange={(e) => setCurfewStart(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#090d16] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="curfew-end" className="text-[11px] text-slate-500 block mb-1">End</label>
                  <input
                    id="curfew-end"
                    type="time"
                    value={curfewEnd}
                    onChange={(e) => setCurfewEnd(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#090d16] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-mono"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
