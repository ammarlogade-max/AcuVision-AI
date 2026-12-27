import React, { useState } from 'react';
import { X, Copy, Check, Database, Shield, Server, HardDrive, Terminal } from 'lucide-react';
import { SUPABASE_SQL_SCHEMA } from '../assets/supabaseSql.ts';
import { downloadPhase1Zip } from '../utils/zipExporter.ts';

interface SupabaseSetupModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SupabaseSetupModal: React.FC<SupabaseSetupModalProps> = ({ isOpen, onClose }) => {
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState<'sql' | 'storage' | 'agent' | 'architecture'>('sql');

  if (!isOpen) return null;

  const handleCopySql = () => {
    navigator.clipboard.writeText(SUPABASE_SQL_SCHEMA);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-200">
      <div className="bg-slate-900 border border-slate-800 rounded-xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/60">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-slate-100">Supabase & Edge Architecture Guide</h2>
              <p className="text-xs text-slate-400">Phase 1 ₹0 Free Tier Deployment Blueprint</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => downloadPhase1Zip()}
              className="px-3 py-1.5 text-xs font-medium text-emerald-400 bg-emerald-950/50 border border-emerald-700/50 rounded-lg hover:bg-emerald-900/50 transition-colors"
            >
              Download All Files (.zip)
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-100 hover:bg-slate-800 rounded-lg transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tab Bar */}
        <div className="flex items-center gap-1 px-6 pt-3 border-b border-slate-800 bg-slate-950/30 text-xs">
          <button
            onClick={() => setActiveTab('sql')}
            className={`flex items-center gap-2 px-3 py-2 border-b-2 font-medium transition-colors ${
              activeTab === 'sql'
                ? 'border-emerald-500 text-emerald-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Database className="w-3.5 h-3.5" />
            1. PostgreSQL Schema (SQL)
          </button>
          <button
            onClick={() => setActiveTab('storage')}
            className={`flex items-center gap-2 px-3 py-2 border-b-2 font-medium transition-colors ${
              activeTab === 'storage'
                ? 'border-emerald-500 text-emerald-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <HardDrive className="w-3.5 h-3.5" />
            2. Storage & 7-Day Auto Delete
          </button>
          <button
            onClick={() => setActiveTab('agent')}
            className={`flex items-center gap-2 px-3 py-2 border-b-2 font-medium transition-colors ${
              activeTab === 'agent'
                ? 'border-emerald-500 text-emerald-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Terminal className="w-3.5 h-3.5" />
            3. On-Site Python Agent
          </button>
          <button
            onClick={() => setActiveTab('architecture')}
            className={`flex items-center gap-2 px-3 py-2 border-b-2 font-medium transition-colors ${
              activeTab === 'architecture'
                ? 'border-emerald-500 text-emerald-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            4. Anti-Bypass Security
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto space-y-4 flex-1 text-sm text-slate-300">
          
          {activeTab === 'sql' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between bg-slate-950 p-3 rounded-lg border border-slate-800">
                <div className="text-xs text-slate-300">
                  <span className="font-semibold text-emerald-400">Step 1:</span> Copy and paste this SQL into your Supabase project's{' '}
                  <span className="text-slate-100 font-mono">SQL Editor</span> and click <span className="text-slate-100 font-semibold">Run</span>.
                </div>
                <button
                  onClick={handleCopySql}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-100 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition-colors shrink-0"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied SQL!' : 'Copy SQL Schema'}
                </button>
              </div>

              <div className="relative">
                <pre className="bg-slate-950 p-4 rounded-lg border border-slate-800/80 font-mono text-xs text-slate-300 overflow-x-auto max-h-[380px] leading-relaxed">
                  {SUPABASE_SQL_SCHEMA}
                </pre>
              </div>

              <div className="grid grid-cols-3 gap-3 text-xs">
                <div className="p-3 bg-slate-950/70 border border-slate-800 rounded-lg">
                  <div className="font-semibold text-slate-100 mb-1">14 Core Tables</div>
                  <div className="text-slate-400">Organizations, Sites, Cameras, Rules, Alerts, Leads, Licenses & Audits.</div>
                </div>
                <div className="p-3 bg-slate-950/70 border border-slate-800 rounded-lg">
                  <div className="font-semibold text-slate-100 mb-1">Row Level Security (RLS)</div>
                  <div className="text-slate-400">Customers view only their own alerts. Agents can only write authorized events.</div>
                </div>
                <div className="p-3 bg-slate-950/70 border border-slate-800 rounded-lg">
                  <div className="font-semibold text-slate-100 mb-1">100% Free Forever</div>
                  <div className="text-slate-400">Runs cleanly within Supabase's 500MB DB & 1GB storage limits.</div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'storage' && (
            <div className="space-y-4">
              <div className="p-4 bg-slate-950 rounded-lg border border-slate-800 space-y-3">
                <h3 className="font-semibold text-slate-100 flex items-center gap-2">
                  <HardDrive className="w-4 h-4 text-emerald-400" />
                  Configuring the Snapshot Storage Bucket
                </h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Video footage never leaves the customer's site. Only lightweight JPEG snapshot frames (approx. 40-50 KB each) are uploaded when an incident triggers.
                </p>
                
                <ol className="list-decimal list-inside space-y-2 text-xs text-slate-300">
                  <li>In your Supabase Dashboard, click on <strong className="text-slate-100">Storage</strong> in the left sidebar.</li>
                  <li>Click <strong className="text-slate-100">New Bucket</strong>.</li>
                  <li>Name the bucket: <code className="text-emerald-400 bg-slate-900 px-1 py-0.5 rounded">cctv-snapshots</code>.</li>
                  <li>Toggle <strong className="text-slate-100">Public bucket</strong> to <strong className="text-emerald-400">ON</strong>.</li>
                  <li>Click <strong className="text-slate-100">Save</strong>.</li>
                </ol>
              </div>

              <div className="p-4 bg-slate-950 rounded-lg border border-slate-800 space-y-2">
                <h4 className="font-semibold text-slate-100 text-xs">7-Day Retention Rule (Zero Cost MVP)</h4>
                <p className="text-xs text-slate-400">
                  Under Storage Policies or via a simple scheduled cron, delete snapshots older than 7 days. At 10 customers averaging 20 alerts/day, total storage stays under 70 MB — well within Supabase's 1 GB free quota!
                </p>
              </div>
            </div>
          )}

          {activeTab === 'agent' && (
            <div className="space-y-4">
              <div className="p-4 bg-slate-950 rounded-lg border border-slate-800 space-y-3">
                <h3 className="font-semibold text-slate-100 flex items-center gap-2">
                  <Terminal className="w-4 h-4 text-emerald-400" />
                  Running the Edge Agent on Customer PC (₹0 Extra Hardware)
                </h3>
                <p className="text-xs text-slate-400">
                  Any existing shop laptop or desktop (Windows 10/11 or Ubuntu) with Python 3.9+ installed will run the agent smoothly. Sub-stream consumes less than 5% CPU!
                </p>
                
                <div className="bg-slate-900 p-3 rounded font-mono text-xs text-emerald-300 space-y-1">
                  <div># 1. Install dependencies</div>
                  <div className="text-slate-100">pip install opencv-python-headless requests numpy</div>
                  <div className="pt-2"># 2. Run the agent with your activation code</div>
                  <div className="text-slate-100">python edge_agent.py</div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 bg-slate-950 rounded-lg border border-slate-800">
                  <span className="font-semibold text-slate-200">Hikvision Sub-stream:</span>
                  <div className="text-slate-400 font-mono mt-1 text-[11px] break-all">
                    rtsp://admin:pass@IP:554/Streaming/Channels/102
                  </div>
                </div>
                <div className="p-3 bg-slate-950 rounded-lg border border-slate-800">
                  <span className="font-semibold text-slate-200">CP Plus / Dahua Sub-stream:</span>
                  <div className="text-slate-400 font-mono mt-1 text-[11px] break-all">
                    rtsp://admin:pass@IP:554/cam/realmonitor?channel=1&subtype=1
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'architecture' && (
            <div className="space-y-4">
              <div className="p-4 bg-slate-950 rounded-lg border border-slate-800 space-y-3">
                <h3 className="font-semibold text-slate-100 flex items-center gap-2">
                  <Shield className="w-4 h-4 text-indigo-400" />
                  Anti-Piracy & Installer Control (SRS Section 9)
                </h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Only the Super Admin (Owner) can generate activation codes, create customer organizations, and set pricing. Installers cannot resell or copy the agent:
                </p>

                <div className="space-y-2 text-xs">
                  <div className="flex items-start gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 mt-1.5 shrink-0" />
                    <span><strong>Hardware Fingerprint Binding:</strong> Once an activation code is used, the agent records the CPU/motherboard hash. Running it on another machine is rejected.</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 mt-1.5 shrink-0" />
                    <span><strong>5-Minute Heartbeat Validation:</strong> The agent pings the server every 5 minutes. If a customer cancels or an installer tries to steal the feed, the Super Admin revokes the license with 1 click.</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 mt-1.5 shrink-0" />
                    <span><strong>Cloud Value Lock:</strong> The edge detector only spots events; all push notifications, web dashboard history, snapshot galleries, and audit logs live on your cloud.</span>
                  </div>
                </div>
              </div>
            </div>
          )}

        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-3 border-t border-slate-800 bg-slate-950/80">
          <span className="text-xs text-slate-500">AcuVision AI Architecture & SRS v1.0 Compliant</span>
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-900 bg-slate-100 hover:bg-white rounded-lg transition-colors"
          >
            Close Guide
          </button>
        </div>

      </div>
    </div>
  );
};
