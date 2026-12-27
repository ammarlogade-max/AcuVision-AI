import React, { useState, useRef } from 'react';
import { 
  Crosshair, Plus, Trash2, CheckCircle2, RotateCcw, 
  Clock, Shield, Eye, Save, AlertCircle, Sparkles 
} from 'lucide-react';
import { Camera } from '../types/index.ts';

interface RestrictedZoneEditorProps {
  cameras: Camera[];
  onSaveZone: (cameraId: string, points: Array<{ x: number; y: number }>, name: string) => void;
}

export const RestrictedZoneEditor: React.FC<RestrictedZoneEditorProps> = ({
  cameras,
  onSaveZone,
}) => {
  const [selectedCamId, setSelectedCamId] = useState<string>(cameras[0]?.id || 'cam-01');
  const [points, setPoints] = useState<Array<{ x: number; y: number }>>([
    { x: 15, y: 25 },
    { x: 85, y: 25 },
    { x: 85, y: 80 },
    { x: 15, y: 80 },
  ]);
  const [zoneName, setZoneName] = useState('Cash Drawer & Safe Box Exclusion');
  const [curfewStart, setCurfewStart] = useState('22:00');
  const [curfewEnd, setCurfewEnd] = useState('06:00');
  const [isSaved, setIsSaved] = useState(false);

  const selectedCam = cameras.find((c) => c.id === selectedCamId) || cameras[0];

  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.round(((e.clientX - rect.left) / rect.width) * 100);
    const y = Math.round(((e.clientY - rect.top) / rect.height) * 100);

    if (points.length >= 8) {
      return;
    }

    setPoints([...points, { x, y }]);
    setIsSaved(false);
  };

  const handleReset = () => {
    setPoints([
      { x: 20, y: 20 },
      { x: 80, y: 20 },
      { x: 80, y: 80 },
      { x: 20, y: 80 },
    ]);
    setIsSaved(false);
  };

  const handlePresetSelect = (preset: 'counter' | 'doorway' | 'perimeter') => {
    if (preset === 'counter') {
      setZoneName('Billing Counter Cash Exclusion Zone');
      setPoints([
        { x: 25, y: 35 },
        { x: 75, y: 35 },
        { x: 75, y: 85 },
        { x: 25, y: 85 },
      ]);
    } else if (preset === 'doorway') {
      setZoneName('Entry Tripwire Perimeter Line');
      setPoints([
        { x: 10, y: 70 },
        { x: 90, y: 70 },
        { x: 90, y: 80 },
        { x: 10, y: 80 },
      ]);
    } else {
      setZoneName('Full Rear Yard Curfew Boundary');
      setPoints([
        { x: 10, y: 15 },
        { x: 90, y: 15 },
        { x: 90, y: 90 },
        { x: 10, y: 90 },
      ]);
    }
    setIsSaved(false);
  };

  const handleSave = () => {
    onSaveZone(selectedCam.id, points, zoneName);
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 3000);
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-slate-900 border border-slate-800 rounded-xl">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-indigo-600/20 text-indigo-400 rounded-lg border border-indigo-500/30">
            <Crosshair className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-100 flex items-center gap-2">
              <span>Phase 2: Visual Restricted Zone & Tripwire Drawer</span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-indigo-950 text-indigo-300 border border-indigo-800">
                POLYGON EDITOR
              </span>
            </h2>
            <p className="text-xs text-slate-400">
              Draw custom exclusion zones directly over camera streams. Any movement crossing this polygon triggers instant alarms.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <select
            value={selectedCamId}
            onChange={(e) => setSelectedCamId(e.target.value)}
            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-slate-200 font-medium focus:outline-none focus:border-indigo-500"
          >
            {cameras.map((c) => (
              <option key={c.id} value={c.id}>
                CAM 0{c.channel}: {c.name}
              </option>
            ))}
          </select>

          <button
            onClick={handleSave}
            className="flex items-center gap-1.5 px-3 py-1.5 font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg transition-colors shadow-sm"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save & Arm Zone</span>
          </button>
        </div>
      </div>

      {/* Editor Layout: Canvas Viewport on Left, Rules & Presets on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Interactive Viewport Canvas */}
        <div className="lg:col-span-2 space-y-2">
          <div
            onClick={handleCanvasClick}
            className="relative aspect-video bg-black rounded-xl overflow-hidden border border-slate-800 cursor-crosshair select-none group"
          >
            {/* Surveillance Calibration Canvas Grid */}
            <div className="w-full h-full bg-slate-950 flex flex-col items-center justify-center p-6 text-slate-500 relative select-none">
              <div className="absolute inset-0 bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:16px_16px] opacity-70" />
              <div className="z-10 text-center space-y-1 pointer-events-none">
                <span className="font-mono text-xs font-bold text-slate-400">RESTRICTED ZONE CALIBRATION CANVAS</span>
                <p className="text-[11px] text-slate-600">Click anywhere inside the frame to plot polygon boundary points</p>
              </div>
            </div>

            {/* Polygon SVG Overlay */}
            <svg className="absolute inset-0 w-full h-full pointer-events-none">
              {/* Shaded Exclusion Area */}
              <polygon
                points={points.map((p) => `${p.x}%,${p.y}%`).join(' ')}
                className="fill-amber-500/25 stroke-amber-400 stroke-2"
                strokeDasharray="4 2"
              />

              {/* Connecting Lines & Vertex Dots */}
              {points.map((p, idx) => (
                <circle
                  key={idx}
                  cx={`${p.x}%`}
                  cy={`${p.y}%`}
                  r="6"
                  className="fill-amber-400 stroke-amber-950 stroke-2"
                />
              ))}
            </svg>

            {/* Canvas Hint Badge */}
            <div className="absolute top-3 left-3 bg-black/80 backdrop-blur-xs px-2.5 py-1 rounded border border-slate-800 text-[11px] font-mono text-slate-300 pointer-events-none">
              <span className="text-amber-400 font-bold">CLICK TO ADD VERTEX</span>
              <span> · {points.length} Points Defined</span>
            </div>

            {/* Zone Tag Label */}
            <div
              className="absolute pointer-events-none font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500 text-black shadow"
              style={{
                top: `${points[0]?.y || 20}%`,
                left: `${points[0]?.x || 20}%`,
              }}
            >
              {zoneName}
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-400 px-1">
            <span>Click anywhere on the feed to place a vertex dot. Drag is not required.</span>
            <button
              onClick={handleReset}
              className="flex items-center gap-1 text-slate-400 hover:text-slate-200"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset to Default Box</span>
            </button>
          </div>
        </div>

        {/* Zone Configuration & Presets Sidebar */}
        <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl space-y-4 text-xs">
          <div>
            <label className="font-semibold text-slate-200 block mb-1">Zone Identifier Name</label>
            <input
              type="text"
              value={zoneName}
              onChange={(e) => {
                setZoneName(e.target.value);
                setIsSaved(false);
              }}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
            />
          </div>

          {/* Quick Shape Presets */}
          <div className="space-y-1.5">
            <span className="font-semibold text-slate-300 block">Quick Shape Presets:</span>
            <div className="grid grid-cols-1 gap-1.5">
              <button
                onClick={() => handlePresetSelect('counter')}
                className="p-2 text-left bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-lg text-slate-300 transition-colors"
              >
                <div className="font-medium text-slate-200">Billing Counter Safe Box</div>
                <div className="text-[10px] text-slate-500">Excludes customer area, guards register</div>
              </button>
              <button
                onClick={() => handlePresetSelect('doorway')}
                className="p-2 text-left bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-lg text-slate-300 transition-colors"
              >
                <div className="font-medium text-slate-200">Threshold Tripwire Line</div>
                <div className="text-[10px] text-slate-500">Horizontal crossing line along entryway</div>
              </button>
              <button
                onClick={() => handlePresetSelect('perimeter')}
                className="p-2 text-left bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-lg text-slate-300 transition-colors"
              >
                <div className="font-medium text-slate-200">Full Backyard Perimeter Curfew</div>
                <div className="text-[10px] text-slate-500">Full perimeter active after hours</div>
              </button>
            </div>
          </div>

          {/* Active Curfew Schedule */}
          <div className="space-y-2 pt-2 border-t border-slate-800">
            <span className="font-semibold text-slate-300 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-indigo-400" />
              <span>Zone Curfew Operating Window:</span>
            </span>
            <div className="grid grid-cols-2 gap-2 font-mono">
              <div>
                <label className="text-[10px] text-slate-500 block mb-0.5">Start Time</label>
                <input
                  type="time"
                  value={curfewStart}
                  onChange={(e) => setCurfewStart(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1 text-slate-200"
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-500 block mb-0.5">End Time</label>
                <input
                  type="time"
                  value={curfewEnd}
                  onChange={(e) => setCurfewEnd(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1 text-slate-200"
                />
              </div>
            </div>
          </div>

          {isSaved && (
            <div className="p-2.5 bg-emerald-950/60 border border-emerald-800 text-emerald-300 rounded-lg flex items-center gap-2 animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Zone polygon synced to edge camera sub-stream rules!</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
