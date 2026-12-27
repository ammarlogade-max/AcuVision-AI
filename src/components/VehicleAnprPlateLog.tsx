import React, { useState } from 'react';
import { 
  Car, ShieldAlert, CheckCircle2, AlertTriangle, Search, 
  Filter, Plus, Download, Clock, Camera, ExternalLink, Volume2, 
  Truck, ArrowRight, Ban, Eye
} from 'lucide-react';
import { playSecurityTone } from '../utils/audioAlert.ts';
import { AppLanguage, TRANSLATIONS, speakNotification } from '../utils/language.ts';
import { apiUrl } from '../utils/api.ts';

export interface VehicleLogEntry {
  id: string;
  plateNumber: string;
  vehicleType: 'car' | 'truck' | 'motorcycle' | 'van';
  status: 'whitelisted' | 'blacklisted' | 'guest';
  timestamp: string;
  confidence: number;
  location: string;
  notes: string;
  snapshotUrl: string;
}

export const INITIAL_VEHICLE_LOGS: VehicleLogEntry[] = [];

interface VehicleAnprPlateLogProps {
  language?: AppLanguage;
}

export const VehicleAnprPlateLog: React.FC<VehicleAnprPlateLogProps> = ({
  language = 'en',
}) => {
  const [logs, setLogs] = useState<VehicleLogEntry[]>(INITIAL_VEHICLE_LOGS);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [selectedEntry, setSelectedEntry] = useState<VehicleLogEntry | null>(null);
  const [newPlateInput, setNewPlateInput] = useState('');
  const [newPlateType, setNewPlateType] = useState<'whitelisted' | 'blacklisted'>('blacklisted');
  const [isAddOpen, setIsAddOpen] = useState(false);

  const t = TRANSLATIONS[language];

  const filteredLogs = logs.filter((log) => {
    const matchesSearch = log.plateNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          log.notes.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          log.location.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = filterStatus === 'all' || log.status === filterStatus;
    return matchesSearch && matchesStatus;
  });

  const handleAddPlate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlateInput.trim()) return;

    const newEntry: VehicleLogEntry = {
      id: `veh-${Date.now()}`,
      plateNumber: newPlateInput.toUpperCase(),
      vehicleType: 'car',
      status: newPlateType,
      timestamp: 'Just now',
      confidence: 0.99,
      location: 'Gate 1 Camera Stream',
      notes: newPlateType === 'blacklisted' ? 'Manually added to Blacklist watchlist' : 'Approved delivery vehicle',
      snapshotUrl: '',
    };

    setLogs([newEntry, ...logs]);
    setNewPlateInput('');
    setIsAddOpen(false);

    if (newPlateType === 'blacklisted') {
      playSecurityTone('siren');
      speakNotification(
        language === 'hi' 
          ? `चेतावनी: वाहन नंबर ${newEntry.plateNumber} को ब्लैकलिस्ट में जोड़ दिया गया है!` 
          : `Vehicle ${newEntry.plateNumber} added to security blacklist watchlist.`,
        language
      );
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-5 bg-gradient-to-r from-slate-900 via-emerald-950/20 to-slate-900 border border-slate-800 rounded-2xl">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-xl bg-emerald-600/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
            <Car className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-slate-100">
                {language === 'hi' ? 'फेज 4: वाहन नंबर प्लेट पहचान (ANPR) व गेट लॉग' : 'Phase 4: Automatic Number Plate Recognition (ANPR) & Gate Log'}
              </h2>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-950 text-emerald-300 border border-emerald-800">
                AI LICENSE PLATE
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              {language === 'hi'
                ? 'दुकान की पार्किंग या गोदाम गेट पर आने वाले वाहनों की नंबर प्लेट की स्वचालित AI रीडिंग व ब्लैकलिस्ट अलर्ट।'
                : 'Automated AI plate reading identifying customer cars, delivery trucks, and flagging blacklisted suspect vehicles at entry gates.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsAddOpen(true)}
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white transition-colors shadow-md shadow-indigo-600/30"
          >
            <Plus className="w-4 h-4" />
            <span>Add Plate Watchlist</span>
          </button>
        </div>
      </div>

      {/* ANPR Telemetry Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl">
          <span className="text-xs text-slate-400 block mb-1">Vehicles Logged Today</span>
          <div className="text-2xl font-bold font-mono text-slate-100">48 Vehicles</div>
          <div className="text-[11px] text-emerald-400 mt-1">98.4% OCR Confidence</div>
        </div>

        <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl">
          <span className="text-xs text-slate-400 block mb-1">Whitelisted Suppliers</span>
          <div className="text-2xl font-bold font-mono text-indigo-300">12 Trucks</div>
          <div className="text-[11px] text-slate-500 mt-1">Fast-track delivery gate</div>
        </div>

        <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl">
          <span className="text-xs text-slate-400 block mb-1">Blacklist Threat Flags</span>
          <div className="text-2xl font-bold font-mono text-rose-400">1 Suspect</div>
          <div className="text-[11px] text-rose-400 mt-1 animate-pulse">DL 1C AA 1234 Spotted</div>
        </div>

        <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl">
          <span className="text-xs text-slate-400 block mb-1">Gate Camera Feed</span>
          <div className="text-2xl font-bold font-mono text-emerald-300">1080p IR</div>
          <div className="text-[11px] text-slate-400 mt-1">Hikvision DarkFighter ANPR</div>
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-slate-900 border border-slate-800 rounded-2xl text-xs">
        <div className="flex items-center gap-2 flex-1 max-w-md">
          <div className="relative w-full">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search plate (e.g. MH 04, DL 1C), notes, location..."
              className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          {['all', 'blacklisted', 'whitelisted', 'guest'].map((st) => (
            <button
              key={st}
              onClick={() => setFilterStatus(st)}
              className={`px-3 py-1.5 rounded-lg capitalize transition-colors font-medium ${
                filterStatus === st
                  ? 'bg-indigo-600 text-white font-bold'
                  : 'bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Vehicle Log Table Cards */}
      {filteredLogs.length === 0 ? (
        <div className="p-8 text-center bg-slate-900 border border-slate-800 rounded-2xl text-slate-400 text-xs space-y-2">
          <Car className="w-8 h-8 text-slate-500 mx-auto opacity-60" />
          <div className="font-semibold text-slate-300">No Vehicle Logs Recorded</div>
          <p className="text-[11px] text-slate-500 max-w-sm mx-auto">
            No vehicle license plates detected yet. Use '+ Register Known Plate' to mark trusted suppliers or blacklist suspect vehicles for automatic gate alerts.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredLogs.map((log) => (
          <div
            key={log.id}
            className={`p-4 rounded-xl border flex flex-wrap items-center justify-between gap-4 transition-all ${
              log.status === 'blacklisted'
                ? 'bg-rose-950/30 border-rose-800/80 shadow-md shadow-rose-950/20'
                : log.status === 'whitelisted'
                ? 'bg-slate-900 border-slate-800'
                : 'bg-slate-900/60 border-slate-800'
            }`}
          >
            <div className="flex items-center gap-4">
              {/* License Plate Graphic Badge */}
              <div className="px-3.5 py-2 rounded-lg bg-yellow-400 text-black font-mono font-black text-sm tracking-wider border-2 border-black flex items-center gap-2 shadow-sm shrink-0">
                <span className="text-[10px] font-sans font-bold bg-black text-yellow-400 px-1 rounded">IND</span>
                <span>{log.plateNumber}</span>
              </div>

              <div>
                <div className="flex items-center gap-2">
                  <span className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold ${
                    log.status === 'blacklisted'
                      ? 'bg-rose-950 text-rose-300 border border-rose-800 animate-pulse'
                      : log.status === 'whitelisted'
                      ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                      : 'bg-slate-800 text-slate-300'
                  }`}>
                    {log.status.toUpperCase()}
                  </span>
                  <span className="text-xs text-slate-300 capitalize font-medium">{log.vehicleType}</span>
                  <span className="text-xs text-slate-500">·</span>
                  <span className="text-xs text-slate-400">{log.location}</span>
                </div>
                <p className="text-xs text-slate-300 mt-1">{log.notes}</p>
              </div>
            </div>

            <div className="flex items-center gap-3 text-xs">
              <div className="text-right">
                <div className="font-mono text-slate-400 text-[11px]">{log.timestamp}</div>
                <span className="text-emerald-400 font-mono text-[10px]">
                  {Math.round(log.confidence * 100)}% match
                </span>
              </div>

              <button
                onClick={() => setSelectedEntry(log)}
                className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors"
                title="View Camera Snapshot"
              >
                <Eye className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
    )}

      {/* Snapshot Preview Modal */}
      {selectedEntry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-xl w-full overflow-hidden shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <span className="px-3 py-1 rounded bg-yellow-400 text-black font-mono font-black text-sm border border-black">
                  {selectedEntry.plateNumber}
                </span>
                <span className="text-xs text-slate-300 font-bold">{selectedEntry.location}</span>
              </div>
              <button
                onClick={() => setSelectedEntry(null)}
                className="text-slate-400 hover:text-white text-xs px-2 py-1 rounded bg-slate-800"
              >
                Close
              </button>
            </div>

            <div className="aspect-video bg-black rounded-xl overflow-hidden border border-slate-800 relative">
              <img
                src={apiUrl(selectedEntry.snapshotUrl)}
                alt="Plate Capture"
                className="w-full h-full object-cover"
              />
              <div className="absolute bottom-2 left-2 px-2.5 py-1 bg-black/80 rounded font-mono text-xs text-yellow-300 border border-yellow-500/50">
                Plate Box: {selectedEntry.plateNumber}
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">{selectedEntry.notes}</p>
          </div>
        </div>
      )}

      {/* Add Plate Watchlist Modal */}
      {isAddOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="font-bold text-slate-100 text-base">Add Vehicle to Watchlist</h3>
            <p className="text-xs text-slate-400">
              Automatically trigger alarms or gate access when this vehicle plate is detected.
            </p>

            <form onSubmit={handleAddPlate} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-300 font-medium mb-1">License Plate Number</label>
                <input
                  type="text"
                  value={newPlateInput}
                  onChange={(e) => setNewPlateInput(e.target.value)}
                  placeholder="e.g. MH 02 CZ 4482"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-slate-100 font-mono uppercase focus:outline-none focus:border-indigo-500"
                  required
                />
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">Watchlist Category</label>
                <select
                  value={newPlateType}
                  onChange={(e) => setNewPlateType(e.target.value as any)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-slate-200"
                >
                  <option value="blacklisted">🔴 Blacklist (Immediate Threat Alarm)</option>
                  <option value="whitelisted">🟢 Whitelist (Approved Distributor / Staff)</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddOpen(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl shadow-md shadow-indigo-600/30"
                >
                  Save Watchlist Plate
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
