import React, { useState, useEffect } from 'react';
import { Car, Plus, Search, Trash2, X } from 'lucide-react';
import { AppLanguage } from '../utils/language.ts';
import { apiCreateVehicle, apiDeleteVehicle, apiFetchVehicles } from '../utils/api.ts';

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

interface VehicleAnprPlateLogProps {
  language?: AppLanguage;
}

export const VehicleAnprPlateLog: React.FC<VehicleAnprPlateLogProps> = () => {
  const [logs, setLogs] = useState<VehicleLogEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'whitelisted' | 'blacklisted' | 'guest'>('all');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  const [newPlate, setNewPlate] = useState('');
  const [newStatus, setNewStatus] = useState<'whitelisted' | 'blacklisted' | 'guest'>('whitelisted');
  const [newType, setNewType] = useState<'car' | 'truck' | 'motorcycle' | 'van'>('car');
  const [newNotes, setNewNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    apiFetchVehicles()
      .then((rows) => setLogs(rows || []))
      .catch(() => {})
      .finally(() => setIsLoading(false));
  }, []);

  const filteredLogs = logs.filter((log) => {
    const matchesQuery =
      log.plateNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
      log.notes.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = filterStatus === 'all' || log.status === filterStatus;
    return matchesQuery && matchesStatus;
  });

  const handleAddPlate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlate.trim()) return;
    setIsSaving(true);
    try {
      const created = await apiCreateVehicle({
        plateNumber: newPlate.toUpperCase().trim(),
        vehicleType: newType,
        status: newStatus,
        confidence: 1.0,
        location: 'Main Gate',
        notes: newNotes.trim() || 'Registered in vehicle directory.',
        snapshotUrl: '',
      });
      setLogs((prev) => [created, ...prev]);
      setNewPlate('');
      setNewNotes('');
      setIsAddModalOpen(false);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    const ok = await apiDeleteVehicle(id);
    if (ok) {
      setLogs((prev) => prev.filter((l) => l.id !== id));
    }
  };

  const whitelistedCount = logs.filter((l) => l.status === 'whitelisted').length;
  const blacklistedCount = logs.filter((l) => l.status === 'blacklisted').length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-blue-600/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
            <Car className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Vehicle Plate Registry</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {logs.length} registered · {whitelistedCount} whitelisted · {blacklistedCount} blacklisted
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsAddModalOpen(true)}
          className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          <span>Register Plate</span>
        </button>
      </div>

      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search plate number (e.g. MH 12 AB 1234)..."
            className="w-full pl-9 pr-4 py-2.5 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-slate-100"
          />
        </div>
        <select
          aria-label="Filter vehicle status"
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value as any)}
          className="px-3 py-2.5 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-slate-100"
        >
          <option value="all">All Statuses</option>
          <option value="whitelisted">Whitelisted</option>
          <option value="blacklisted">Blacklisted</option>
          <option value="guest">Guest / Delivery</option>
        </select>
      </div>

      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden text-xs">
        {isLoading ? (
          <div className="p-8 text-center text-slate-500">Loading vehicle registry...</div>
        ) : filteredLogs.length === 0 ? (
          <div className="p-8 text-center space-y-1">
            <div className="font-semibold text-slate-900 dark:text-slate-100">No Vehicle Plates Registered</div>
            <p className="text-slate-500 dark:text-slate-400">
              Click <strong>Register Plate</strong> to add trusted staff/delivery vehicles or blacklisted plates.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-[#0d1320] text-slate-500 dark:text-slate-400 text-[11px] uppercase">
                  <th className="py-2.5 px-4">Plate Number</th>
                  <th className="py-2.5 px-4">Type</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4">Notes</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/40">
                    <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-white">{log.plateNumber}</td>
                    <td className="py-3 px-4 capitalize text-slate-600 dark:text-slate-300">{log.vehicleType}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          log.status === 'blacklisted'
                            ? 'bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300'
                            : log.status === 'whitelisted'
                            ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {log.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-400">{log.notes}</td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleDelete(log.id)}
                        aria-label={`Delete ${log.plateNumber}`}
                        className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {isAddModalOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4">
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">Register Vehicle Plate</h3>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                aria-label="Close vehicle modal"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddPlate} className="space-y-3">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Plate Number</label>
                <input
                  type="text"
                  required
                  value={newPlate}
                  onChange={(e) => setNewPlate(e.target.value)}
                  placeholder="e.g. MH 01 AB 1234"
                  className="w-full px-3 py-2 rounded-lg font-mono uppercase bg-slate-50 dark:bg-[#090d16] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Vehicle Type</label>
                  <select
                    value={newType}
                    onChange={(e) => setNewType(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#090d16] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                  >
                    <option value="car">Car</option>
                    <option value="truck">Truck</option>
                    <option value="van">Van</option>
                    <option value="motorcycle">Motorcycle</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Watchlist Status</label>
                  <select
                    value={newStatus}
                    onChange={(e) => setNewStatus(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#090d16] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                  >
                    <option value="whitelisted">Whitelisted</option>
                    <option value="blacklisted">Blacklisted</option>
                    <option value="guest">Guest / Delivery</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Notes</label>
                <input
                  type="text"
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  placeholder="e.g. Store owner car or daily delivery van"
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
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold"
                >
                  {isSaving ? 'Saving...' : 'Save Vehicle'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
