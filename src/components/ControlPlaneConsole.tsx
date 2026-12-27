import React, { useState, useEffect } from 'react';
import { 
  Network, Server, Cpu, Layers, HardDrive, Shield, 
  Activity, Zap, RefreshCw, CheckCircle2, AlertTriangle, 
  TrendingUp, IndianRupee, Globe, Lock, Play, ArrowRight,
  Database, Radio, FileText, ChevronRight, Upload, Clock, 
  Check, Users, Eye, Sliders, Box
} from 'lucide-react';
import { FleetEconomicsBenchmark } from '../types/index.ts';
import { apiFetch } from '../utils/api.ts';

export const ControlPlaneConsole: React.FC = () => {
  const [activeSubTab, setActiveSubTab] = useState<'hierarchy' | 'gateway' | 'ai_tracking' | 'events' | 'onboarding' | 'economics' | 'load_test'>('hierarchy');
  
  // Data states
  const [hierarchyData, setHierarchyData] = useState<any>(null);
  const [gwTelemetry, setGwTelemetry] = useState<any>(null);
  const [aiTelemetry, setAiTelemetry] = useState<any>(null);
  const [activeTracks, setActiveTracks] = useState<any[]>([]);
  const [eventHistory, setEventHistory] = useState<any[]>([]);
  const [obsSnapshot, setObsSnapshot] = useState<any>(null);
  const [economics, setEconomics] = useState<FleetEconomicsBenchmark | null>(null);
  const [selectedCamCount, setSelectedCamCount] = useState<number>(10);

  // Benchmarking states
  const [localBenchResult, setLocalBenchResult] = useState<any>(null);
  const [stressReport, setStressReport] = useState<any>(null);
  const [stressTargetCount, setStressTargetCount] = useState<number>(10000);
  const [isStressTesting, setIsStressTesting] = useState<boolean>(false);
  const [isLocalBenching, setIsLocalBenching] = useState<boolean>(false);

  // Mass Onboarding form state
  const [onboardBrand, setOnboardBrand] = useState<'hikvision' | 'cpplus' | 'dahua'>('hikvision');
  const [onboardHost, setOnboardHost] = useState('103.21.200.45');
  const [onboardChannels, setOnboardChannels] = useState(8);
  const [onboardUsername, setOnboardUsername] = useState('admin');
  const [onboardPassword, setOnboardPassword] = useState('AdminPass2026!');
  const [discoveryResult, setDiscoveryResult] = useState<any>(null);
  const [isDiscovering, setIsDiscovering] = useState<boolean>(false);

  useEffect(() => {
    fetchAllTelemetry();
  }, [selectedCamCount]);

  const fetchAllTelemetry = async () => {
    try {
      const [hRes, gRes, aRes, tRes, eRes, oRes, ecRes] = await Promise.all([
        apiFetch('/api/control-plane/hierarchy'),
        apiFetch('/api/stream-gateway/telemetry'),
        apiFetch('/api/ai-engine/telemetry'),
        apiFetch('/api/tracking/active-tracks'),
        apiFetch('/api/event-bus/history'),
        apiFetch('/api/observability/snapshot'),
        apiFetch(`/api/control-plane/economics?cams=${selectedCamCount}`),
      ]);

      setHierarchyData(await hRes.json());
      setGwTelemetry(await gRes.json());
      setAiTelemetry(await aRes.json());
      setActiveTracks(await tRes.json());
      setEventHistory(await eRes.json());
      setObsSnapshot(await oRes.json());
      setEconomics(await ecRes.json());
    } catch (err) {
      console.error('Failed to load telemetry', err);
    }
  };

  const handleRunLocalAiBenchmark = async () => {
    setIsLocalBenching(true);
    try {
      const res = await apiFetch('/api/ai-engine/benchmark', { method: 'POST' });
      setLocalBenchResult(await res.json());
    } catch (err) {
      console.error('AI benchmark failed', err);
    } finally {
      setIsLocalBenching(false);
    }
  };

  const handleRunStressTest = async () => {
    setIsStressTesting(true);
    try {
      const res = await apiFetch('/api/observability/stress-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cameraCount: stressTargetCount }),
      });
      setStressReport(await res.json());
    } catch (err) {
      console.error('Stress test failed', err);
    } finally {
      setIsStressTesting(false);
    }
  };

  const handleDiscoverNvr = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsDiscovering(true);
    setDiscoveryResult(null);
    try {
      const res = await apiFetch('/api/mass-onboarding/discover-nvr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          siteId: 'site-01',
          tenantId: 'org-sharma-group',
          brand: onboardBrand,
          host: onboardHost,
          port: 554,
          channelsCount: onboardChannels,
          username: onboardUsername,
          password: onboardPassword,
          aiProfileDefault: 'essential_curfew',
        }),
      });
      const data = await res.json();
      setDiscoveryResult(data);
      fetchAllTelemetry();
    } catch (err) {
      console.error('NVR Discovery failed', err);
    } finally {
      setIsDiscovering(false);
    }
  };

  return (
    <div className="space-y-5">
      
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono text-slate-500 mb-1">
            <span>AcuVision Cloud Platform</span>
            <span>/</span>
            <span>Enterprise Suite</span>
            <span>/</span>
            <span className="text-emerald-400 font-bold">Phases Z21 → Z35 Complete</span>
          </div>
          <h1 className="text-lg sm:text-xl font-bold text-slate-100 flex items-center gap-2.5">
            <Server className="w-5 h-5 text-indigo-400" />
            <span>100K+ Camera Architecture & Fleet Operations</span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Hardware-free, tenant-isolated cloud video intelligence with Level 0 (₹0) pilot and Level 4 (100K) autoscaling.
          </p>
        </div>

        <button
          onClick={fetchAllTelemetry}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-300 bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-lg transition-colors self-start sm:self-auto"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh All Telemetry</span>
        </button>
      </div>

      {/* Sub-Navigation Tabs across the 7 Architecture Pillars */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-2 text-xs border-b border-slate-800/80">
        {[
          { id: 'hierarchy', label: '1. Fleet Hierarchy (Z21)', icon: Layers },
          { id: 'gateway', label: '2. Stream Gateway (Z23/Z24)', icon: Radio },
          { id: 'ai_tracking', label: '3. AI & Tracking (Z25/Z27)', icon: Cpu },
          { id: 'events', label: '4. Event Bus & Rules (Z28/Z29)', icon: Activity },
          { id: 'onboarding', label: '5. 1-Click Onboard (Z32)', icon: Upload },
          { id: 'economics', label: '6. Unit Economics (Z26/Z34)', icon: IndianRupee },
          { id: 'load_test', label: '7. 100K Load Test (Z35)', icon: Zap },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveSubTab(tab.id as any)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg whitespace-nowrap transition-colors font-medium ${
                isActive
                  ? 'bg-indigo-600 text-white font-bold shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: FLEET HIERARCHY (Z21) */}
      {activeSubTab === 'hierarchy' && (
        <div className="space-y-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                  <Layers className="w-4 h-4 text-emerald-400" />
                  <span>Phase Z21: Multi-Tenant Hierarchy (Tenant → Site → NVR → Cameras)</span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Tenant-scoped data model. Credentials encrypted at rest with AES-256 KMS Vault.
                </p>
              </div>
              <span className="text-xs font-mono text-emerald-400 bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-800">
                ACTIVE TENANT: {hierarchyData?.organization?.name || 'Sharma Group'}
              </span>
            </div>

            <div className="space-y-3">
              {hierarchyData?.sites?.map((site: any) => (
                <div key={site.id} className="bg-slate-950 border border-slate-800 rounded-lg p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-400" />
                      <span className="text-xs font-bold text-slate-200">{site.name}</span>
                      <span className="text-[11px] font-mono text-slate-400">· {site.city}</span>
                    </div>
                    <span className="text-[11px] font-mono text-slate-400">
                      Site ID: {site.id}
                    </span>
                  </div>

                  {site.nvrs && site.nvrs.length > 0 ? (
                    <div className="space-y-2">
                      {site.nvrs.map((nvr: any) => (
                        <div key={nvr.id} className="bg-slate-900/80 p-3 rounded border border-slate-800 flex items-center justify-between text-xs">
                          <div className="flex items-center gap-3">
                            <HardDrive className="w-4 h-4 text-indigo-400" />
                            <div>
                              <div className="font-semibold text-slate-200">{nvr.name}</div>
                              <div className="text-[11px] font-mono text-slate-400">
                                {nvr.brand.toUpperCase()} · Host: {nvr.host}:{nvr.port} · {nvr.channelsCount} Channels
                              </div>
                            </div>
                          </div>
                          <span className="text-[11px] font-mono text-emerald-400 flex items-center gap-1">
                            <Lock className="w-3 h-3 text-emerald-500" />
                            AES-256 Vaulted
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: STREAM GATEWAY (Z23/Z24) */}
      {activeSubTab === 'gateway' && (
        <div className="space-y-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                  <Radio className="w-4 h-4 text-indigo-400" />
                  <span>Phase Z23: Multiplexed Ingestion & Phase Z24: 2-Stage Motion Gate</span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  1 camera stream ingested over TCP port 554 multiplexes across N consumers. CPU motion filter drops ~85% of idle frames.
                </p>
              </div>
              <span className="text-xs font-mono text-indigo-300">
                ACTIVE STREAMS: {gwTelemetry?.activeStreamsCount || 0}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {gwTelemetry?.streams?.map((st: any) => (
                <div key={st.cameraId} className="bg-slate-950 border border-slate-800 rounded-lg p-3.5 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-200">{st.cameraName}</span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-800 uppercase">
                      {st.status}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px] font-mono text-slate-400">
                    <div>Consumers: <strong className="text-slate-200">{st.consumersCount}</strong></div>
                    <div>Motion Active: <strong className={st.motionDetected ? 'text-rose-400' : 'text-emerald-400'}>{st.motionDetected ? 'YES' : 'IDLE'}</strong></div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: AI & TRACKING (Z25/Z27) */}
      {activeSubTab === 'ai_tracking' && (
        <div className="space-y-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800/80 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-amber-400" />
                  <span>Phase Z25: Model Registry & Phase Z27: Temporal Tracking State Machine</span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Converts raw detections into persistent Track IDs with dwell-time loitering counters.
                </p>
              </div>

              <button
                onClick={handleRunLocalAiBenchmark}
                disabled={isLocalBenching}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg transition-colors disabled:opacity-50"
              >
                <Play className={`w-3.5 h-3.5 ${isLocalBenching ? 'animate-spin' : 'fill-current'}`} />
                <span>{isLocalBenching ? 'Measuring...' : 'Run Phase Z26 Cost Benchmark'}</span>
              </button>
            </div>

            {/* Benchmark Output Box */}
            {localBenchResult && (
              <div className="bg-slate-950 border border-emerald-800/60 rounded-xl p-4 space-y-2 text-xs font-mono">
                <div className="text-emerald-400 font-bold flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Phase Z26 Benchmark Complete (Batch of {localBenchResult.framesTested} frames)</span>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2 pt-1 text-slate-300">
                  <div>Avg Latency: <strong className="text-slate-100">{localBenchResult.avgLatencyMs} ms</strong></div>
                  <div>Throughput: <strong className="text-slate-100">{localBenchResult.fpsThroughput} FPS</strong></div>
                  <div>Cameras/Core: <strong className="text-emerald-400">{localBenchResult.camerasPerWorkerCore} Cams</strong></div>
                  <div>Target Cost: <strong className="text-indigo-300">₹{localBenchResult.projectedMonthlyInrPerCam}/cam/mo</strong></div>
                </div>
              </div>
            )}

            {/* Active Tracks View */}
            <div>
              <h4 className="text-xs font-semibold text-slate-300 mb-2">Live Persistent Object Tracks (Phase Z27):</h4>
              {activeTracks.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs font-mono">
                  {activeTracks.map((t) => (
                    <div key={t.trackId} className="bg-slate-950 p-3 rounded-lg border border-slate-800 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-indigo-400 font-bold">{t.trackId} ({t.label})</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 uppercase">{t.state}</span>
                      </div>
                      <div className="text-slate-400 text-[11px]">Dwell Time: {t.dwellTimeSeconds}s · Confidence: {(t.confidence * 100).toFixed(0)}%</div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-4 bg-slate-950 rounded-lg border border-slate-800/60 text-xs text-slate-500 italic">
                  Zero active intrusions or loiterers currently in scene. Motion gate in idle power-save state.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: EVENT BUS & RULES (Z28/Z29/Z30) */}
      {activeSubTab === 'events' && (
        <div className="space-y-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                  <Activity className="w-4 h-4 text-emerald-400" />
                  <span>Phase Z28: Distributed Event Bus & Phase Z29/Z30 Rules & Evidence Pipeline</span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Pub/Sub decoupling with zero continuous video storage guarantee. Only confirmed incidents archive snapshots.
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-slate-300">Live In-Flight Event Stream (Last 10 Events):</h4>
              <div className="divide-y divide-slate-800/80 bg-slate-950 rounded-lg border border-slate-800 font-mono text-[11px]">
                {eventHistory.slice(0, 8).map((evt) => (
                  <div key={evt.id} className="p-3 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <span className="px-1.5 py-0.5 rounded bg-indigo-950 text-indigo-300 border border-indigo-800 text-[10px]">
                        {evt.topic}
                      </span>
                      <span className="text-slate-300 truncate max-w-xs">{evt.source}</span>
                    </div>
                    <span className="text-slate-500 text-[10px]">{new Date(evt.timestamp).toLocaleTimeString()}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: 1-CLICK MASS ONBOARDING (Z32) */}
      {activeSubTab === 'onboarding' && (
        <div className="space-y-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                <Upload className="w-4 h-4 text-indigo-400" />
                <span>Phase Z32: 1-Click NVR Auto-Discovery & Bulk Provisioning</span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Automatically detects and provisions up to 32 camera channels from any Hikvision, CP PLUS, or Dahua NVR in seconds.
              </p>
            </div>

            <form onSubmit={handleDiscoverNvr} className="space-y-3 bg-slate-950 p-4 rounded-xl border border-slate-800 text-xs">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1">NVR Brand</label>
                  <select
                    value={onboardBrand}
                    onChange={(e: any) => setOnboardBrand(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200"
                  >
                    <option value="hikvision">Hikvision</option>
                    <option value="cpplus">CP PLUS</option>
                    <option value="dahua">Dahua</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-400 mb-1">Public IP / DDNS</label>
                  <input
                    type="text"
                    value={onboardHost}
                    onChange={(e) => setOnboardHost(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 font-mono"
                    required
                  />
                </div>

                <div>
                  <label className="block text-slate-400 mb-1">Total Channels</label>
                  <select
                    value={onboardChannels}
                    onChange={(e) => setOnboardChannels(Number(e.target.value))}
                    className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 font-mono"
                  >
                    <option value={4}>4 Channels</option>
                    <option value={8}>8 Channels</option>
                    <option value={16}>16 Channels</option>
                    <option value={32}>32 Channels</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-400 mb-1">Admin Password</label>
                  <input
                    type="password"
                    value={onboardPassword}
                    onChange={(e) => setOnboardPassword(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200"
                    required
                  />
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={isDiscovering}
                  className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg transition-colors shadow-sm disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isDiscovering ? 'animate-spin' : ''}`} />
                  <span>{isDiscovering ? 'Scanning & Auto-Provisioning Channels...' : '1-Click Discover & Provision All Channels'}</span>
                </button>
              </div>
            </form>

            {discoveryResult && (
              <div className="bg-slate-950 border border-emerald-800/60 rounded-xl p-4 text-xs font-mono space-y-2">
                <div className="text-emerald-400 font-bold flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Successfully Discovered & Provisioned {discoveryResult.discoveredCameras.length} Camera Channels in {discoveryResult.durationMs}ms!</span>
                </div>
                <p className="text-slate-400 text-[11px]">
                  All sub-stream RTSP URLs configured, tripwire boundaries mapped, and AES-256 KMS secrets vaulted.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 6: UNIT ECONOMICS & OBSERVABILITY (Z26/Z34) */}
      {activeSubTab === 'economics' && (
        <div className="space-y-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                  <IndianRupee className="w-4 h-4 text-emerald-400" />
                  <span>Phase Z34: Fleet Unit Economics & Observability Metering</span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Real-time unit margins, compute cost per camera, and false-positive feedback analytics.
                </p>
              </div>
            </div>

            {obsSnapshot && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                <div className="bg-slate-950 p-3.5 rounded-lg border border-slate-800">
                  <span className="text-slate-400">Total Registered Cameras</span>
                  <div className="text-xl font-bold font-mono text-slate-100">{obsSnapshot.fleetSummary.totalCameras}</div>
                </div>
                <div className="bg-slate-950 p-3.5 rounded-lg border border-slate-800">
                  <span className="text-slate-400">Current Cost / Camera</span>
                  <div className="text-xl font-bold font-mono text-emerald-400">
                    {obsSnapshot.economics.costPerCameraInr === 0 ? '₹0.00' : `₹${obsSnapshot.economics.costPerCameraInr}/mo`}
                  </div>
                </div>
                <div className="bg-slate-950 p-3.5 rounded-lg border border-slate-800">
                  <span className="text-slate-400">Gross Margin Target</span>
                  <div className="text-xl font-bold font-mono text-indigo-300">{obsSnapshot.economics.grossMarginPercent}%</div>
                </div>
                <div className="bg-slate-950 p-3.5 rounded-lg border border-slate-800">
                  <span className="text-slate-400">False-Positive Rate</span>
                  <div className="text-xl font-bold font-mono text-amber-300">{obsSnapshot.feedback.falsePositiveRatePercent}%</div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 7: 100K SCALABILITY LOAD TEST HARNESS (Z35) */}
      {activeSubTab === 'load_test' && (
        <div className="space-y-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800/80 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                  <Zap className="w-4 h-4 text-amber-400" />
                  <span>Phase Z35: 100K Camera Scalability Test Harness</span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Simulates high-density load from 1,000 to 100,000 cameras to measure throughput and queue stability.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={stressTargetCount}
                  onChange={(e) => setStressTargetCount(Number(e.target.value))}
                  className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-200 font-mono"
                >
                  <option value={1000}>1,000 Cameras</option>
                  <option value={10000}>10,000 Cameras</option>
                  <option value={50000}>50,000 Cameras</option>
                  <option value={100000}>100,000 Cameras</option>
                </select>

                <button
                  onClick={handleRunStressTest}
                  disabled={isStressTesting}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg transition-colors disabled:opacity-50"
                >
                  <Play className={`w-3.5 h-3.5 ${isStressTesting ? 'animate-spin' : 'fill-current'}`} />
                  <span>{isStressTesting ? 'Executing...' : 'Run Scalability Stress Test'}</span>
                </button>
              </div>
            </div>

            {stressReport && (
              <div className="bg-slate-950 border border-emerald-800/60 rounded-xl p-4 space-y-3 font-mono text-xs">
                <div className="flex items-center justify-between text-emerald-400 font-bold">
                  <span className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    Scale Verification Passed: {stressReport.cameraLoadTarget.toLocaleString()} Cameras
                  </span>
                  <span className="text-slate-400 text-[11px]">Execution Time: {stressReport.simulationDurationMs}ms</span>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-2 pt-2 text-slate-300">
                  <div className="bg-slate-900/60 p-2.5 rounded border border-slate-800">
                    <span className="text-slate-500 text-[11px]">Ingestion Throughput:</span>
                    <div className="text-slate-100 font-bold">{stressReport.throughputFps.toLocaleString()} FPS</div>
                  </div>
                  <div className="bg-slate-900/60 p-2.5 rounded border border-slate-800">
                    <span className="text-slate-500 text-[11px]">Queue Latency:</span>
                    <div className="text-emerald-400 font-bold">{stressReport.queueLatencyMs} ms</div>
                  </div>
                  <div className="bg-slate-900/60 p-2.5 rounded border border-slate-800">
                    <span className="text-slate-500 text-[11px]">Worker Instances Needed:</span>
                    <div className="text-indigo-300 font-bold">{stressReport.projectedWorkersNeeded} Workers</div>
                  </div>
                  <div className="bg-slate-900/60 p-2.5 rounded border border-slate-800">
                    <span className="text-slate-500 text-[11px]">Monthly Infra Bill:</span>
                    <div className="text-amber-300 font-bold">₹{(stressReport.projectedMonthlyCloudCostInr / 100000).toFixed(2)} Lakh</div>
                  </div>
                </div>

                <p className="text-[11px] text-slate-400 pt-1 leading-relaxed">
                  {stressReport.notes}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

    </div>
  );
};
