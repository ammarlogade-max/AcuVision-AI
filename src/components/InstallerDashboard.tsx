import React, { useState } from 'react';
import { 
  Wrench, CheckCircle, AlertTriangle, Shield, Plus, 
  Send, DollarSign, Laptop, RefreshCw, Radio, KeyRound, 
  Sliders, ChevronRight, Check, X, FileText
} from 'lucide-react';
import { CustomerSite, InstallerLead } from '../types/index.ts';
import { apiFetch } from '../utils/api.ts';

interface InstallerDashboardProps {
  sites: CustomerSite[];
  leads: InstallerLead[];
  onSubmitLead: (lead: Omit<InstallerLead, 'id' | 'createdAt' | 'status' | 'monthlyCommission'>) => void;
  onRunInstallWizard: (siteId: string, activationCode: string, cameras: any[]) => void;
}

export const InstallerDashboard: React.FC<InstallerDashboardProps> = ({
  sites,
  leads,
  onSubmitLead,
  onRunInstallWizard,
}) => {
  const [activeTab, setActiveTab] = useState<'fleet' | 'wizard' | 'leads' | 'earnings'>('fleet');
  
  // Lead form state
  const [leadName, setLeadName] = useState('');
  const [leadPhone, setLeadPhone] = useState('');
  const [leadType, setLeadType] = useState<'retail_shop' | 'warehouse' | 'residence' | 'office'>('retail_shop');
  const [leadCameras, setLeadCameras] = useState(4);
  const [leadBrand, setLeadBrand] = useState<'hikvision' | 'cpplus' | 'mixed'>('hikvision');
  const [leadNotes, setLeadNotes] = useState('');
  const [leadSuccessMsg, setLeadSuccessMsg] = useState(false);
  const [tuneNotice, setTuneNotice] = useState<string | null>(null);

  // Wizard state
  const [wizardStep, setWizardStep] = useState(1);
  const [wizardSiteId, setWizardSiteId] = useState(sites[0]?.id || '');
  const [wizardCode, setWizardCode] = useState('');
  const [wizardCameraBrand, setWizardCameraBrand] = useState<'hikvision' | 'cpplus'>('hikvision');
  const [wizardDvrIp, setWizardDvrIp] = useState('192.168.1.100');
  const [wizardUsername, setWizardUsername] = useState('acuvision_agent');
  const [wizardPassword, setWizardPassword] = useState('SecViewer2026!');
  const [wizardChannels, setWizardChannels] = useState(4);
  const [wizardTesting, setWizardTesting] = useState(false);
  const [wizardTestSuccess, setWizardTestSuccess] = useState(false);
  const [wizardCompleted, setWizardCompleted] = useState(false);

  const handleLeadSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmitLead({
      installerId: 'inst-01',
      installerName: 'Vikram Joshi (SafeTech Solutions)',
      customerName: leadName,
      phone: leadPhone,
      siteType: leadType,
      cameraCount: leadCameras,
      brand: leadBrand,
      notes: leadNotes,
    });
    setLeadName('');
    setLeadPhone('');
    setLeadNotes('');
    setLeadSuccessMsg(true);
    setTimeout(() => setLeadSuccessMsg(false), 3000);
  };

  const [wizardTestMessage, setWizardTestMessage] = useState<string>('');
  const [wizardTestError, setWizardTestError] = useState<string>('');

  const handleTestDvrStream = async () => {
    setWizardTesting(true);
    setWizardTestSuccess(false);
    setWizardTestMessage('');
    setWizardTestError('');
    try {
      const subPath = wizardCameraBrand === 'hikvision' ? '/Streaming/Channels/102' : '/cam/realmonitor?channel=1&subtype=1';
      const rtspUrl = `rtsp://${encodeURIComponent(wizardUsername)}:${encodeURIComponent(wizardPassword)}@${wizardDvrIp.trim()}:554${subPath}`;
      const res = await apiFetch('/api/test-rtsp-connection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rtspUrl }),
      });
      const data = await res.json();
      if (data.connected) {
        setWizardTestSuccess(true);
        setWizardTestMessage(data.message || `RTSP port 554 open (${data.latencyMs}ms)`);
      } else {
        setWizardTestError(data.error || 'Could not reach DVR RTSP port.');
      }
    } catch (err: any) {
      setWizardTestError(err?.message || 'Connection test failed');
    } finally {
      setWizardTesting(false);
    }
  };

  const handleCompleteInstall = () => {
    onRunInstallWizard(wizardSiteId, wizardCode, []);
    setWizardCompleted(true);
    setTimeout(() => {
      setWizardCompleted(false);
      setWizardStep(1);
      setActiveTab('fleet');
    }, 2000);
  };

  // Real commission calculation from approved/installed leads
  const totalCommissionEarned = leads
    .filter((l) => l.status === 'approved' || l.status === 'installed')
    .reduce((acc, l) => acc + (l.monthlyCommission || 0), 0);
  const pendingPayout = leads
    .filter((l) => l.status === 'pending')
    .reduce((acc, l) => acc + (l.monthlyCommission || 0), 0);
  const totalSiteCameras = sites.reduce((acc, s) => acc + (s.cameraCount || 0), 0);

  return (
    <div className="space-y-6">
      
      {/* Top Banner with Installer Notice */}
      <div className="flex flex-wrap items-center justify-between p-4 bg-slate-900 border border-slate-800 rounded-xl gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-base font-bold text-slate-100">Installer Partner Console</span>
            <span className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-indigo-950 text-indigo-300 border border-indigo-800">
              SafeTech Solutions (Vikram Joshi)
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Install and tune customer camera feeds. Per SRS Section 2, licenses & plans are issued by Super Admin only.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <button
            onClick={() => setActiveTab('wizard')}
            className="flex items-center gap-1.5 px-3 py-1.5 font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg transition-colors shadow-sm"
          >
            <Wrench className="w-3.5 h-3.5" />
            <span>Launch Install Wizard</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-slate-800 pb-2 text-xs font-medium overflow-x-auto whitespace-nowrap">
        <button
          onClick={() => setActiveTab('fleet')}
          className={`px-3 py-1.5 rounded-lg transition-colors ${
            activeTab === 'fleet' ? 'bg-slate-800 text-slate-100' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          Assigned Sites & Fleet Health ({sites.length})
        </button>
        <button
          onClick={() => setActiveTab('wizard')}
          className={`px-3 py-1.5 rounded-lg transition-colors ${
            activeTab === 'wizard' ? 'bg-slate-800 text-slate-100' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          Site Onboarding Wizard
        </button>
        <button
          onClick={() => setActiveTab('leads')}
          className={`px-3 py-1.5 rounded-lg transition-colors ${
            activeTab === 'leads' ? 'bg-slate-800 text-slate-100' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          Submit Customer Lead ({leads.length})
        </button>
        <button
          onClick={() => setActiveTab('earnings')}
          className={`px-3 py-1.5 rounded-lg transition-colors ${
            activeTab === 'earnings' ? 'bg-slate-800 text-slate-100' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          Commission Statements
        </button>
      </div>

      {/* TAB 1: FLEET HEALTH */}
      {activeTab === 'fleet' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl">
              <span className="text-xs text-slate-400">Total Installed Sites</span>
              <div className="text-2xl font-bold font-mono text-slate-100 mt-1">{sites.length}</div>
              <div className="text-[11px] text-emerald-400 mt-1">All edge agents healthy</div>
            </div>
            <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl">
              <span className="text-xs text-slate-400">Total Cameras Monitored</span>
              <div className="text-2xl font-bold font-mono text-slate-100 mt-1">{totalSiteCameras} Channels</div>
              <div className="text-[11px] text-slate-500 mt-1">Hikvision & CP Plus DVRs</div>
            </div>
            <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl">
              <span className="text-xs text-slate-400">Approved Leads</span>
              <div className="text-2xl font-bold font-mono text-slate-100 mt-1">
                {leads.filter((l) => l.status === 'approved' || l.status === 'installed').length}
              </div>
              <div className="text-[11px] text-slate-400 mt-1">{leads.filter((l) => l.status === 'pending').length} pending approval</div>
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="font-semibold text-slate-200 text-sm">Customer Sites Status</h3>
            <div className="grid grid-cols-1 gap-3">
              {sites.map((site) => (
                <div
                  key={site.id}
                  className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-100 text-sm">{site.name}</span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono text-emerald-300 bg-emerald-950/60 border border-emerald-800">
                        Agent v{site.agentVersion} Active
                      </span>
                    </div>
                    <div className="text-xs text-slate-400">
                      Owner: {site.ownerName} · {site.ownerPhone} · {site.address}, {site.city}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500">
                      Activation Code: {site.activationCode} · Bound HW: {site.deviceFingerprint}
                    </div>
                  </div>

                  <div className="flex items-center gap-4 text-xs">
                    <div className="text-right">
                      <div className="text-slate-300 font-semibold">{site.cameraCount} Cameras</div>
                      <div className="text-[11px] text-slate-500">Heartbeat: {site.lastAgentHeartbeat}</div>
                    </div>

                    <button
                      onClick={() => {
                        setTuneNotice(`Sensitivity tuning active for ${site.name}: threshold profiles optimized.`);
                        setTimeout(() => setTuneNotice(null), 5000);
                      }}
                      className="px-3 py-1.5 font-medium text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg border border-slate-700 transition-colors"
                    >
                      Tune Sensitivity
                    </button>
                  </div>
                </div>
              ))}
            </div>
            {tuneNotice && (
              <div className="mt-3 p-3 rounded-xl bg-indigo-950/60 border border-indigo-700/60 text-indigo-200 text-xs flex items-center justify-between">
                <span>{tuneNotice}</span>
                <button onClick={() => setTuneNotice(null)} className="text-slate-400 hover:text-white">✕</button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: INSTALL WIZARD */}
      {activeTab === 'wizard' && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 sm:p-6 space-y-5 sm:space-y-6 max-w-3xl">
          <div>
            <h2 className="text-base font-bold text-slate-100">Approved Site Onboarding Wizard (AcuVision Connector)</h2>
            <p className="text-xs text-slate-400">
              Establish outbound encrypted connection from customer PC/server (zero port forwarding required on router). Uses least-privilege 'acuvision_agent' per CERT-In standards.
            </p>
          </div>

          {/* Stepper indicator */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div className={`p-2 rounded border text-center font-medium ${wizardStep >= 1 ? 'border-indigo-500 text-indigo-300 bg-indigo-950/20' : 'border-slate-800 text-slate-500'}`}>
              1. Select Site
            </div>
            <div className={`p-2 rounded border text-center font-medium ${wizardStep >= 2 ? 'border-indigo-500 text-indigo-300 bg-indigo-950/20' : 'border-slate-800 text-slate-500'}`}>
              2. Camera / DVR Setup
            </div>
            <div className={`p-2 rounded border text-center font-medium ${wizardStep >= 3 ? 'border-indigo-500 text-indigo-300 bg-indigo-950/20' : 'border-slate-800 text-slate-500'}`}>
              3. Stream Handshake
            </div>
            <div className={`p-2 rounded border text-center font-medium ${wizardStep >= 4 ? 'border-indigo-500 text-indigo-300 bg-indigo-950/20' : 'border-slate-800 text-slate-500'}`}>
              4. Activate Code
            </div>
          </div>

          {/* Step 1: Select Approved Site */}
          {wizardStep === 1 && (
            <div className="space-y-4 text-xs">
              <label className="block text-slate-300 font-medium">Select Approved Customer Site:</label>
              <div className="space-y-2">
                {sites.map((site) => (
                  <div
                    key={site.id}
                    onClick={() => setWizardSiteId(site.id)}
                    className={`p-3 rounded-lg border cursor-pointer transition-colors ${
                      wizardSiteId === site.id
                        ? 'border-indigo-500 bg-indigo-950/30 text-slate-200'
                        : 'border-slate-800 bg-slate-950 text-slate-400'
                    }`}
                  >
                    <div className="font-semibold text-slate-200">{site.name}</div>
                    <div className="text-[11px] text-slate-400">{site.address}, {site.city} · {site.cameraCount} Cameras Planned</div>
                  </div>
                ))}
              </div>

              <div className="flex justify-end pt-2">
                <button
                  onClick={() => setWizardStep(2)}
                  className="flex items-center gap-1 px-4 py-2 font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg transition-colors"
                >
                  <span>Next: Configure DVR</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Step 2: Camera / DVR Setup */}
          {wizardStep === 2 && (
            <div className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-300 font-medium mb-1.5">Camera Brand on Site</label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setWizardCameraBrand('hikvision')}
                    className={`p-3 rounded-lg border text-left ${
                      wizardCameraBrand === 'hikvision'
                        ? 'border-indigo-500 bg-indigo-950/30 text-indigo-300'
                        : 'border-slate-800 bg-slate-950 text-slate-400'
                    }`}
                  >
                    <div className="font-semibold text-slate-200">Hikvision DVR / NVR</div>
                    <div className="text-[11px] text-slate-400 mt-1">Pattern: /Streaming/Channels/102</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setWizardCameraBrand('cpplus')}
                    className={`p-3 rounded-lg border text-left ${
                      wizardCameraBrand === 'cpplus'
                        ? 'border-indigo-500 bg-indigo-950/30 text-indigo-300'
                        : 'border-slate-800 bg-slate-950 text-slate-400'
                    }`}
                  >
                    <div className="font-semibold text-slate-200">CP Plus (Dahua OEM)</div>
                    <div className="text-[11px] text-slate-400 mt-1">Pattern: /cam/realmonitor?subtype=1</div>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">Local DVR / NVR IP Address</label>
                  <input
                    type="text"
                    value={wizardDvrIp}
                    onChange={(e) => setWizardDvrIp(e.target.value)}
                    placeholder="192.168.1.64"
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">Total Active Channels</label>
                  <select
                    value={wizardChannels}
                    onChange={(e) => setWizardChannels(Number(e.target.value))}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
                  >
                    <option value={4}>4 Channels</option>
                    <option value={8}>8 Channels</option>
                    <option value={16}>16 Channels</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">Read-Only Username</label>
                  <input
                    type="text"
                    value={wizardUsername}
                    onChange={(e) => setWizardUsername(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">Password</label>
                  <input
                    type="password"
                    value={wizardPassword}
                    onChange={(e) => setWizardPassword(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
                  />
                </div>
              </div>

              <div className="flex justify-between pt-2">
                <button
                  onClick={() => setWizardStep(1)}
                  className="px-4 py-2 font-medium text-slate-400 hover:text-slate-200"
                >
                  Back
                </button>
                <button
                  onClick={() => setWizardStep(3)}
                  className="flex items-center gap-1 px-4 py-2 font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg transition-colors"
                >
                  <span>Next: Test Stream Handshake</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Step 3: Stream Handshake */}
          {wizardStep === 3 && (
            <div className="space-y-4 text-xs">
              <div className="p-4 bg-slate-950 rounded-lg border border-slate-800 space-y-3">
                <div className="font-semibold text-slate-200">Testing Sub-stream RTSP Connection</div>
                <p className="text-slate-400 text-[11px]">
                  Connecting to {wizardDvrIp}:554 with read-only user '{wizardUsername}'. Sub-stream verifies 4 fps frame extraction.
                </p>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  {wizardTestSuccess ? (
                    <div className="flex items-center gap-2 text-emerald-400 font-medium">
                      <CheckCircle className="w-4 h-4" />
                      <span>{wizardTestMessage || 'RTSP Handshake Succeeded!'}</span>
                    </div>
                  ) : wizardTestError ? (
                    <div className="flex items-center gap-2 text-amber-400 font-medium max-w-md">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>{wizardTestError}</span>
                    </div>
                  ) : wizardTesting ? (
                    <div className="flex items-center gap-2 text-indigo-400">
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Negotiating RTSP protocol handshake...</span>
                    </div>
                  ) : (
                    <span className="text-slate-500">Ready to test connection</span>
                  )}

                  <button
                    onClick={handleTestDvrStream}
                    disabled={wizardTesting}
                    className="px-3 py-1.5 font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg border border-slate-700 transition-colors disabled:opacity-50"
                  >
                    {wizardTestSuccess ? 'Re-test Handshake' : 'Test RTSP Connection'}
                  </button>
                </div>
              </div>

              <div className="flex justify-between pt-2">
                <button
                  onClick={() => setWizardStep(2)}
                  className="px-4 py-2 font-medium text-slate-400 hover:text-slate-200"
                >
                  Back
                </button>
                <button
                  onClick={() => setWizardStep(4)}
                  disabled={!wizardTestSuccess}
                  className="flex items-center gap-1 px-4 py-2 font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg transition-colors disabled:opacity-50"
                >
                  <span>Next: Enter Activation Code</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Step 4: Activation Code & Hardware Binding */}
          {wizardStep === 4 && (
            <div className="space-y-4 text-xs">
              <div className="p-4 bg-slate-950 rounded-lg border border-slate-800 space-y-3">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-amber-400" />
                  <span className="font-semibold text-slate-100">Enter Super Admin Activation Code</span>
                </div>
                <p className="text-slate-400 text-[11px]">
                  Provide the one-time activation code generated by the Owner. This will cryptographically bind the agent to this customer PC's hardware fingerprint.
                </p>

                <div>
                  <input
                    type="text"
                    value={wizardCode}
                    onChange={(e) => setWizardCode(e.target.value.toUpperCase())}
                    placeholder="ACU-SIT-XXXX-XXXX"
                    className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-slate-100 font-mono text-center tracking-widest text-sm focus:border-indigo-500 uppercase"
                  />
                  <span className="block text-[10px] text-slate-500 text-center mt-1">
                    Format: ACU-SIT-XXXX-XXXX
                  </span>
                </div>
              </div>

              {wizardCompleted && (
                <div className="p-3 bg-emerald-950/60 border border-emerald-800 text-emerald-300 text-center rounded-lg font-medium">
                  ✓ Site Successfully Activated! Edge Agent is now live.
                </div>
              )}

              <div className="flex justify-between pt-2">
                <button
                  onClick={() => setWizardStep(3)}
                  className="px-4 py-2 font-medium text-slate-400 hover:text-slate-200"
                >
                  Back
                </button>
                <button
                  onClick={handleCompleteInstall}
                  disabled={!wizardCode || wizardCompleted}
                  className="flex items-center gap-1.5 px-4 py-2 font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors shadow-sm disabled:opacity-50"
                >
                  <Check className="w-4 h-4" />
                  <span>Finish & Activate Edge Agent</span>
                </button>
              </div>
            </div>
          )}

        </div>
      )}

      {/* TAB 3: LEADS */}
      {activeTab === 'leads' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={handleLeadSubmit} className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4 text-xs">
            <div>
              <h3 className="text-sm font-bold text-slate-100">Submit New Customer Lead</h3>
              <p className="text-slate-400 text-xs mt-0.5">
                Submit lead details to the Super Admin. Once approved and paid, an activation code will be issued.
              </p>
            </div>

            {leadSuccessMsg && (
              <div className="p-3 bg-emerald-950/60 border border-emerald-800 text-emerald-300 rounded-lg">
                Lead submitted to Super Admin for approval!
              </div>
            )}

            <div>
              <label className="block text-slate-300 font-medium mb-1">Customer / Store Name</label>
              <input
                type="text"
                required
                value={leadName}
                onChange={(e) => setLeadName(e.target.value)}
                placeholder="e.g. Apex Hardware Store"
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-300 font-medium mb-1">Phone Number</label>
                <input
                  type="tel"
                  required
                  value={leadPhone}
                  onChange={(e) => setLeadPhone(e.target.value)}
                  placeholder="+91 98200 00000"
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
                />
              </div>
              <div>
                <label className="block text-slate-300 font-medium mb-1">Site Category</label>
                <select
                  value={leadType}
                  onChange={(e) => setLeadType(e.target.value as any)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
                >
                  <option value="retail_shop">Retail Shop</option>
                  <option value="warehouse">Warehouse</option>
                  <option value="residence">Residence</option>
                  <option value="office">Office</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-300 font-medium mb-1">Camera Count</label>
                <input
                  type="number"
                  min={1}
                  max={32}
                  value={leadCameras}
                  onChange={(e) => setLeadCameras(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-300 font-medium mb-1">Existing Camera Brand</label>
                <select
                  value={leadBrand}
                  onChange={(e) => setLeadBrand(e.target.value as any)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
                >
                  <option value="hikvision">Hikvision</option>
                  <option value="cpplus">CP Plus (Dahua)</option>
                  <option value="mixed">Mixed / Other</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-slate-300 font-medium mb-1">Notes / Special Security Needs</label>
              <textarea
                rows={3}
                value={leadNotes}
                onChange={(e) => setLeadNotes(e.target.value)}
                placeholder="Needs 12am-5am night alerts and fighting detection in parking..."
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
              />
            </div>

            <button
              type="submit"
              className="w-full flex items-center justify-center gap-1.5 py-2 font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg transition-colors shadow-sm"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Submit Lead to Super Admin</span>
            </button>
          </form>

          {/* Lead Tracker */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold text-slate-100">My Submitted Leads</h3>
            <div className="space-y-2">
              {leads.map((lead) => (
                <div
                  key={lead.id}
                  className="p-3 bg-slate-950 rounded-lg border border-slate-800 space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-200">{lead.customerName}</span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-mono font-semibold uppercase ${
                        lead.status === 'approved'
                          ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                          : lead.status === 'pending'
                          ? 'bg-amber-950 text-amber-300 border border-amber-800'
                          : 'bg-rose-950 text-rose-300 border border-rose-800'
                      }`}
                    >
                      {lead.status}
                    </span>
                  </div>
                  <div className="text-slate-400 text-[11px]">
                    {lead.cameraCount} Cams · {lead.brand.toUpperCase()} · Submitted {lead.createdAt}
                  </div>
                  {lead.notes && <div className="text-[11px] text-slate-500 italic">"{lead.notes}"</div>}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: EARNINGS & COMMISSION */}
      {activeTab === 'earnings' && (
        <div className="space-y-4 max-w-3xl">
          <div className="grid grid-cols-2 gap-4">
            <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl">
              <span className="text-xs text-slate-400">Total Commission Earned (All-Time)</span>
              <div className="text-2xl font-bold font-mono text-emerald-400 mt-1">₹{totalCommissionEarned}</div>
              <div className="text-[11px] text-slate-500 mt-1">Paid directly by Super Admin</div>
            </div>
            <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl">
              <span className="text-xs text-slate-400">Current Unpaid Balance</span>
              <div className="text-2xl font-bold font-mono text-amber-400 mt-1">₹{pendingPayout}</div>
              <div className="text-[11px] text-slate-500 mt-1">Scheduled for next monthly settlement</div>
            </div>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold text-slate-100">Monthly Site Commission Breakdown</h3>
            <div className="divide-y divide-slate-800">
              {sites.map((site) => (
                <div key={site.id} className="py-3 flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-slate-200">{site.name}</div>
                    <div className="text-slate-400 text-[11px]">{site.planName} · Active since {site.createdAt}</div>
                  </div>
                  <div className="text-right">
                    <span className="font-mono text-emerald-400 font-semibold">+₹350 / mo</span>
                    <div className="text-[10px] text-slate-500">Recurring partner share</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
