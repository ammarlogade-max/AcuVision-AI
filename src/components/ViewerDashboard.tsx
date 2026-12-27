import React, { useState } from 'react';
import { ShieldAlert, Eye, Filter, Lock, Clock, Activity, Moon, Flame, Scissors, AlertOctagon, X } from 'lucide-react';
import { Alert, IncidentType } from '../types/index.ts';
import { apiUrl } from '../utils/api.ts';

interface ViewerDashboardProps {
  alerts: Alert[];
}

export const ViewerDashboard: React.FC<ViewerDashboardProps> = ({ alerts }) => {
  const [selectedAlert, setSelectedAlert] = useState<Alert | null>(null);
  const [filterType, setFilterType] = useState<string>('all');

  const filtered = alerts.filter((a) => (filterType === 'all' ? true : a.incidentType === filterType));

  const getIncidentIcon = (type: IncidentType) => {
    switch (type) {
      case 'accident': return <Activity className="w-4 h-4 text-rose-400" />;
      case 'late_night_arrival': return <Moon className="w-4 h-4 text-amber-400" />;
      case 'fighting': return <Flame className="w-4 h-4 text-red-500" />;
      case 'stealing': return <Scissors className="w-4 h-4 text-orange-400" />;
      case 'weapon': return <AlertOctagon className="w-4 h-4 text-rose-500" />;
      case 'fire_smoke': return <Flame className="w-4 h-4 text-orange-500" />;
      case 'face_concealment': return <Lock className="w-4 h-4 text-purple-400" />;
      case 'camera_tamper': return <ShieldAlert className="w-4 h-4 text-amber-500" />;
      default: return <ShieldAlert className="w-4 h-4 text-indigo-400" />;
    }
  };

  return (
    <div className="space-y-6">
      
      {/* Read-Only Notice Banner */}
      <div className="flex items-center justify-between p-4 bg-slate-900 border border-slate-800 rounded-xl text-xs">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
            <Lock className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-100">Family & Staff Viewer Mode</span>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-indigo-950 text-indigo-300 border border-indigo-800">
                READ-ONLY ACCESS
              </span>
            </div>
            <p className="text-slate-400 text-[11px] mt-0.5">
              You have view-only access to live security incident alerts and snapshot evidence. Configuration settings are managed by the site owner.
            </p>
          </div>
        </div>
      </div>

      {/* Filter */}
      <div className="flex items-center justify-between bg-slate-900 border border-slate-800 p-3 rounded-xl text-xs">
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-slate-400" />
          <span className="font-semibold text-slate-300">Filter Incident:</span>
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1 text-slate-200"
          >
            <option value="all">All Incidents ({alerts.length})</option>
            <option value="late_night_arrival">Late Night Curfew (12am-5am)</option>
            <option value="fighting">Fighting & Altercation</option>
            <option value="stealing">Stealing & Shoplifting</option>
            <option value="accident">Accidents & Slip/Fall</option>
            <option value="weapon">Dangerous Weapons</option>
            <option value="fire_smoke">Fire & Smoke Hazards</option>
            <option value="face_concealment">Face Concealment / Masked Person</option>
            <option value="camera_tamper">Camera Tampering & Obstruction</option>
          </select>
        </div>

        <span className="text-slate-400 font-mono text-[11px]">
          Live stream updates active
        </span>
      </div>

      {/* Timeline */}
      <div className="space-y-3">
        {filtered.map((alert) => (
          <div
            key={alert.id}
            onClick={() => setSelectedAlert(alert)}
            className="bg-slate-900 border border-slate-800 hover:border-slate-700 rounded-xl p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 cursor-pointer transition-colors"
          >
            <div className="flex items-start gap-4">
              <div className="w-24 h-16 rounded-lg overflow-hidden bg-black shrink-0 relative border border-slate-800">
                <img src={apiUrl(alert.snapshotUrl, true)} alt={alert.incidentType} className="w-full h-full object-cover" />
              </div>

              <div className="space-y-1 text-xs">
                <div className="flex items-center gap-2">
                  <span className="flex items-center gap-1 font-semibold text-slate-200">
                    {getIncidentIcon(alert.incidentType)}
                    <span className="capitalize">{alert.incidentType.replace(/_/g, ' ')}</span>
                  </span>
                  <span className="text-slate-500">·</span>
                  <span className="text-slate-400">{alert.cameraName}</span>
                  <span className="text-slate-500">·</span>
                  <span className="text-slate-400 font-mono">{alert.timestamp}</span>
                </div>
                <p className="text-slate-300 font-medium">{alert.summary}</p>
                <div className="text-[11px] text-slate-400">{alert.details}</div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 text-xs">
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                  alert.status === 'new'
                    ? 'bg-amber-950 text-amber-300 border border-amber-800'
                    : alert.status === 'real'
                    ? 'bg-rose-950 text-rose-300 border border-rose-800'
                    : 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                }`}
              >
                {alert.status.replace(/_/g, ' ')}
              </span>
              <button className="p-1.5 text-slate-400 hover:text-white bg-slate-800 rounded-lg">
                <Eye className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Snapshot Modal */}
      {selectedAlert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl w-full max-w-2xl overflow-hidden shadow-2xl p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-slate-100 text-sm capitalize">
                {getIncidentIcon(selectedAlert.incidentType)}
                <span>{selectedAlert.incidentType.replace(/_/g, ' ')} · {selectedAlert.cameraName}</span>
              </div>
              <button onClick={() => setSelectedAlert(null)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="aspect-video bg-black rounded-lg overflow-hidden border border-slate-800 relative">
              <img src={apiUrl(selectedAlert.snapshotUrl, true)} alt="" className="w-full h-full object-contain" />
            </div>

            <div className="p-3 bg-slate-950 rounded-lg border border-slate-800 space-y-1">
              <div className="font-semibold text-slate-200">{selectedAlert.summary}</div>
              <div className="text-slate-400">{selectedAlert.details}</div>
              <div className="text-indigo-300 font-medium pt-1">
                <strong>Safety Protocol:</strong> {selectedAlert.suggestedAction}
              </div>
            </div>

            <div className="flex justify-end">
              <button
                onClick={() => setSelectedAlert(null)}
                className="px-4 py-1.5 font-semibold text-slate-900 bg-slate-100 hover:bg-white rounded-lg"
              >
                Close Snapshot
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
