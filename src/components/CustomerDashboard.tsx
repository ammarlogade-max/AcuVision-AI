import React, { Suspense, lazy, useState, useEffect } from 'react';
import {
  ShieldAlert,
  Camera as CameraIcon,
  Bell,
  Users,
  CheckCircle2,
  AlertTriangle,
  Eye,
  Plus,
  Filter,
  Clock,
  Sliders,
  Volume2,
  Flame,
  Moon,
  Activity,
  Check,
  X,
  Grid,
  Search,
  Send,
  Globe,
  Laptop,
  Car,
  UserX,
  Trash2,
  Download,
  ShieldCheck,
  KeyRound,
  Copy,
} from 'lucide-react';
import {
  Alert,
  Camera,
  SecurityRule,
  NotificationSetting,
  IncidentType,
  CustomerSite,
  EmergencyContact,
} from '../types/index.ts';
import { LiveCameraPlayer } from './LiveCameraPlayer.tsx';
import { subscribeToWebPush } from '../utils/webPush.ts';
import { speakNotification, AppLanguage, TRANSLATIONS } from '../utils/language.ts';
import {
  AccuracyMetricsResponse,
  apiCreateAgentKey,
  apiCreateCamera,
  apiDeleteCamera,
  apiFetchAccuracyMetrics,
  apiListAgentKeys,
  apiRevokeAgentKey,
  apiSaveCameraZone,
  apiTestWebPush,
  apiUrl,
} from '../utils/api.ts';
import { downloadPhase1Zip } from '../utils/zipExporter.ts';

const AddCameraModal = lazy(() => import('./AddCameraModal.tsx').then((m) => ({ default: m.AddCameraModal })));
const CloudDirectSetupModal = lazy(() =>
  import('./CloudDirectSetupModal.tsx').then((m) => ({ default: m.CloudDirectSetupModal }))
);
const AcuVisionConnectorModal = lazy(() =>
  import('./AcuVisionConnectorModal.tsx').then((m) => ({ default: m.AcuVisionConnectorModal }))
);
const CameraMatrixWall = lazy(() => import('./CameraMatrixWall.tsx').then((m) => ({ default: m.CameraMatrixWall })));
const AiForensicSearch = lazy(() => import('./AiForensicSearch.tsx').then((m) => ({ default: m.AiForensicSearch })));
const RestrictedZoneEditor = lazy(() =>
  import('./RestrictedZoneEditor.tsx').then((m) => ({ default: m.RestrictedZoneEditor }))
);
const IncidentEvidenceModal = lazy(() =>
  import('./IncidentEvidenceModal.tsx').then((m) => ({ default: m.IncidentEvidenceModal }))
);
const TelegramDispatchModal = lazy(() =>
  import('./TelegramDispatchModal.tsx').then((m) => ({ default: m.TelegramDispatchModal }))
);
const VehicleAnprPlateLog = lazy(() =>
  import('./VehicleAnprPlateLog.tsx').then((m) => ({ default: m.VehicleAnprPlateLog }))
);
const RepeatOffenderWatchlist = lazy(() =>
  import('./RepeatOffenderWatchlist.tsx').then((m) => ({ default: m.RepeatOffenderWatchlist }))
);

interface CustomerDashboardProps {
  cameras: Camera[];
  alerts: Alert[];
  rules: SecurityRule[];
  notifications: NotificationSetting;
  sites?: CustomerSite[];
  onAddCamera: (cam: Camera) => Promise<void> | void;
  onUpdateCameraLocal?: (cam: Camera) => void;
  onDeleteCameraLocal?: (cameraId: string) => void;
  onAlertTriggered: (alert: Alert) => void;
  onUpdateAlertStatus: (alertId: string, status: Alert['status'], notes?: string) => Promise<void> | void;
  onUpdateRule: (ruleId: string, updates: Partial<SecurityRule>) => Promise<void> | void;
  onUpdateNotifications: (updates: Partial<NotificationSetting>) => Promise<void> | void;
  onOpenRingtoneModal?: () => void;
  language: AppLanguage;
  onToggleLanguage: () => void;
  activeTab: string;
  onTabChange: (tab: any) => void;
}

