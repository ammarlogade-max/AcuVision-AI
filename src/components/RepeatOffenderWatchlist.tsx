import React, { useState } from 'react';
import { 
  UserX, ShieldAlert, Eye, Plus, Search, Filter, 
  AlertTriangle, CheckCircle2, Share2, Volume2, Clock, 
  MapPin, Tag, Scissors, Sparkles, MessageSquare
} from 'lucide-react';
import { playSecurityTone } from '../utils/audioAlert.ts';
import { AppLanguage, TRANSLATIONS, speakNotification } from '../utils/language.ts';
import { apiUrl } from '../utils/api.ts';

export interface SuspectProfile {
  id: string;
  alias: string;
  riskLevel: 'high' | 'critical' | 'watch';
  disguiseType: string;
  pastIncidentsCount: number;
  totalLossAmount: string;
  lastSeenDate: string;
  lastSeenCamera: string;
  notes: string;
  snapshotUrl: string;
}

export const INITIAL_SUSPECTS: SuspectProfile[] = [];

interface RepeatOffenderWatchlistProps {
  language?: AppLanguage;
}

export const RepeatOffenderWatchlist: React.FC<RepeatOffenderWatchlistProps> = ({
  language = 'en',
}) => {
  const [suspects, setSuspects] = useState<SuspectProfile[]>(INITIAL_SUSPECTS);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSuspect, setSelectedSuspect] = useState<SuspectProfile | null>(null);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [newAlias, setNewAlias] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [newRisk, setNewRisk] = useState<'watch' | 'high' | 'critical'>('high');
  const [shareSuccessMessage, setShareSuccessMessage] = useState('');

  const t = TRANSLATIONS[language];

  const filteredSuspects = suspects.filter((s) => 
    s.alias.toLowerCase().includes(searchQuery.toLowerCase()) ||
    s.notes.toLowerCase().includes(searchQuery.toLowerCase()) ||
    s.disguiseType.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleAddSuspect = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAlias.trim()) return;

    const newProfile: SuspectProfile = {
      id: `sus-${Date.now()}`,
      alias: newAlias,
      riskLevel: newRisk,
      disguiseType: 'Custom Marked Profile',
      pastIncidentsCount: 1,
      totalLossAmount: 'Flagged Watchlist',
      lastSeenDate: 'Just now',
      lastSeenCamera: 'Cam 01: Retail Counter',
      notes: newNotes || 'Added by store security staff.',
      snapshotUrl: '',
    };

    setSuspects([newProfile, ...suspects]);
    setNewAlias('');
    setNewNotes('');
    setIsAddOpen(false);

    speakNotification(
      language === 'hi' 
        ? `नया संदिग्ध प्रोफाइल ${newProfile.alias} वॉचलिस्ट में दर्ज कर लिया गया है।` 
        : `Suspect profile ${newProfile.alias} saved to active watchlist.`,
      language
    );
  };

  const handleShareWithMerchants = (suspect: SuspectProfile) => {
    setShareSuccessMessage(`Suspect details for ${suspect.alias} broadcast to Mumbai Merchant Security WhatsApp Network!`);
    playSecurityTone('radar');
    setTimeout(() => setShareSuccessMessage(''), 4500);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-5 bg-gradient-to-r from-slate-900 via-rose-950/20 to-slate-900 border border-slate-800 rounded-2xl">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-xl bg-rose-600/20 border border-rose-500/30 flex items-center justify-center text-rose-400 shrink-0">
            <UserX className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-slate-100">
                {language === 'hi' ? 'फेज 4: आदतन चोर वॉचलिस्ट व मुखौटा पहचान' : 'Phase 4: Repeat Shoplifter Watchlist & Disguise Detection'}
              </h2>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-rose-950 text-rose-300 border border-rose-800">
                LOSS PREVENTION
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              {language === 'hi'
                ? 'दुकान में पहले चोरी कर चुके अपराधियों और संदिग्ध नकाबपोश लोगों की स्वचालित पहचान।'
                : 'Defends retail merchandise against repeat offenders and flags indoor disguise anomalies (sunglasses + mask + deep hood).'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsAddOpen(true)}
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-rose-600 hover:bg-rose-500 text-white transition-colors shadow-md shadow-rose-600/30"
          >
            <Plus className="w-4 h-4" />
            <span>Add Known Suspect</span>
          </button>
        </div>
      </div>

      {shareSuccessMessage && (
        <div className="p-3 bg-emerald-950 border border-emerald-800 text-emerald-300 text-xs rounded-xl flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{shareSuccessMessage}</span>
        </div>
      )}

      {/* Search Bar */}
      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search suspects by alias, disguise, or notes..."
          className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
        />
      </div>

      {/* Suspect Cards Grid */}
      {filteredSuspects.length === 0 ? (
        <div className="p-8 text-center bg-slate-900 border border-slate-800 rounded-2xl text-slate-400 text-xs space-y-2">
          <UserX className="w-8 h-8 text-slate-500 mx-auto opacity-60" />
          <div className="font-semibold text-slate-300">Watchlist is Clear</div>
          <p className="text-[11px] text-slate-500 max-w-sm mx-auto">
            No suspect profiles registered yet. Use '+ Register Suspect' to mark known shoplifters or repeat offenders for real-time camera alerts.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredSuspects.map((suspect) => (
          <div
            key={suspect.id}
            className="p-4 bg-slate-900 border border-slate-800 rounded-2xl space-y-3.5 hover:border-slate-700 transition-colors shadow-md flex flex-col justify-between"
          >
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-slate-950 border border-slate-800 overflow-hidden shrink-0">
                    <img
                      src={apiUrl(suspect.snapshotUrl)}
                      alt={suspect.alias}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-100 text-sm">{suspect.alias}</h3>
                    <span className="text-[10px] text-slate-400">{suspect.lastSeenDate}</span>
                  </div>
                </div>

                <span className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold ${
                  suspect.riskLevel === 'critical'
                    ? 'bg-rose-950 text-rose-300 border border-rose-800 animate-pulse'
                    : suspect.riskLevel === 'high'
                    ? 'bg-amber-950 text-amber-300 border border-amber-800'
                    : 'bg-slate-800 text-slate-300'
                }`}>
                  {suspect.riskLevel.toUpperCase()} RISK
                </span>
              </div>

              <div className="p-2.5 bg-slate-950 rounded-xl border border-slate-800 text-xs space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-slate-400">Disguise Profile:</span>
                  <span className="text-amber-300 font-semibold">{suspect.disguiseType}</span>
                </div>
                <div className="flex justify-between text-[11px]">
                  <span className="text-slate-400">Thefts Recorded:</span>
                  <span className="text-rose-400 font-bold font-mono">{suspect.pastIncidentsCount} Times</span>
                </div>
                <div className="flex justify-between text-[11px]">
                  <span className="text-slate-400">Total Loss Caused:</span>
                  <span className="text-slate-200 font-bold font-mono">{suspect.totalLossAmount}</span>
                </div>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">{suspect.notes}</p>
            </div>

            <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-2 text-xs">
              <button
                onClick={() => setSelectedSuspect(suspect)}
                className="flex items-center gap-1 text-slate-400 hover:text-white"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>View Evidence</span>
              </button>

              <button
                onClick={() => handleShareWithMerchants(suspect)}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-950 hover:bg-emerald-900 border border-emerald-800 text-emerald-300 rounded-lg font-semibold transition-colors"
                title="Share profile with neighboring market WhatsApp security group"
              >
                <Share2 className="w-3.5 h-3.5 text-emerald-400" />
                <span>Share with Merchants</span>
              </button>
            </div>
          </div>
        ))}
      </div>
    )}

      {/* Suspect Evidence Modal */}
      {selectedSuspect && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-xl w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-rose-400" />
                <h3 className="font-bold text-slate-100 text-sm">{selectedSuspect.alias} — Incident Record</h3>
              </div>
              <button
                onClick={() => setSelectedSuspect(null)}
                className="text-xs text-slate-400 hover:text-white px-2 py-1 rounded bg-slate-800"
              >
                Close
              </button>
            </div>

            <div className="aspect-video bg-black rounded-xl overflow-hidden border border-slate-800 relative">
              <img
                src={apiUrl(selectedSuspect.snapshotUrl)}
                alt="Suspect Snapshot"
                className="w-full h-full object-cover"
              />
              <div className="absolute top-2 left-2 px-2.5 py-1 bg-rose-950/90 text-rose-300 font-mono text-[10px] font-bold rounded border border-rose-800">
                AI MATCH: {selectedSuspect.alias}
              </div>
            </div>

            <div className="text-xs text-slate-300 space-y-2">
              <div className="font-semibold text-slate-200">Incident Narrative:</div>
              <p className="leading-relaxed">{selectedSuspect.notes}</p>
            </div>
          </div>
        </div>
      )}

      {/* Add Suspect Modal */}
      {isAddOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="font-bold text-slate-100 text-base">Register Known Shoplifter / Suspect</h3>
            <p className="text-xs text-slate-400">
              Store camera feeds will trigger high-priority alerts when this person or disguise is detected.
            </p>

            <form onSubmit={handleAddSuspect} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-300 font-medium mb-1">Suspect Alias / Description</label>
                <input
                  type="text"
                  value={newAlias}
                  onChange={(e) => setNewAlias(e.target.value)}
                  placeholder="e.g. Red Cap Shoplifter or Person with Black Bag"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-slate-100 focus:outline-none focus:border-indigo-500"
                  required
                />
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">Threat Risk Level</label>
                <select
                  value={newRisk}
                  onChange={(e) => setNewRisk(e.target.value as any)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-slate-200"
                >
                  <option value="critical">🔴 Critical (Immediate Alarm & Voice Warning)</option>
                  <option value="high">🟡 High (Staff Alert Notification)</option>
                  <option value="watch">⚪ Watch Only (Quiet Tracking)</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">Modus Operandi / Past Theft Details</label>
                <textarea
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  placeholder="Describe previous theft behavior, preferred aisle, or accomplice details..."
                  rows={3}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-slate-100 focus:outline-none focus:border-indigo-500"
                />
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
                  className="px-5 py-2 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-xl shadow-md shadow-rose-600/30"
                >
                  Save to Watchlist
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
