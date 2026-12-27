import React, { useState, useEffect } from 'react';
import { UserX, Plus, Search, Eye, Trash2, ShieldAlert, X } from 'lucide-react';
import { AppLanguage } from '../utils/language.ts';
import { apiCreateSuspect, apiDeleteSuspect, apiFetchSuspects, apiUrl } from '../utils/api.ts';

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

interface RepeatOffenderWatchlistProps {
  language?: AppLanguage;
}

export const RepeatOffenderWatchlist: React.FC<RepeatOffenderWatchlistProps> = () => {
  const [suspects, setSuspects] = useState<SuspectProfile[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [selectedSuspect, setSelectedSuspect] = useState<SuspectProfile | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  const [newAlias, setNewAlias] = useState('');
  const [newDisguise, setNewDisguise] = useState('Face Mask / Scarf');
  const [newRisk, setNewRisk] = useState<'high' | 'critical' | 'watch'>('high');
  const [newNotes, setNewNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    apiFetchSuspects()
      .then((rows) => setSuspects(rows || []))
      .catch(() => {})
      .finally(() => setIsLoading(false));
  }, []);

  const filtered = suspects.filter(
    (s) =>
      s.alias.toLowerCase().includes(searchTerm.toLowerCase()) ||
      s.disguiseType.toLowerCase().includes(searchTerm.toLowerCase()) ||
      s.notes.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleAddSuspect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAlias.trim()) return;
    setIsSaving(true);
    try {
      const created = await apiCreateSuspect({
        alias: newAlias.trim(),
        riskLevel: newRisk,
        disguiseType: newDisguise,
        pastIncidentsCount: 1,
        totalLossAmount: '₹0',
        lastSeenDate: new Date().toISOString().slice(0, 10),
        lastSeenCamera: 'Store Camera',
        notes: newNotes.trim() || 'Added to facility watchlist.',
        snapshotUrl: '',
      });
      setSuspects((prev) => [created, ...prev]);
      setNewAlias('');
      setNewNotes('');
      setIsAddModalOpen(false);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    const ok = await apiDeleteSuspect(id);
    if (ok) {
      setSuspects((prev) => prev.filter((s) => s.id !== id));
      if (selectedSuspect?.id === id) setSelectedSuspect(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-rose-600/10 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
            <UserX className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Suspect Watchlist</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {suspects.length} {suspects.length === 1 ? 'profile' : 'profiles'} saved to your facility database.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsAddModalOpen(true)}
          className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          <span>Add Suspect</span>
        </button>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Search watchlist by alias, disguise, or notes..."
          className="w-full pl-9 pr-4 py-2.5 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
        />
      </div>

      {isLoading ? (
        <div className="p-8 text-center text-xs text-slate-500">Loading watchlist...</div>
      ) : filtered.length === 0 ? (
        <div className="p-8 text-center bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl space-y-1">
          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">No Watchlist Entries</div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Click <strong>Add Suspect</strong> to record a known repeat offender or suspicious individual.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((suspect) => (
            <div
              key={suspect.id}
              className="p-4 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl space-y-3 flex flex-col justify-between"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {suspect.snapshotUrl ? (
                      <img
                        src={apiUrl(suspect.snapshotUrl, true)}
                        alt={suspect.alias}
                        className="w-10 h-10 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 shrink-0">
                        <UserX className="w-4 h-4" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <h3 className="font-bold text-slate-900 dark:text-slate-100 text-xs truncate">{suspect.alias}</h3>
                      <span className="text-[11px] text-slate-500 font-mono">{suspect.lastSeenDate}</span>
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${
                      suspect.riskLevel === 'critical'
                        ? 'bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300'
                        : suspect.riskLevel === 'high'
                        ? 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {suspect.riskLevel}
                  </span>
                </div>

                <div className="text-[11px] text-slate-600 dark:text-slate-400">
                  <span className="font-semibold">Pattern:</span> {suspect.disguiseType}
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">{suspect.notes}</p>
              </div>

              <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => setSelectedSuspect(suspect)}
                  className="flex items-center gap-1 text-blue-600 dark:text-blue-400 font-medium hover:underline"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Details</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(suspect.id)}
                  aria-label={`Remove ${suspect.alias}`}
                  className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {selectedSuspect && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4">
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-white">
                <ShieldAlert className="w-4 h-4 text-rose-500" />
                <span>{selectedSuspect.alias}</span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSuspect(null)}
                aria-label="Close suspect details"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {selectedSuspect.snapshotUrl && (
              <img src={apiUrl(selectedSuspect.snapshotUrl, true)} alt={selectedSuspect.alias} className="w-full rounded-lg object-cover max-h-56" />
            )}
            <p className="text-slate-700 dark:text-slate-300">{selectedSuspect.notes}</p>
          </div>
        </div>
      )}

      {isAddModalOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4">
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">Add Suspect to Watchlist</h3>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                aria-label="Close add suspect modal"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddSuspect} className="space-y-3">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Alias / Description</label>
                <input
                  type="text"
                  required
                  value={newAlias}
                  onChange={(e) => setNewAlias(e.target.value)}
                  placeholder="e.g. Black Hoodie Shoplifter"
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#090d16] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Disguise / Pattern</label>
                  <select
                    value={newDisguise}
                    onChange={(e) => setNewDisguise(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#090d16] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                  >
                    <option value="Face Mask / Scarf">Face Mask / Scarf</option>
                    <option value="Helmet Visor">Helmet Visor</option>
                    <option value="Hoodie / Cap">Hoodie / Cap</option>
                    <option value="None">Unmasked / Clear Face</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Risk Level</label>
                  <select
                    value={newRisk}
                    onChange={(e) => setNewRisk(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#090d16] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                  >
                    <option value="critical">Critical</option>
                    <option value="high">High</option>
                    <option value="watch">Watch</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Notes</label>
                <textarea
                  rows={3}
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  placeholder="Describe incident or distinguishing features..."
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#090d16] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold"
                >
                  {isSaving ? 'Saving...' : 'Save Entry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
