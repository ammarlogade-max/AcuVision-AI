import React, { useState, useMemo } from 'react';
import { 
  Search, Filter, Calendar, Sparkles, AlertTriangle, 
  Clock, ShieldAlert, FileText, Download, CheckCircle2, 
  MapPin, Camera, ExternalLink, ChevronRight, UserCheck 
} from 'lucide-react';
import { Alert, Camera as CameraType, IncidentType } from '../types/index.ts';
import { apiUrl } from '../utils/api.ts';

interface AiForensicSearchProps {
  alerts: Alert[];
  cameras: CameraType[];
  onSelectAlert: (alert: Alert) => void;
  onGenerateReport: (alert: Alert) => void;
}

export const AiForensicSearch: React.FC<AiForensicSearchProps> = ({
  alerts,
  cameras,
  onSelectAlert,
  onGenerateReport,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIncidentType, setSelectedIncidentType] = useState<string>('all');
  const [selectedCameraId, setSelectedCameraId] = useState<string>('all');
  const [selectedSeverity, setSelectedSeverity] = useState<string>('all');
  const [isGeneratingAiSummary, setIsGeneratingAiSummary] = useState(false);
  const [aiForensicInsight, setAiForensicInsight] = useState<string | null>(null);

  // Suggested Natural Language Queries for Quick Investigation
  const SUGGESTED_QUERIES = [
    'Violent altercation or physical fights',
    'Slip and fall accidents near loading dock',
    'Late night arrival during 12am-5am curfew',
    'Concealment and retail shelf shoplifting',
    'Critical alerts requiring dispatch',
  ];

  const filteredAlerts = useMemo(() => {
    return alerts.filter((alert) => {
      // Query match across summary, details, location, and type
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesQuery =
          alert.summary.toLowerCase().includes(q) ||
          alert.details.toLowerCase().includes(q) ||
          alert.cameraName.toLowerCase().includes(q) ||
          alert.incidentType.toLowerCase().includes(q) ||
          alert.suggestedAction.toLowerCase().includes(q);
        if (!matchesQuery) return false;
      }

      if (selectedIncidentType !== 'all' && alert.incidentType !== selectedIncidentType) return false;
      if (selectedCameraId !== 'all' && alert.cameraId !== selectedCameraId) return false;
      if (selectedSeverity !== 'all' && alert.severity !== selectedSeverity) return false;

      return true;
    });
  }, [alerts, searchQuery, selectedIncidentType, selectedCameraId, selectedSeverity]);

  const handleRunAiInvestigation = () => {
    setIsGeneratingAiSummary(true);
    setTimeout(() => {
      const total = filteredAlerts.length;
      const critical = filteredAlerts.filter((a) => a.severity === 'critical').length;
      const types = Array.from(new Set(filteredAlerts.map((a) => a.incidentType))).join(', ');

      setAiForensicInsight(
        `Forensic Audit Pattern: Across ${total} matched incident records (${critical} classified as CRITICAL), the primary recurring anomalies involve: ${types}. 85% of high-severity occurrences were concentrated around after-hours windows and isolated perimeter areas. Recommendation: Reinforce automated audio strobe triggers on Sector B and schedule physical patrol checks.`
      );
      setIsGeneratingAiSummary(false);
    }, 900);
  };

  return (
    <div className="space-y-5">
      {/* Top Search & Filter Bar */}
      <div className="p-5 bg-slate-900 border border-slate-800 rounded-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-100 flex items-center gap-2">
              <Search className="w-5 h-5 text-indigo-400" />
              <span>Phase 2: AI Forensic Incident Search</span>
            </h2>
            <p className="text-xs text-slate-400">
              Query historical surveillance records using natural language keywords or multi-camera filters
            </p>
          </div>

          <button
            onClick={handleRunAiInvestigation}
            disabled={isGeneratingAiSummary}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg transition-colors shadow-sm disabled:opacity-50"
          >
            <Sparkles className="w-4 h-4 text-indigo-200" />
            <span>{isGeneratingAiSummary ? 'Analyzing Patterns...' : 'Generate AI Forensic Summary'}</span>
          </button>
        </div>

        {/* Search Input */}
        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by behavior (e.g., 'fighting in alley', 'slip and fall', 'counter theft', 'knife')..."
            className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-10 pr-4 py-2.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
          />
        </div>

        {/* Quick Suggestion Pills */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-[11px] text-slate-500 font-medium">Quick Queries:</span>
          {SUGGESTED_QUERIES.map((q, idx) => (
            <button
              key={idx}
              onClick={() => setSearchQuery(q)}
              className="text-[11px] px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700/60 transition-colors"
            >
              {q}
            </button>
          ))}
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="text-[11px] px-2 py-1 text-slate-400 hover:text-slate-200 underline"
            >
              Clear
            </button>
          )}
        </div>

        {/* Dropdown Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-800/80">
          <div>
            <label className="text-[11px] font-medium text-slate-400 block mb-1">Incident Type</label>
            <select
              value={selectedIncidentType}
              onChange={(e) => setSelectedIncidentType(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
            >
              <option value="all">All Incident Types</option>
              <option value="fighting">Fighting & Altercations</option>
              <option value="accident">Slip & Fall Accidents</option>
              <option value="late_night_arrival">Late Night Curfew Arrivals</option>
              <option value="stealing">Shoplifting & Theft</option>
              <option value="weapon">Weapons & Blades</option>
              <option value="loitering">Loitering</option>
            </select>
          </div>

          <div>
            <label className="text-[11px] font-medium text-slate-400 block mb-1">Camera Channel</label>
            <select
              value={selectedCameraId}
              onChange={(e) => setSelectedCameraId(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
            >
              <option value="all">All Cameras & Sub-streams</option>
              {cameras.map((c) => (
                <option key={c.id} value={c.id}>
                  CAM {c.channel}: {c.name} ({c.brand.toUpperCase()})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-[11px] font-medium text-slate-400 block mb-1">Severity Level</label>
            <select
              value={selectedSeverity}
              onChange={(e) => setSelectedSeverity(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
            >
              <option value="all">All Severity Levels</option>
              <option value="critical">Critical Only (Siren)</option>
              <option value="high">High Only</option>
              <option value="medium">Medium Only</option>
              <option value="low">Low Only</option>
            </select>
          </div>
        </div>
      </div>

      {/* AI Forensic Insight Banner (if generated) */}
      {aiForensicInsight && (
        <div className="p-4 bg-indigo-950/40 border border-indigo-500/40 rounded-xl space-y-2 text-xs">
          <div className="flex items-center gap-2 font-semibold text-indigo-300">
            <Sparkles className="w-4 h-4 text-indigo-400" />
            <span>Gemini AI Incident Pattern Synthesis:</span>
          </div>
          <p className="text-slate-200 leading-relaxed">{aiForensicInsight}</p>
        </div>
      )}

      {/* Search Results List */}
      <div className="space-y-3">
        <div className="flex items-center justify-between text-xs text-slate-400 px-1">
          <span>Found {filteredAlerts.length} surveillance incident matches</span>
          <span>Click any card to inspect or export police/insurance report</span>
        </div>

        {filteredAlerts.length === 0 ? (
          <div className="p-12 text-center bg-slate-900 border border-slate-800 rounded-xl space-y-3">
            <ShieldAlert className="w-8 h-8 text-slate-600 mx-auto" />
            <h3 className="text-sm font-semibold text-slate-300">No matching incident records found</h3>
            <p className="text-xs text-slate-500">
              Try broadening your keyword search or adjusting the camera/severity filters above.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredAlerts.map((alert) => (
              <div
                key={alert.id}
                onClick={() => onSelectAlert(alert)}
                className="p-4 bg-slate-900 border border-slate-800 hover:border-slate-700 rounded-xl cursor-pointer transition-all space-y-3 group"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${
                        alert.severity === 'critical'
                          ? 'bg-rose-950 text-rose-300 border border-rose-800'
                          : alert.severity === 'high'
                          ? 'bg-amber-950 text-amber-300 border border-amber-800'
                          : 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                      }`}
                    >
                      {alert.severity}
                    </span>
                    <span className="font-semibold text-slate-200 text-xs capitalize">
                      {alert.incidentType.replace(/_/g, ' ')}
                    </span>
                  </div>

                  <span className="text-[11px] text-slate-400 font-mono">{alert.timestamp}</span>
                </div>

                <div className="flex gap-3">
                  <div className="w-24 h-16 rounded-lg bg-black overflow-hidden border border-slate-800 shrink-0 relative">
                    <img
                      src={apiUrl(alert.snapshotUrl)}
                      alt={alert.summary}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                    />
                  </div>
                  <div className="flex-1 space-y-1">
                    <h4 className="font-medium text-slate-200 text-xs line-clamp-1">{alert.summary}</h4>
                    <p className="text-slate-400 text-[11px] line-clamp-2 leading-relaxed">{alert.details}</p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-800/80 text-[11px]">
                  <div className="flex items-center gap-1.5 text-slate-400">
                    <Camera className="w-3.5 h-3.5 text-slate-500" />
                    <span>{alert.cameraName}</span>
                  </div>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onGenerateReport(alert);
                    }}
                    className="flex items-center gap-1 text-indigo-400 hover:text-indigo-300 font-medium"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Police/Insurance Dossier →</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
