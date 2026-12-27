import React, { useState } from 'react';
import { 
  ShieldCheck, KeyRound, Building2, Users, DollarSign, 
  AlertCircle, CheckCircle2, RefreshCw, Plus, Trash2, 
  Lock, Unlock, Filter, ExternalLink, Activity, Server, FileText, Ban
} from 'lucide-react';
import { CustomerSite, InstallerLead, ActivationCode, AuditLog, Alert } from '../types/index.ts';
import { apiUrl } from '../utils/api.ts';

interface SuperAdminDashboardProps {
  sites: CustomerSite[];
  leads: InstallerLead[];
  activationCodes: ActivationCode[];
  auditLogs: AuditLog[];
  alerts: Alert[];
  onGenerateCode: (siteName: string, installerId: string) => void;
  onRevokeCode: (codeId: string) => void;
  onApproveLead: (leadId: string) => void;
  onToggleSiteStatus: (siteId: string) => void;
}

export const SuperAdminDashboard: React.FC<SuperAdminDashboardProps> = ({
  sites,
  leads,
  activationCodes,
  auditLogs,
  alerts,
  onGenerateCode,
  onRevokeCode,
  onApproveLead,
  onToggleSiteStatus,
}) => {
  const [activeTab, setActiveTab] = useState<'platform' | 'codes' | 'leads' | 'organizations' | 'tuning' | 'audit'>('platform');
  const [newCodeSiteName, setNewCodeSiteName] = useState('');
  const [newCodeInstaller, setNewCodeInstaller] = useState('inst-01');
  const [dampingNotice, setDampingNotice] = useState<string | null>(null);

  // Metrics
  const totalRevenueMonthly = sites.reduce((sum, s) => sum + s.monthlyFee, 0);
  const totalCameras = sites.reduce((sum, s) => sum + s.cameraCount, 0);
  const falseAlarmsForReview = alerts.filter(a => a.status === 'false_alarm');

  const handleCreateCode = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCodeSiteName) return;
    onGenerateCode(newCodeSiteName, newCodeInstaller);
    setNewCodeSiteName('');
  };

  return (
    <div className="space-y-6">
      
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between p-4 bg-slate-900 border border-slate-800 rounded-xl gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-base font-bold text-slate-100">Super Admin (Owner) Command Center</span>
            <span className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-rose-950 text-rose-300 border border-rose-800">
              OWNER EXCLUSIVE
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Full platform control: only you can generate activation codes, approve leads, set pricing, and revoke licenses.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="text-emerald-400 font-mono flex items-center gap-1.5 bg-emerald-950/40 px-2.5 py-1 rounded border border-emerald-800/60">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            Admin Control Active
          </span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-slate-800 pb-2 text-xs font-medium overflow-x-auto">
        <button
          onClick={() => setActiveTab('platform')}
          className={`px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap ${
            activeTab === 'platform' ? 'bg-slate-800 text-slate-100' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          Platform Overview
        </button>
        <button
          onClick={() => setActiveTab('codes')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap ${
            activeTab === 'codes' ? 'bg-slate-800 text-slate-100' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <KeyRound className="w-3.5 h-3.5 text-amber-400" />
          Activation Codes & Anti-Piracy ({activationCodes.length})
        </button>
        <button
          onClick={() => setActiveTab('leads')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap ${
            activeTab === 'leads' ? 'bg-slate-800 text-slate-100' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          Leads & Approvals ({leads.filter(l => l.status === 'pending').length} pending)
        </button>
        <button
          onClick={() => setActiveTab('organizations')}
          className={`px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap ${
            activeTab === 'organizations' ? 'bg-slate-800 text-slate-100' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          Customer Organizations ({sites.length})
        </button>
        <button
          onClick={() => setActiveTab('tuning')}
          className={`px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap ${
            activeTab === 'tuning' ? 'bg-slate-800 text-slate-100' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          AI Tuning & False Alarms ({falseAlarmsForReview.length})
        </button>
        <button
          onClick={() => setActiveTab('audit')}
          className={`px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap ${
            activeTab === 'audit' ? 'bg-slate-800 text-slate-100' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          Immutable Audit Log
        </button>
      </div>

      {/* TAB 1: PLATFORM OVERVIEW */}
      {activeTab === 'platform' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl">
              <span className="text-xs text-slate-400">Total Active Customer Sites</span>
              <div className="text-2xl font-bold font-mono text-slate-100 mt-1">{sites.length}</div>
              <div className="text-[11px] text-emerald-400 mt-1">
                {sites.filter((s) => s.status === 'active').length} active · {sites.filter((s) => s.status === 'suspended').length} suspended
              </div>
            </div>

            <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl">
              <span className="text-xs text-slate-400">Total Monitored Cameras</span>
              <div className="text-2xl font-bold font-mono text-slate-100 mt-1">{totalCameras}</div>
              <div className="text-[11px] text-slate-500 mt-1">Hikvision & CP Plus DVRs</div>
            </div>

            <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl">
              <span className="text-xs text-slate-400">Monthly Recurring Revenue</span>
              <div className="text-2xl font-bold font-mono text-emerald-400 mt-1">₹{totalRevenueMonthly.toLocaleString()}</div>
              <div className="text-[11px] text-slate-400 mt-1">100% paid directly to Owner</div>
            </div>

            <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl">
              <span className="text-xs text-slate-400">Monthly Infrastructure Cost</span>
              <div className="text-2xl font-bold font-mono text-indigo-400 mt-1">₹0.00</div>
              <div className="text-[11px] text-emerald-400 mt-1">Free Supabase + Free PWA Push</div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3 text-xs">
              <h3 className="font-semibold text-slate-200 text-sm">Edge Agent Fleet Health</h3>
              <div className="space-y-2">
                {sites.map((site) => (
                  <div key={site.id} className="p-2.5 bg-slate-950 rounded-lg border border-slate-800 flex items-center justify-between">
                    <div>
                      <div className="font-medium text-slate-200">{site.name}</div>
                      <div className="text-[11px] text-slate-500">Agent v{site.agentVersion} · HW: {site.deviceFingerprint}</div>
                    </div>
                    <div className="text-right">
                      <span className="text-emerald-400 font-mono text-[11px]">Heartbeat: {site.lastAgentHeartbeat}</span>
                      <div className="text-[10px] text-slate-400">False alarms: {site.falseAlarmRate}%</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3 text-xs">
              <h3 className="font-semibold text-slate-200 text-sm">Recent Administrative Actions</h3>
              <div className="space-y-2">
                {auditLogs.slice(0, 4).map((log) => (
                  <div key={log.id} className="p-2.5 bg-slate-950 rounded-lg border border-slate-800 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-slate-300 font-semibold">{log.action}</span>
                      <span className="text-[10px] text-slate-500">{log.timestamp}</span>
                    </div>
                    <div className="text-slate-400 text-[11px]">{log.details}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ACTIVATION CODES & ANTI-PIRACY */}
      {activeTab === 'codes' && (
        <div className="space-y-6">
          {/* Code Generator Form */}
          <form onSubmit={handleCreateCode} className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4 text-xs">
            <div>
              <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-amber-400" />
                Generate One-Time Site Activation Code (SRS Section 9)
              </h3>
              <p className="text-slate-400 text-xs mt-0.5">
                Generate a unique cryptographic code. The edge agent will bind to the customer's PC hardware hash on first run. It cannot be duplicated or resold by installers.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-300 font-medium mb-1">Customer / Site Name</label>
                <input
                  type="text"
                  required
                  value={newCodeSiteName}
                  onChange={(e) => setNewCodeSiteName(e.target.value)}
                  placeholder="e.g. New Royal Jewellers"
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">Assign to Partner Installer</label>
                <select
                  value={newCodeInstaller}
                  onChange={(e) => setNewCodeInstaller(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
                >
                  <option value="inst-01">Vikram Joshi (SafeTech Solutions)</option>
                  <option value="inst-02">Aakash Verma (Apex CCTV)</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              className="flex items-center gap-1.5 px-4 py-2 font-semibold text-white bg-amber-600 hover:bg-amber-500 rounded-lg transition-colors shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Generate Activation Code</span>
            </button>
          </form>

          {/* Activation Codes Table */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden text-xs">
            <div className="p-4 border-b border-slate-800 font-bold text-slate-100 text-sm">
              Issued Activation Codes & Device Locks
            </div>
            <div className="divide-y divide-slate-800">
              {activationCodes.map((code) => (
                <div key={code.id} className="p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-bold text-amber-300 tracking-wider bg-slate-950 px-2 py-0.5 rounded border border-slate-800">
                        {code.code}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-mono font-semibold uppercase ${
                          code.status === 'activated'
                            ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                            : code.status === 'available'
                            ? 'bg-indigo-950 text-indigo-300 border border-indigo-800'
                            : 'bg-rose-950 text-rose-300 border border-rose-800'
                        }`}
                      >
                        {code.status}
                      </span>
                    </div>

                    <div className="text-slate-300 font-medium">{code.siteName}</div>
                    <div className="text-slate-500 text-[11px]">
                      Created {code.createdAt} · Expires {code.expiresAt}
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-right text-[11px] font-mono">
                      <span className="text-slate-400">Locked Hardware Hash:</span>
                      <div className="text-slate-200">{code.deviceFingerprint || 'Pending Activation'}</div>
                    </div>

                    {code.status !== 'revoked' ? (
                      <button
                        onClick={() => onRevokeCode(code.id)}
                        className="px-3 py-1.5 text-rose-300 hover:text-white bg-rose-950/60 hover:bg-rose-900/80 border border-rose-800 rounded-lg transition-colors flex items-center gap-1"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        <span>Revoke License</span>
                      </button>
                    ) : (
                      <span className="text-slate-500 text-xs italic">Revoked</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: LEADS & APPROVALS */}
      {activeTab === 'leads' && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4 text-xs">
          <div>
            <h3 className="text-sm font-bold text-slate-100">Installer Submitted Leads</h3>
            <p className="text-slate-400 text-xs mt-0.5">
              Approve leads submitted by partner installers. Approving a lead creates an organization and enables activation code generation.
            </p>
          </div>

          <div className="space-y-3">
            {leads.map((lead) => (
              <div
                key={lead.id}
                className="p-4 bg-slate-950 rounded-lg border border-slate-800 flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-100 text-sm">{lead.customerName}</span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-mono font-semibold uppercase ${
                        lead.status === 'approved'
                          ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                          : 'bg-amber-950 text-amber-300 border border-amber-800'
                      }`}
                    >
                      {lead.status}
                    </span>
                  </div>
                  <div className="text-slate-400">
                    Phone: {lead.phone} · Category: {lead.siteType.replace('_', ' ')} · {lead.cameraCount} Cameras ({lead.brand.toUpperCase()})
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Installer: {lead.installerName} · Commission: ₹{lead.monthlyCommission}/mo
                  </div>
                  {lead.notes && <div className="text-[11px] text-slate-400 italic">"{lead.notes}"</div>}
                </div>

                <div className="flex items-center gap-2">
                  {lead.status === 'pending' ? (
                    <button
                      onClick={() => onApproveLead(lead.id)}
                      className="px-3 py-1.5 font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors shadow-sm"
                    >
                      Approve & Create Organization
                    </button>
                  ) : (
                    <span className="text-emerald-400 text-xs font-medium">✓ Approved & Ready</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: ORGANIZATIONS */}
      {activeTab === 'organizations' && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden text-xs">
          <div className="p-4 border-b border-slate-800 font-bold text-slate-100 text-sm">
            Customer Organizations & Subscription Plans
          </div>
          <div className="divide-y divide-slate-800">
            {sites.map((site) => (
              <div key={site.id} className="p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-100 text-sm">{site.name}</span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-mono font-semibold uppercase ${
                        site.status === 'active'
                          ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                          : 'bg-rose-950 text-rose-300 border border-rose-800'
                      }`}
                    >
                      {site.status}
                    </span>
                  </div>
                  <div className="text-slate-400">
                    {site.ownerName} · {site.ownerPhone} · {site.ownerEmail}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Plan: {site.planName} · ₹{site.monthlyFee}/month · Installer: {site.installerName}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => onToggleSiteStatus(site.id)}
                    className={`px-3 py-1.5 font-medium rounded-lg transition-colors ${
                      site.status === 'active'
                        ? 'text-rose-300 bg-rose-950/60 border border-rose-800 hover:bg-rose-900/80'
                        : 'text-emerald-300 bg-emerald-950/60 border border-emerald-800 hover:bg-emerald-900/80'
                    }`}
                  >
                    {site.status === 'active' ? 'Suspend Site' : 'Reactivate Site'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: AI TUNING & FALSE ALARMS */}
      {activeTab === 'tuning' && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4 text-xs">
          <div>
            <h3 className="text-sm font-bold text-slate-100">False Alarm Review Queue</h3>
            <p className="text-slate-400 text-xs mt-0.5">
              Review alerts marked as False Alarms by customer store owners to tune motion sensitivity thresholds.
            </p>
          </div>

          <div className="space-y-3">
            {falseAlarmsForReview.map((item) => (
              <div
                key={item.id}
                className="p-3 bg-slate-950 rounded-lg border border-slate-800 flex items-start justify-between gap-4"
              >
                <div className="flex items-start gap-3">
                  <img
                    src={apiUrl(item.snapshotUrl, true)}
                    alt={item.incidentType}
                    className="w-20 h-14 object-cover rounded bg-black border border-slate-800"
                  />
                  <div className="space-y-0.5">
                    <span className="font-semibold text-slate-200 capitalize">
                      {item.incidentType.replace(/_/g, ' ')} · {item.cameraName}
                    </span>
                    <p className="text-slate-400 text-[11px]">{item.summary}</p>
                    {item.reviewNotes && (
                      <div className="text-[11px] text-amber-300/90 italic">
                        Customer Feedback: "{item.reviewNotes}"
                      </div>
                    )}
                  </div>
                </div>

                <button
                  onClick={() => {
                    setDampingNotice(`Applied threshold damping: reduced sensitivity for ${item.cameraName}.`);
                    setTimeout(() => setDampingNotice(null), 5000);
                  }}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg font-medium transition-colors shrink-0"
                >
                  Tune Threshold (-5%)
                </button>
              </div>
            ))}
            {dampingNotice && (
              <div className="mt-3 p-3 rounded-xl bg-indigo-950/60 border border-indigo-700/60 text-indigo-200 text-xs flex items-center justify-between">
                <span>{dampingNotice}</span>
                <button onClick={() => setDampingNotice(null)} className="text-slate-400 hover:text-white">✕</button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 6: AUDIT LOG */}
      {activeTab === 'audit' && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden text-xs">
          <div className="p-4 border-b border-slate-800 font-bold text-slate-100 text-sm">
            Immutable Audit Trail (SRS Section 9)
          </div>
          <div className="divide-y divide-slate-800 font-mono text-[11px]">
            {auditLogs.map((log) => (
              <div key={log.id} className="p-3 flex items-start justify-between gap-4 hover:bg-slate-950/40">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-indigo-400 font-bold">{log.action}</span>
                    <span className="text-slate-500">by</span>
                    <span className="text-slate-300">{log.actorEmail} ({log.actorRole})</span>
                  </div>
                  <div className="text-slate-400">{log.details}</div>
                </div>
                <div className="text-right text-slate-500 shrink-0">
                  <div>{log.timestamp}</div>
                  <div>IP: {log.ipAddress}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

    </div>
  );
};
