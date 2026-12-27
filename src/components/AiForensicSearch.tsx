import React, { useState, useMemo } from 'react';
import { Search, FileText, Camera, ShieldAlert, Sparkles } from 'lucide-react';
import { Alert, Camera as CameraType } from '../types/index.ts';
import { apiUrl } from '../utils/api.ts';

interface AiForensicSearchProps {
  alerts: Alert[];
  cameras: CameraType[];
  onSelectAlert: (alert: Alert) => void;
  onGenerateReport: (alert: Alert) => void;
}

const SUGGESTED_QUERIES = ['fighting', 'stealing', 'weapon', 'accident', 'late_night_arrival', 'camera_tamper'];

export const AiForensicSearch: React.FC<AiForensicSearchProps> = ({
  alerts,
  cameras,
  onSelectAlert,
  onGenerateReport,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIncidentType, setSelectedIncidentType] = useState('all');
  const [selectedCameraId, setSelectedCameraId] = useState('all');
  const [selectedSeverity, setSelectedSeverity] = useState('all');

  const filteredAlerts = useMemo(() => {
    return alerts.filter((alert) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hit =
          alert.summary.toLowerCase().includes(q) ||
          alert.details.toLowerCase().includes(q) ||
          alert.cameraName.toLowerCase().includes(q) ||
          alert.incidentType.toLowerCase().includes(q);
        if (!hit) return false;
      }
      if (selectedIncidentType !== 'all' && alert.incidentType !== selectedIncidentType) return false;
      if (selectedCameraId !== 'all' && alert.cameraId !== selectedCameraId) return false;
      if (selectedSeverity !== 'all' && alert.severity !== selectedSeverity) return false;
      return true;
    });
  }, [alerts, searchQuery, selectedIncidentType, selectedCameraId, selectedSeverity]);

  // Real computed statistics across matched alerts
  const computedSummary = useMemo(() => {
    if (filteredAlerts.length === 0) return null;
    const critical = filteredAlerts.filter((a) => a.severity === 'critical').length;
    const verifiedReal = filteredAlerts.filter((a) => a.status === 'real').length;
    const falseAlarms = filteredAlerts.filter((a) => a.status === 'false_alarm').length;
    const byType = new Map<string, number>();
    for (const a of filteredAlerts) {
      byType.set(a.incidentType, (byType.get(a.incidentType) || 0) + 1);
    }
    const topType = Array.from(byType.entries()).sort((a, b) => b[1] - a[1])[0];
    return { total: filteredAlerts.length, critical, verifiedReal, falseAlarms, topType };
  }, [filteredAlerts]);

  return (
    <div className="space-y-4">
      <div className="p-4 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl space-y-3">
        <div className="flex items-center gap-2">
          <Search className="w-4 h-4 text-blue-500" />
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Search Recorded Incidents</h2>
        </div>

        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search incidents by behavior, camera name, or summary..."
          className="w-full px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#090d16] border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
        />

        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="text-slate-500">Quick filters:</span>
          {SUGGESTED_QUERIES.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => setSearchQuery(q)}
              className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
            >
              {q.replace(/_/g, ' ')}
            </button>
          ))}
          {searchQuery && (
            <button type="button" onClick={() => setSearchQuery('')} className="text-blue-600 dark:text-blue-400 underline ml-1">
              Clear
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs pt-1">
          <select
            aria-label="Filter by incident type"
            value={selectedIncidentType}
            onChange={(e) => setSelectedIncidentType(e.target.value)}
            className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#090d16] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
          >
            <option value="all">All Incident Types</option>
            <option value="fighting">Fighting</option>
            <option value="stealing">Stealing / Theft</option>
            <option value="weapon">Weapon</option>
            <option value="accident">Fall / Accident</option>
            <option value="late_night_arrival">Late Night Entry</option>
            <option value="camera_tamper">Camera Offline / Tamper</option>
          </select>

          <select
            aria-label="Filter by camera"
            value={selectedCameraId}
            onChange={(e) => setSelectedCameraId(e.target.value)}
            className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#090d16] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
          >
            <option value="all">All Cameras</option>
            {cameras.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by severity"
            value={selectedSeverity}
            onChange={(e) => setSelectedSeverity(e.target.value)}
            className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#090d16] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
          >
            <option value="all">All Severities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </div>
      </div>

      {computedSummary && (
        <div className="p-3.5 bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 rounded-xl text-xs flex flex-wrap items-center gap-4 text-slate-800 dark:text-slate-200">
          <span className="flex items-center gap-1.5 font-semibold text-blue-700 dark:text-blue-300">
            <Sparkles className="w-4 h-4" />
            Live Summary:
          </span>
          <span>{computedSummary.total} matching incidents</span>
          <span>{computedSummary.critical} critical</span>
          <span>{computedSummary.verifiedReal} verified threats</span>
          <span>{computedSummary.falseAlarms} false alarms</span>
          {computedSummary.topType && (
            <span>
              Most frequent: <strong className="capitalize">{computedSummary.topType[0].replace(/_/g, ' ')}</strong> ({computedSummary.topType[1]})
            </span>
          )}
        </div>
      )}

      {filteredAlerts.length === 0 ? (
        <div className="p-8 text-center bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl space-y-1 text-xs">
          <ShieldAlert className="w-7 h-7 text-slate-400 mx-auto" />
          <div className="font-semibold text-slate-900 dark:text-white">No Matching Incidents</div>
          <p className="text-slate-500">Adjust your search terms or filters.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {filteredAlerts.map((alert) => (
            <div
              key={alert.id}
              className="p-3.5 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl space-y-2.5"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold capitalize text-slate-900 dark:text-white">
                  {alert.incidentType.replace(/_/g, ' ')}
                </span>
                <span className="font-mono text-[11px] text-slate-500">{alert.timestamp}</span>
              </div>
              <div className="flex gap-3">
                <div className="w-24 h-16 rounded bg-black overflow-hidden shrink-0">
                  {alert.snapshotUrl && (
                    <img src={apiUrl(alert.snapshotUrl, true)} alt={alert.summary} className="w-full h-full object-cover" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="font-medium text-slate-800 dark:text-slate-200 line-clamp-1">{alert.summary}</p>
                  <p className="text-slate-500 dark:text-slate-400 text-[11px] line-clamp-2">{alert.details}</p>
                </div>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => onSelectAlert(alert)}
                  className="text-slate-600 dark:text-slate-300 hover:underline flex items-center gap-1"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>{alert.cameraName}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onGenerateReport(alert)}
                  className="text-blue-600 dark:text-blue-400 font-semibold flex items-center gap-1 hover:underline"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Evidence Docket</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