export const CustomerDashboard: React.FC<CustomerDashboardProps> = ({
  cameras,
  alerts,
  rules,
  notifications,
  sites = [],
  onAddCamera,
  onUpdateCameraLocal,
  onDeleteCameraLocal,
  onAlertTriggered,
  onUpdateAlertStatus,
  onUpdateRule,
  onUpdateNotifications,
  onOpenRingtoneModal,
  language,
  activeTab,
  onTabChange,
}) => {
  const [selectedCameraId, setSelectedCameraId] = useState<string>(cameras[0]?.id || '');
  const [isAddCamOpen, setIsAddCamOpen] = useState(false);
  const [isConnectorOpen, setIsConnectorOpen] = useState(false);
  const [isCloudDirectOpen, setIsCloudDirectOpen] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [incidentFilter, setIncidentFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedAlertForModal, setSelectedAlertForModal] = useState<Alert | null>(null);
  const [evidenceAlert, setEvidenceAlert] = useState<Alert | null>(null);
  const [isTelegramModalOpen, setIsTelegramModalOpen] = useState(false);
  const [telegramTargetAlert, setTelegramTargetAlert] = useState<Alert | null>(null);

  const [activeTool, setActiveTool] = useState<'watchlist' | 'anpr' | 'search'>('watchlist');
  const [activeRuleSubTab, setActiveRuleSubTab] = useState<'rules' | 'zones'>('zones');
  const [newContactName, setNewContactName] = useState('');
  const [newContactRole, setNewContactRole] = useState('Security Guard');
  const [newContactPhone, setNewContactPhone] = useState('');

  const [accuracyMetrics, setAccuracyMetrics] = useState<AccuracyMetricsResponse | null>(null);
  const [agentKeys, setAgentKeys] = useState<Array<{ id: string; deviceFingerprint: string; isActive: boolean; createdAt: string; lastUsedAt?: string }>>([]);
  const [newlyIssuedAgentKey, setNewlyIssuedAgentKey] = useState<string>('');
  const [isGeneratingKey, setIsGeneratingKey] = useState(false);

  useEffect(() => {
    apiFetchAccuracyMetrics(sites[0]?.id)
      .then(setAccuracyMetrics)
      .catch(() => {});
  }, [alerts, sites]);

  useEffect(() => {
    if (activeTab === 'settings') {
      apiListAgentKeys()
        .then((rows) => setAgentKeys(Array.isArray(rows) ? rows : []))
        .catch(() => {});
    }
  }, [activeTab]);

  const handleGenerateAgentKey = async () => {
    setIsGeneratingKey(true);
    try {
      const created = await apiCreateAgentKey();
      setNewlyIssuedAgentKey(created.rawKey || '');
      const updated = await apiListAgentKeys();
      setAgentKeys(Array.isArray(updated) ? updated : []);
      setStatusMessage({ type: 'ok', text: 'New hashed Edge Agent API key issued. Save or download config now.' });
    } catch (err: any) {
      setStatusMessage({ type: 'err', text: err?.message || 'Could not create Edge Agent key.' });
    } finally {
      setIsGeneratingKey(false);
    }
  };

  const handleRevokeAgentKey = async (keyId: string) => {
    const ok = await apiRevokeAgentKey(keyId);
    if (ok) {
      setAgentKeys((prev) => prev.map((k) => (k.id === keyId ? { ...k, isActive: false } : k)));
      setStatusMessage({ type: 'ok', text: 'Edge Agent key revoked.' });
    }
  };

  const t = TRANSLATIONS[language];
  const unreviewedCount = alerts.filter((a) => a.status === 'new').length;
  const onlineCameras = cameras.filter((c) => c.status === 'online').length;
  const contacts: EmergencyContact[] = notifications.emergencyContacts || [];

  const filteredAlerts = alerts.filter((a) => {
    const matchType = incidentFilter === 'all' || a.incidentType === incidentFilter;
    const matchStatus = statusFilter === 'all' || a.status === statusFilter;
    return matchType && matchStatus;
  });

  const getIncidentIcon = (type: IncidentType) => {
    switch (type) {
      case 'accident':
        return <Activity className="w-4 h-4 text-rose-500" />;
      case 'late_night_arrival':
        return <Moon className="w-4 h-4 text-amber-500" />;
      case 'fighting':
        return <Flame className="w-4 h-4 text-red-500" />;
      case 'fire_smoke':
        return <Flame className="w-4 h-4 text-orange-500" />;
      case 'camera_tamper':
        return <CameraIcon className="w-4 h-4 text-slate-500" />;
      default:
        return <ShieldAlert className="w-4 h-4 text-blue-500" />;
    }
  };

  const handleEnablePush = async () => {
    const res = await subscribeToWebPush(sites[0]?.id || '');
    if (res.success) {
      await onUpdateNotifications({ webPushEnabled: true });
      setStatusMessage({ type: 'ok', text: 'Browser Web Push notifications enabled and saved.' });
    } else {
      setStatusMessage({ type: 'err', text: res.error || 'Could not enable Web Push.' });
    }
  };

  const handleTestPush = async () => {
    try {
      const res = await apiTestWebPush();
      setStatusMessage({
        type: 'ok',
        text: `Web Push dispatched (sent: ${res.sent || 0}, failed: ${res.failed || 0}).`,
      });
    } catch (err: any) {
      setStatusMessage({ type: 'err', text: err?.message || 'Push test failed' });
    }
  };

  const handleTestThisDeviceCamera = async () => {
    const existing = cameras.find((c) => c.id.startsWith('cam-device-'));
    if (existing) {
      setSelectedCameraId(existing.id);
      onTabChange('overview');
      return;
    }

    const deviceCam: Camera = {
      id: `cam-device-${Date.now()}`,
      name: language === 'hi' ? 'डिवाइस लाइव कैमरा' : 'Device Webcam',
      brand: 'other',
      ipAddress: 'local-device',
      port: 0,
      channel: cameras.length + 1,
      streamType: 'main',
      rtspUrl: '',
      location: 'Primary Terminal',
      status: 'online',
      resolution: '1280x720',
      fps: 30,
      lastHeartbeat: 'Live Now',
      siteId: sites[0]?.id || '',
      zonePoints: [
        { x: 10, y: 15 },
        { x: 90, y: 15 },
        { x: 90, y: 90 },
        { x: 10, y: 90 },
      ],
    };

    try {
      const saved = await apiCreateCamera(deviceCam);
      await onAddCamera(saved);
      setSelectedCameraId(saved.id);
    } catch (err: any) {
      setStatusMessage({ type: 'err', text: err?.message || 'Could not register device webcam.' });
    }
  };

  const handleSaveZone = async (
    cameraId: string,
    points: Array<{ x: number; y: number }>,
    zoneName: string
  ) => {
    const res = await apiSaveCameraZone(cameraId, points);
    if (res?.camera && onUpdateCameraLocal) {
      onUpdateCameraLocal(res.camera);
    }
    setStatusMessage({ type: 'ok', text: `Saved restricted zone "${zoneName}".` });
  };

  const handleDeleteCamera = async (camId: string) => {
    const ok = await apiDeleteCamera(camId);
    if (ok && onDeleteCameraLocal) {
      onDeleteCameraLocal(camId);
      setStatusMessage({ type: 'ok', text: 'Camera removed.' });
    }
  };

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newContactName.trim() || !newContactPhone.trim()) return;
    const next: EmergencyContact[] = [
      ...contacts,
      {
        id: `ec-${Date.now()}`,
        name: newContactName.trim(),
        role: newContactRole,
        phone: newContactPhone.trim(),
      },
    ];
    await onUpdateNotifications({ emergencyContacts: next });
    setNewContactName('');
    setNewContactPhone('');
    setStatusMessage({ type: 'ok', text: 'Emergency contact saved.' });
  };

  const handleRemoveContact = async (id: string) => {
    const next = contacts.filter((c) => c.id !== id);
    await onUpdateNotifications({ emergencyContacts: next });
  };

  const orderedCameras = selectedCameraId
    ? [...cameras.filter((c) => c.id === selectedCameraId), ...cameras.filter((c) => c.id !== selectedCameraId)]
    : cameras;

  return (
    <div className="space-y-5">
      {statusMessage && (
        <div
          role="status"
          className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            statusMessage.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          <span>{statusMessage.text}</span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            aria-label="Dismiss status message"
            className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* TAB 1: LIVE MONITOR */}
      {(activeTab === 'overview' || activeTab === 'matrix') && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-[#111827] p-4 rounded-xl border border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <div
                className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                  unreviewedCount > 0
                    ? 'bg-rose-600/15 text-rose-600 dark:text-rose-400'
                    : 'bg-emerald-600/15 text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {unreviewedCount > 0 ? <AlertTriangle className="w-5 h-5" /> : <ShieldCheck className="w-5 h-5" />}
              </div>
              <div>
                <h1 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                  {unreviewedCount > 0 ? t.dangerAlert : t.allSafe}
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {onlineCameras} of {cameras.length} {t.activeCameras.toLowerCase()} · {unreviewedCount}{' '}
                  {t.todayIncidents.toLowerCase()}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center bg-slate-100 dark:bg-[#090d16] p-1 rounded-lg border border-slate-200 dark:border-slate-800 text-xs">
                <button
                  type="button"
                  onClick={() => onTabChange('overview')}
                  className={`px-3 py-1.5 rounded-md font-semibold flex items-center gap-1.5 ${
                    activeTab === 'overview'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Single View</span>
                </button>
                <button
                  type="button"
                  onClick={() => onTabChange('matrix')}
                  className={`px-3 py-1.5 rounded-md font-semibold flex items-center gap-1.5 ${
                    activeTab === 'matrix'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <Grid className="w-3.5 h-3.5" />
                  <span>Multi-Grid</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setIsConnectorOpen(true)}
                className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>{t.addCamera}</span>
              </button>
            </div>
          </div>

          {activeTab === 'overview' && cameras.length === 0 && (
            <div className="bg-white dark:bg-[#111827] border border-blue-200 dark:border-blue-900/60 rounded-xl p-4 sm:p-5 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    {language === 'hi' ? 'सेटअप गाइड (3 आसान कदम)' : 'Facility Setup Guide (0 Cameras Paired Yet)'}
                  </h2>
                  <p className="text-slate-500 dark:text-slate-400">
                    Connect a real CCTV camera or test instantly using your device webcam or uploaded surveillance video below.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsConnectorOpen(true)}
                  className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold"
                >
                  Start NVR Onboarding →
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsConnectorOpen(true)}
                  className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090d16] text-left hover:border-blue-500 transition-colors"
                >
                  <div className="font-bold text-slate-900 dark:text-white">1. Pair NVR or Webcam</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">Auto-discover LAN Hikvision/CP Plus channels or use webcam.</div>
                </button>
                <button
                  type="button"
                  onClick={() => onTabChange('rules')}
                  className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090d16] text-left hover:border-blue-500 transition-colors"
                >
                  <div className="font-bold text-slate-900 dark:text-white">2. Set Curfew & Polygon Zone</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">Draw cash-counter / entry boundaries and rules.</div>
                </button>
                <button
                  type="button"
                  onClick={() => setIsTelegramModalOpen(true)}
                  className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090d16] text-left hover:border-blue-500 transition-colors"
                >
                  <div className="font-bold text-slate-900 dark:text-white">3. Enable Telegram + Push</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">Get free instant JPEG photo alerts when threats trigger.</div>
                </button>
              </div>
            </div>
          )}

          {/* Measured AI Reliability & Telemetry Strip */}
          {accuracyMetrics && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="p-3 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl">
                <div className="text-[11px] text-slate-500">Verified AI Precision</div>
                <div className="text-base font-bold font-mono text-slate-900 dark:text-white mt-0.5">
                  {accuracyMetrics.precisionPct !== null ? `${accuracyMetrics.precisionPct}%` : 'Awaiting triage'}
                </div>
                <div className="text-[10px] text-slate-500">
                  {accuracyMetrics.realCount} real / {accuracyMetrics.triagedTotal} verified
                </div>
              </div>
              <div className="p-3 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl">
                <div className="text-[11px] text-slate-500">False Alarm Rate</div>
                <div className="text-base font-bold font-mono text-slate-900 dark:text-white mt-0.5">
                  {accuracyMetrics.falseAlarmRatePct !== null ? `${accuracyMetrics.falseAlarmRatePct}%` : '0.0%'}
                </div>
                <div className="text-[10px] text-slate-500">Auto-tunes sensitivity on feedback</div>
              </div>
              <div className="p-3 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl">
                <div className="text-[11px] text-slate-500">Avg Inference Latency</div>
                <div className="text-base font-bold font-mono text-slate-900 dark:text-white mt-0.5">
                  {accuracyMetrics.engine?.avgInferenceLatencyMs ? `${accuracyMetrics.engine.avgInferenceLatencyMs} ms` : 'Ready'}
                </div>
                <div className="text-[10px] text-slate-500 truncate">
                  {accuracyMetrics.engine?.lastModelUsed || 'gemini-3.5-flash-lite'}
                </div>
              </div>
              <div className="p-3 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl">
                <div className="text-[11px] text-slate-500">Edge Agent Status</div>
                <div className="text-base font-bold text-slate-900 dark:text-white mt-0.5 truncate">
                  {sites[0]?.lastAgentHeartbeat || 'Standby'}
                </div>
                <div className="text-[10px] text-slate-500 font-mono truncate">
                  {sites[0]?.id || 'Isolated Tenant'}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'overview' && cameras.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
              {cameras.map((cam) => {
                const isSelected = (selectedCameraId || cameras[0]?.id) === cam.id;
                return (
                  <button
                    key={cam.id}
                    type="button"
                    onClick={() => setSelectedCameraId(cam.id)}
                    className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-semibold whitespace-nowrap transition-colors ${
                      isSelected
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-slate-400'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        cam.status === 'online' ? 'bg-emerald-400' : 'bg-rose-400'
                      }`}
                    />
                    <span>{cam.name}</span>
                  </button>
                );
              })}
            </div>
          )}

          {activeTab === 'matrix' ? (
            <Suspense fallback={<div className="p-8 text-center text-xs text-slate-500">Loading grid...</div>}>
              <CameraMatrixWall
                cameras={cameras}
                onAlertTriggered={onAlertTriggered}
                onSelectCamera={(camId) => {
                  setSelectedCameraId(camId);
                  onTabChange('overview');
                }}
                onOpenAddCamera={() => setIsConnectorOpen(true)}
              />
            </Suspense>
          ) : (
            <LiveCameraPlayer
              cameras={orderedCameras}
              selectedCameraId={selectedCameraId || cameras[0]?.id}
              onAlertTriggered={onAlertTriggered}
            />
          )}

          {/* Recent Snapshots Strip */}
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Clock className="w-4 h-4 text-blue-500" />
                <span>{language === 'hi' ? 'हाल के अलर्ट' : 'Recent Incidents'}</span>
              </h2>
              <button
                type="button"
                onClick={() => onTabChange('alerts')}
                className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
              >
                {language === 'hi' ? 'सभी देखें' : 'View All'} ({alerts.length})
              </button>
            </div>

            {alerts.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                {language === 'hi'
                  ? 'अभी तक कोई घटना दर्ज नहीं हुई है। कैमरा फ्रेम स्कैन करने पर अलर्ट यहाँ दिखेंगे।'
                  : 'No incidents recorded yet. Detected anomalies from live cameras or uploaded videos appear here.'}
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {alerts.slice(0, 4).map((alert) => (
                  <button
                    key={alert.id}
                    type="button"
                    onClick={() => setSelectedAlertForModal(alert)}
                    className="text-left rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090d16] hover:border-blue-500 transition-colors flex flex-col"
                  >
                    <div className="relative aspect-video bg-black w-full">
                      {alert.snapshotUrl ? (
                        <img src={apiUrl(alert.snapshotUrl, true)} alt={alert.incidentType} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[11px] text-slate-500">
                          No Snapshot
                        </div>
                      )}
                      <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-mono text-white">
                        {alert.timestamp}
                      </span>
                    </div>
                    <div className="p-2 text-xs">
                      <div className="font-semibold text-slate-900 dark:text-slate-100 line-clamp-1">{alert.summary}</div>
                      <div className="text-[11px] text-slate-500 truncate">{alert.cameraName}</div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: INCIDENTS FEED */}
      {activeTab === 'alerts' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-[#111827] p-4 rounded-xl border border-slate-200 dark:border-slate-800">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">{t.navAlerts}</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Verify real threats, mark false alarms to tune sensitivity, or print SHA-256 evidence dockets.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Filter className="w-3.5 h-3.5 text-slate-400 hidden sm:block" />
              <select
                aria-label="Filter incident type"
                value={incidentFilter}
                onChange={(e) => setIncidentFilter(e.target.value)}
                className="bg-slate-50 dark:bg-[#090d16] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100"
              >
                <option value="all">All Types</option>
                <option value="stealing">Theft / Stealing</option>
                <option value="fighting">Fighting</option>
                <option value="weapon">Weapon</option>
                <option value="accident">Fall / Accident</option>
                <option value="late_night_arrival">Late Night Entry</option>
                <option value="camera_tamper">Camera Offline / Tamper</option>
              </select>
              <select
                aria-label="Filter status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="bg-slate-50 dark:bg-[#090d16] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100"
              >
                <option value="all">All Statuses</option>
                <option value="new">New</option>
                <option value="real">Verified Threat</option>
                <option value="false_alarm">False Alarm</option>
                <option value="resolved">Resolved</option>
              </select>
            </div>
          </div>

          {filteredAlerts.length === 0 ? (
            <div className="p-10 text-center bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-500">
              No incidents match the current filters.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredAlerts.map((alert) => (
                <div
                  key={alert.id}
                  className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 text-xs"
                >
                  <div className="flex flex-col sm:flex-row gap-3">
                    <button
                      type="button"
                      onClick={() => setSelectedAlertForModal(alert)}
                      className="w-full sm:w-40 aspect-video rounded-lg overflow-hidden bg-black shrink-0 border border-slate-200 dark:border-slate-800"
                    >
                      {alert.snapshotUrl ? (
                        <img src={apiUrl(alert.snapshotUrl, true)} alt={alert.incidentType} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-slate-500">No Image</div>
                      )}
                    </button>

                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        {getIncidentIcon(alert.incidentType)}
                        <span className="font-bold text-slate-900 dark:text-white capitalize">
                          {alert.incidentType.replace(/_/g, ' ')}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${
                            alert.severity === 'critical'
                              ? 'bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300'
                              : 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {alert.severity}
                        </span>
                        <span className="text-slate-500 font-mono">
                          {alert.cameraName} · {alert.timestamp}
                        </span>
                      </div>
                      <p className="font-semibold text-slate-800 dark:text-slate-200">{alert.summary}</p>
                      <p className="text-slate-500 dark:text-slate-400">{alert.details}</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => onUpdateAlertStatus(alert.id, 'real')}
                        className={`px-3 py-1.5 rounded-lg font-semibold border ${
                          alert.status === 'real'
                            ? 'bg-rose-600 text-white border-rose-600'
                            : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-rose-50 dark:hover:bg-rose-950/40'
                        }`}
                      >
                        {t.confirmThreat}
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateAlertStatus(alert.id, 'false_alarm')}
                        className={`px-3 py-1.5 rounded-lg font-semibold border ${
                          alert.status === 'false_alarm'
                            ? 'bg-amber-600 text-white border-amber-600'
                            : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                        }`}
                      >
                        {t.falseAlarm}
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateAlertStatus(alert.id, 'resolved')}
                        className={`px-3 py-1.5 rounded-lg font-semibold border flex items-center gap-1 ${
                          alert.status === 'resolved'
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{t.markResolved}</span>
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          speakNotification(`${alert.incidentType.replace(/_/g, ' ')} at ${alert.cameraName}. ${alert.summary}`, language)
                        }
                        className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 flex items-center gap-1"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>{t.speakAlert}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTelegramTargetAlert(alert);
                          setIsTelegramModalOpen(true);
                        }}
                        className="px-3 py-1.5 rounded-lg border border-sky-300 dark:border-sky-800 text-sky-700 dark:text-sky-300 flex items-center gap-1"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{t.telegramAlert}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEvidenceAlert(alert)}
                        className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-800 text-white font-semibold"
                      >
                        {t.policeEvidence}
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: ZONES & RULES */}
      {activeTab === 'rules' && (
        <div className="space-y-4">
          <div className="flex items-center gap-2 bg-white dark:bg-[#111827] p-2 rounded-xl border border-slate-200 dark:border-slate-800 w-fit text-xs">
            <button
              type="button"
              onClick={() => setActiveRuleSubTab('zones')}
              className={`px-3.5 py-2 rounded-lg font-semibold ${
                activeRuleSubTab === 'zones'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Polygon Zone Editor
            </button>
            <button
              type="button"
              onClick={() => setActiveRuleSubTab('rules')}
              className={`px-3.5 py-2 rounded-lg font-semibold ${
                activeRuleSubTab === 'rules'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Detection Sensitivity & Rules ({rules.length})
            </button>
          </div>

          {activeRuleSubTab === 'zones' ? (
            <Suspense fallback={<div className="p-8 text-center text-xs text-slate-500">Loading zone editor...</div>}>
              <RestrictedZoneEditor cameras={cameras} onSaveZone={handleSaveZone} />
            </Suspense>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              {rules.map((rule) => (
                <div
                  key={rule.id}
                  className="p-4 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-bold text-slate-900 dark:text-white text-sm">{rule.name}</h3>
                      <p className="text-[11px] text-slate-500 font-mono">
                        {rule.activeHours.allDay ? '24/7 Active' : `${rule.activeHours.start} – ${rule.activeHours.end}`} · Cooldown {rule.cooldownSeconds}s
                      </p>
                    </div>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        aria-label={`Enable ${rule.name}`}
                        checked={rule.enabled}
                        onChange={(e) => onUpdateRule(rule.id, { enabled: e.target.checked })}
                        className="rounded text-blue-600"
                      />
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        {rule.enabled ? 'Active' : 'Paused'}
                      </span>
                    </label>
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="text-slate-500">Detection Sensitivity</span>
                      <span className="font-mono font-bold text-blue-600 dark:text-blue-400">{rule.sensitivity}%</span>
                    </div>
                    <input
                      type="range"
                      aria-label={`${rule.name} sensitivity`}
                      min={10}
                      max={100}
                      value={rule.sensitivity}
                      onChange={(e) => onUpdateRule(rule.id, { sensitivity: Number(e.target.value) })}
                      className="w-full accent-blue-600"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: WATCHLIST, PLATES & SEARCH */}
      {activeTab === 'tools' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2 bg-white dark:bg-[#111827] p-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs">
            <button
              type="button"
              onClick={() => setActiveTool('watchlist')}
              className={`px-3.5 py-2 rounded-lg font-semibold flex items-center gap-1.5 ${
                activeTool === 'watchlist'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <UserX className="w-4 h-4" />
              <span>Suspect Watchlist</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTool('anpr')}
              className={`px-3.5 py-2 rounded-lg font-semibold flex items-center gap-1.5 ${
                activeTool === 'anpr'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Car className="w-4 h-4" />
              <span>Vehicle Plates</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTool('search')}
              className={`px-3.5 py-2 rounded-lg font-semibold flex items-center gap-1.5 ${
                activeTool === 'search'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Search className="w-4 h-4" />
              <span>Search Incidents</span>
            </button>
          </div>

          <Suspense fallback={<div className="p-8 text-center text-xs text-slate-500">Loading module...</div>}>
            {activeTool === 'watchlist' && <RepeatOffenderWatchlist language={language} />}
            {activeTool === 'anpr' && <VehicleAnprPlateLog language={language} />}
            {activeTool === 'search' && (
              <AiForensicSearch
                alerts={alerts}
                cameras={cameras}
                onSelectAlert={(a) => setSelectedAlertForModal(a)}
                onGenerateReport={(a) => setEvidenceAlert(a)}
              />
            )}
          </Suspense>
        </div>
      )}

      {/* TAB 5: CAMERAS, EDGE AGENT & ALERT CHANNELS */}
      {activeTab === 'settings' && (
        <div className="space-y-5 text-xs">
          {/* Camera Management */}
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">Connected Cameras ({cameras.length})</h2>
                <p className="text-slate-500 dark:text-slate-400">
                  Add RTSP cameras via NVR Connector, Public IP/DDNS, or test instantly with your device webcam.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setIsConnectorOpen(true)}
                  className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>NVR Connector</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsCloudDirectOpen(true)}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold flex items-center gap-1.5"
                >
                  <Globe className="w-4 h-4 text-blue-500" />
                  <span>Public IP / DDNS</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsAddCamOpen(true)}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold"
                >
                  Manual RTSP
                </button>
                <button
                  type="button"
                  onClick={handleTestThisDeviceCamera}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold flex items-center gap-1.5"
                >
                  <Laptop className="w-4 h-4" />
                  <span>Add Webcam</span>
                </button>
              </div>
            </div>

            {cameras.length === 0 ? (
              <div className="p-6 text-center rounded-lg bg-slate-50 dark:bg-[#090d16] border border-slate-200 dark:border-slate-800 text-slate-500">
                No cameras configured yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                {cameras.map((cam) => (
                  <div key={cam.id} className="p-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white">{cam.name}</div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {cam.brand.toUpperCase()} · CH {cam.channel} · {cam.ipAddress}:{cam.port} · {cam.status}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteCamera(cam.id)}
                      aria-label={`Remove ${cam.name}`}
                      className="px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Alerts: Telegram, Web Push & Siren */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Bell className="w-4 h-4 text-blue-500" />
                <span>Instant Free Alert Channels</span>
              </h3>
              <p className="text-slate-500 dark:text-slate-400">
                Receive instant alerts with JPEG snapshots via Telegram Bot and browser Web Push at zero cost.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsTelegramModalOpen(true)}
                  className="px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-semibold flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Configure Telegram Alerts</span>
                </button>
                <button
                  type="button"
                  onClick={handleEnablePush}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-semibold"
                >
                  Enable Browser Push
                </button>
                <button
                  type="button"
                  onClick={handleTestPush}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-semibold"
                >
                  Test Push
                </button>
                {onOpenRingtoneModal && (
                  <button
                    type="button"
                    onClick={onOpenRingtoneModal}
                    className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-semibold flex items-center gap-1.5"
                  >
                    <Sliders className="w-3.5 h-3.5" />
                    <span>Siren Settings</span>
                  </button>
                )}
              </div>
            </div>

            {/* On-Site Python Edge Agent & API Keys */}
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Download className="w-4 h-4 text-emerald-500" />
                  <span>On-Site Edge Agent & API Keys</span>
                </h3>
                <button
                  type="button"
                  onClick={handleGenerateAgentKey}
                  disabled={isGeneratingKey}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-800 hover:bg-slate-700 text-white font-semibold inline-flex items-center gap-1.5 text-[11px]"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>{isGeneratingKey ? 'Issuing...' : 'Issue Agent Key'}</span>
                </button>
              </div>
              <p className="text-slate-500 dark:text-slate-400">
                For private shop DVRs (<code className="font-mono">192.168.x.x</code>), issue a scoped <code className="font-mono">X-Agent-Key</code> and run our Edge Agent to relay live streams & verified alerts outbound.
              </p>

              {newlyIssuedAgentKey && (
                <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 space-y-1.5">
                  <div className="font-bold text-amber-900 dark:text-amber-200 text-[11px]">
                    New Agent Key (shown once — stored SHA-256 hashed on server):
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <code className="font-mono text-[11px] break-all text-slate-900 dark:text-slate-100">
                      {newlyIssuedAgentKey}
                    </code>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(newlyIssuedAgentKey);
                        setStatusMessage({ type: 'ok', text: 'Copied Edge Agent key.' });
                      }}
                      className="px-2.5 py-1 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-semibold text-[11px] flex items-center gap-1 shrink-0"
                    >
                      <Copy className="w-3 h-3" />
                      <span>Copy</span>
                    </button>
                  </div>
                </div>
              )}

              {agentKeys.length > 0 && (
                <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                  {agentKeys.map((k) => (
                    <div key={k.id} className="px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
                      <div className="font-mono truncate">
                        <span className="font-bold text-slate-900 dark:text-white">{k.id}</span> ·{' '}
                        <span className={k.isActive ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}>
                          {k.isActive ? 'Active' : 'Revoked'}
                        </span>
                      </div>
                      {k.isActive && (
                        <button
                          type="button"
                          onClick={() => handleRevokeAgentKey(k.id)}
                          className="text-rose-600 dark:text-rose-400 hover:underline font-semibold"
                        >
                          Revoke
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={() =>
                  void downloadPhase1Zip({
                    siteId: sites[0]?.id,
                    activationCode: sites[0]?.activationCode,
                    agentApiKey: newlyIssuedAgentKey || undefined,
                    cameras: cameras.map((c) => ({ id: c.id, name: c.name })),
                  })
                }
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold inline-flex items-center gap-1.5"
              >
                <Download className="w-4 h-4" />
                <span>Download Pre-Configured Edge Agent (.zip)</span>
              </button>
            </div>
          </div>

          {/* Editable Emergency Contacts */}
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-blue-500" />
                <span>Facility Emergency Contacts</span>
              </h3>
              <p className="text-slate-500 dark:text-slate-400">
                Saved per site in your database for quick operator escalation.
              </p>
            </div>

            <form onSubmit={handleAddContact} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <input
                type="text"
                required
                value={newContactName}
                onChange={(e) => setNewContactName(e.target.value)}
                placeholder="Contact Name"
                className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#090d16] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              />
              <input
                type="text"
                value={newContactRole}
                onChange={(e) => setNewContactRole(e.target.value)}
                placeholder="Role (e.g. Guard)"
                className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#090d16] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              />
              <input
                type="tel"
                required
                value={newContactPhone}
                onChange={(e) => setNewContactPhone(e.target.value)}
                placeholder="+91 98..."
                className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#090d16] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-mono"
              />
              <button type="submit" className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold">
                Add Contact
              </button>
            </form>

            {contacts.length > 0 && (
              <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                {contacts.map((c) => (
                  <div key={c.id} className="p-3 flex items-center justify-between gap-2">
                    <div>
                      <span className="font-semibold text-slate-900 dark:text-white">{c.name}</span>{' '}
                      <span className="text-slate-500">({c.role})</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <a href={`tel:${c.phone}`} className="font-mono text-blue-600 dark:text-blue-400 hover:underline">
                        {c.phone}
                      </a>
                      <button
                        type="button"
                        onClick={() => handleRemoveContact(c.id)}
                        aria-label={`Remove ${c.name}`}
                        className="text-slate-400 hover:text-rose-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Quick Snapshot Modal */}
      {selectedAlertForModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4"
        >
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl max-w-2xl w-full overflow-hidden shadow-2xl p-4 sm:p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <div className="font-bold text-sm text-slate-900 dark:text-white capitalize">
                {selectedAlertForModal.incidentType.replace(/_/g, ' ')} · {selectedAlertForModal.cameraName}
              </div>
              <button
                type="button"
                onClick={() => setSelectedAlertForModal(null)}
                aria-label="Close incident modal"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="aspect-video bg-black rounded-lg overflow-hidden">
              {selectedAlertForModal.snapshotUrl && (
                <img
                  src={apiUrl(selectedAlertForModal.snapshotUrl, true)}
                  alt={selectedAlertForModal.summary}
                  className="w-full h-full object-contain"
                />
              )}
            </div>
            <p className="text-slate-800 dark:text-slate-200 font-medium">{selectedAlertForModal.summary}</p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setEvidenceAlert(selectedAlertForModal);
                  setSelectedAlertForModal(null);
                }}
                className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold"
              >
                {t.policeEvidence}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lazy Modals */}
      <Suspense fallback={null}>
        {isAddCamOpen && (
          <AddCameraModal
            isOpen={isAddCamOpen}
            onClose={() => setIsAddCamOpen(false)}
            onAddCamera={(cam) => onAddCamera(cam)}
            onSwitchToConnector={() => {
              setIsAddCamOpen(false);
              setIsConnectorOpen(true);
            }}
          />
        )}
        {isCloudDirectOpen && (
          <CloudDirectSetupModal
            isOpen={isCloudDirectOpen}
            onClose={() => setIsCloudDirectOpen(false)}
            onCameraAdded={(cam) => onAddCamera(cam)}
            onSwitchToConnector={() => {
              setIsCloudDirectOpen(false);
              setIsConnectorOpen(true);
            }}
          />
        )}
        {isConnectorOpen && (
          <AcuVisionConnectorModal
            isOpen={isConnectorOpen}
            onClose={() => setIsConnectorOpen(false)}
            onCamerasAdded={(cams) => cams.forEach((c) => onAddCamera(c))}
            siteId={sites[0]?.id}
            language={language}
          />
        )}
        {evidenceAlert && (
          <IncidentEvidenceModal alert={evidenceAlert} onClose={() => setEvidenceAlert(null)} />
        )}
        {isTelegramModalOpen && (
          <TelegramDispatchModal
            isOpen={isTelegramModalOpen}
            onClose={() => {
              setIsTelegramModalOpen(false);
              setTelegramTargetAlert(null);
            }}
            sampleAlert={telegramTargetAlert}
          />
        )}
      </Suspense>
    </div>
  );
};
