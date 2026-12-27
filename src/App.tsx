import React, { Suspense, lazy, useState, useEffect, useCallback } from 'react';
import {
  INITIAL_CAMERAS,
  INITIAL_ALERTS,
  INITIAL_RULES,
  INITIAL_SITES,
  INITIAL_LEADS,
  INITIAL_CODES,
  INITIAL_AUDIT_LOGS,
  INITIAL_NOTIFICATIONS,
} from './data/initialData.ts';
import {
  UserRole,
  Camera,
  Alert,
  SecurityRule,
  CustomerSite,
  InstallerLead,
  ActivationCode,
  AuditLog,
  NotificationSetting,
} from './types/index.ts';
import { Navbar } from './components/Navbar.tsx';
import { MobileBottomNav } from './components/MobileBottomNav.tsx';
import { AuthLoginModal } from './components/AuthLoginModal.tsx';
import {
  getAuthToken,
  getMe,
  apiFetchAlerts,
  apiCreateAlert,
  apiTriageAlert,
  apiFetchCameras,
  apiCreateCamera,
  apiFetchRules,
  apiUpdateRule,
  apiFetchSites,
  apiUpdateSite,
  apiFetchLeads,
  apiCreateLead,
  apiUpdateLead,
  apiFetchActivationCodes,
  apiCreateActivationCode,
  apiRevokeActivationCode,
  apiFetchAuditLogs,
  apiFetchNotifications,
  apiUpdateNotifications,
} from './utils/api.ts';
import {
  playSecurityTone,
  stopAllAlertSounds,
  subscribeAlarmState,
  toggleAlarmMuted,
} from './utils/audioAlert.ts';
import { AppLanguage } from './utils/language.ts';
import { ShieldAlert, VolumeX, Volume2, X, RefreshCw } from 'lucide-react';

const CustomerDashboard = lazy(() =>
  import('./components/CustomerDashboard.tsx').then((m) => ({ default: m.CustomerDashboard }))
);
const InstallerDashboard = lazy(() =>
  import('./components/InstallerDashboard.tsx').then((m) => ({ default: m.InstallerDashboard }))
);
const SuperAdminDashboard = lazy(() =>
  import('./components/SuperAdminDashboard.tsx').then((m) => ({ default: m.SuperAdminDashboard }))
);
const ViewerDashboard = lazy(() =>
  import('./components/ViewerDashboard.tsx').then((m) => ({ default: m.ViewerDashboard }))
);
const EmergencySosDispatchModal = lazy(() =>
  import('./components/EmergencySosDispatchModal.tsx').then((m) => ({ default: m.EmergencySosDispatchModal }))
);
const AlertRingtoneModal = lazy(() =>
  import('./components/AlertRingtoneModal.tsx').then((m) => ({ default: m.AlertRingtoneModal }))
);

interface SessionUser {
  id: string;
  name: string;
  role: UserRole;
  email: string;
  siteId?: string;
}

export default function App() {
  const [currentUser, setCurrentUser] = useState<SessionUser | null>(null);
  const [isCheckingAuth, setIsCheckingAuth] = useState<boolean>(true);
  const [isLoadingData, setIsLoadingData] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [language, setLanguage] = useState<AppLanguage>('en');
  const [mobileTab, setMobileTab] = useState<string>('overview');
  const [isSosModalOpen, setIsSosModalOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isRingtoneModalOpen, setIsRingtoneModalOpen] = useState(false);

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('acuvision_theme');
    return saved === 'light' || saved === 'dark' ? saved : 'dark';
  });

  useEffect(() => {
    localStorage.setItem('acuvision_theme', theme);
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  const [cameras, setCameras] = useState<Camera[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [rules, setRules] = useState<SecurityRule[]>([]);
  const [sites, setSites] = useState<CustomerSite[]>([]);
  const [leads, setLeads] = useState<InstallerLead[]>([]);
  const [activationCodes, setActivationCodes] = useState<ActivationCode[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [notifications, setNotifications] = useState<NotificationSetting>(INITIAL_NOTIFICATIONS);
  const [activeToastAlert, setActiveToastAlert] = useState<Alert | null>(null);
  const [alarmState, setAlarmState] = useState<{ isPlaying: boolean; isMuted: boolean }>({
    isPlaying: false,
    isMuted: false,
  });

  useEffect(() => subscribeAlarmState(setAlarmState), []);

  const loadWorkspaceData = useCallback(async (user: SessionUser) => {
    setIsLoadingData(true);
    setLoadError(null);
    try {
      const [alertsData, camerasData, rulesData, sitesData, notifData] = await Promise.all([
        apiFetchAlerts(),
        apiFetchCameras(),
        apiFetchRules(),
        apiFetchSites(),
        apiFetchNotifications().catch(() => INITIAL_NOTIFICATIONS),
      ]);
      setAlerts(alertsData);
      setCameras(camerasData);
      if (rulesData.length) setRules(rulesData);
      if (sitesData.length) setSites(sitesData);
      setNotifications(notifData);

      if (user.role === 'super_admin' || user.role === 'installer') {
        const leadsData = await apiFetchLeads().catch(() => []);
        setLeads(leadsData);
      }
      if (user.role === 'super_admin') {
        const [codesData, logsData] = await Promise.all([
          apiFetchActivationCodes().catch(() => []),
          apiFetchAuditLogs().catch(() => []),
        ]);
        setActivationCodes(codesData);
        setAuditLogs(logsData);
      }
    } catch (err: any) {
      setLoadError(err?.message || 'Could not sync data from backend server.');
    } finally {
      setIsLoadingData(false);
    }
  }, []);

  useEffect(() => {
    const token = getAuthToken();
    if (!token) {
      setIsCheckingAuth(false);
      return;
    }
    getMe(token)
      .then((res) => {
        if (res?.user) {
          setCurrentUser(res.user);
          localStorage.setItem('acuvision_user', JSON.stringify(res.user));
          return loadWorkspaceData(res.user);
        }
      })
      .catch(() => {
        localStorage.removeItem('acuvision_token');
        localStorage.removeItem('acuvision_user');
        setCurrentUser(null);
      })
      .finally(() => setIsCheckingAuth(false));
  }, [loadWorkspaceData]);

  const handleLogout = () => {
    stopAllAlertSounds();
    localStorage.removeItem('acuvision_token');
    localStorage.removeItem('acuvision_user');
    setCurrentUser(null);
    setAlerts([]);
    setCameras([]);
    setRules([]);
    setSites([]);
    setLeads([]);
    setActivationCodes([]);
    setAuditLogs([]);
  };

  const handleAddCamera = async (newCam: Camera) => {
    const exists = cameras.some((c) => c.id === newCam.id);
    if (exists) {
      setCameras((prev) => prev.map((c) => (c.id === newCam.id ? newCam : c)));
      return;
    }
    const saved = await apiCreateCamera(newCam);
    setCameras((prev) => [...prev, saved]);
  };

  const handleAlertTriggered = async (newAlert: Alert) => {
    try {
      const saved = await apiCreateAlert(newAlert);
      setAlerts((prev) => [saved, ...prev]);
      setActiveToastAlert(saved);
    } catch {
      setAlerts((prev) => [newAlert, ...prev]);
      setActiveToastAlert(newAlert);
    }
    const matchingRule = rules.find((r) => r.incidentType === newAlert.incidentType && r.enabled);
    const soundEnabledOnChannel = matchingRule ? matchingRule.alertChannels?.soundChime !== false : true;
    if (notifications.soundAlertsEnabled && soundEnabledOnChannel && !alarmState.isMuted) {
      playSecurityTone(notifications.chimeSound);
    }
  };

  const handleUpdateAlertStatus = async (alertId: string, status: Alert['status'], notes?: string) => {
    const res = await apiTriageAlert(alertId, status, notes, currentUser?.name);
    setAlerts((prev) => prev.map((a) => (a.id === alertId ? res.alert : a)));
    if (res.tunedRule) {
      setRules((prev) => prev.map((r) => (r.id === res.tunedRule?.id ? res.tunedRule! : r)));
    }
  };

  const handleUpdateRule = async (ruleId: string, updates: Partial<SecurityRule>) => {
    const updated = await apiUpdateRule(ruleId, updates);
    setRules((prev) => prev.map((r) => (r.id === ruleId ? updated : r)));
  };

  const handleUpdateNotifications = async (updates: Partial<NotificationSetting>) => {
    const updated = await apiUpdateNotifications(updates);
    setNotifications(updated);
  };

  const handleSubmitLead = async (leadData: Omit<InstallerLead, 'id' | 'createdAt' | 'status' | 'monthlyCommission'>) => {
    const created = await apiCreateLead(leadData);
    setLeads((prev) => [created, ...prev]);
  };

  const handleRunInstallWizard = (_siteId: string, activationCode: string) => {
    setActivationCodes((prev) =>
      prev.map((c) => (c.code === activationCode ? { ...c, status: 'activated' } : c))
    );
  };

  const handleGenerateCode = async (siteName: string) => {
    const site = sites.find((s) => s.name === siteName) || sites[0];
    const created = await apiCreateActivationCode(site.id, site.cameraCount || 4);
    setActivationCodes((prev) => [created, ...prev]);
  };

  const handleRevokeCode = async (codeId: string) => {
    const ok = await apiRevokeActivationCode(codeId);
    if (ok) {
      setActivationCodes((prev) => prev.map((c) => (c.id === codeId ? { ...c, status: 'revoked' } : c)));
    }
  };

  const handleApproveLead = async (leadId: string) => {
    const updated = await apiUpdateLead(leadId, { status: 'approved' });
    setLeads((prev) => prev.map((l) => (l.id === leadId ? updated : l)));
  };

  const handleToggleSiteStatus = async (siteId: string) => {
    const target = sites.find((s) => s.id === siteId);
    if (!target) return;
    const nextStatus = target.status === 'active' ? 'suspended' : 'active';
    const updated = await apiUpdateSite(siteId, { status: nextStatus });
    setSites((prev) => prev.map((s) => (s.id === siteId ? updated : s)));
  };

  if (isCheckingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100 dark:bg-[#090d16] text-xs text-slate-500">
        Verifying session...
      </div>
    );
  }

  if (!currentUser) {
    return (
      <AuthLoginModal
        isOpen
        isBlockingGate
        language={language}
        onClose={() => {}}
        onLoginSuccess={(user) => {
          setCurrentUser(user);
          setMobileTab('overview');
          void loadWorkspaceData(user);
        }}
      />
    );
  }

  const unreadAlertCount = alerts.filter((a) => a.status === 'new').length;
  const activeSite = sites.find((s) => s.id === currentUser.siteId) || sites[0];

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#f4f6f9] dark:bg-[#090d16] text-slate-900 dark:text-slate-100 flex flex-col font-sans">
      <Navbar
        currentRole={currentUser.role}
        currentUser={currentUser}
        siteName={activeSite?.name}
        onOpenSos={() => setIsSosModalOpen(true)}
        onOpenRingtoneSettings={() => setIsRingtoneModalOpen(true)}
        onOpenAuthModal={() => setIsAuthModalOpen(true)}
        onLogout={handleLogout}
        isAlarmPlaying={alarmState.isPlaying}
        isAlarmMuted={alarmState.isMuted}
        onSilenceAlarm={stopAllAlertSounds}
        onToggleMuteAlarm={() => {
          const nextMuted = toggleAlarmMuted();
          void handleUpdateNotifications({ soundAlertsEnabled: !nextMuted }).catch(() => {});
        }}
        unreadAlertCount={unreadAlertCount}
        language={language}
        onToggleLanguage={() => setLanguage((l) => (l === 'en' ? 'hi' : 'en'))}
        activeTab={mobileTab}
        onTabChange={setMobileTab}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-4 pb-24 lg:pb-8">
        {loadError && (
          <div
            role="alert"
            className="mb-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200 text-xs flex items-center justify-between gap-3"
          >
            <span>{loadError}</span>
            <button
              type="button"
              onClick={() => void loadWorkspaceData(currentUser)}
              className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-semibold flex items-center gap-1 shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          </div>
        )}

        {isLoadingData ? (
          <div className="p-12 text-center text-xs text-slate-500">Loading surveillance workspace...</div>
        ) : (
          <Suspense fallback={<div className="p-12 text-center text-xs text-slate-500">Loading module...</div>}>
            {currentUser.role === 'customer' && (
              <CustomerDashboard
                cameras={cameras}
                alerts={alerts}
                rules={rules}
                notifications={notifications}
                sites={sites}
                onAddCamera={handleAddCamera}
                onUpdateCameraLocal={(updated) =>
                  setCameras((prev) => prev.map((c) => (c.id === updated.id ? updated : c)))
                }
                onDeleteCameraLocal={(id) => setCameras((prev) => prev.filter((c) => c.id !== id))}
                onAlertTriggered={handleAlertTriggered}
                onUpdateAlertStatus={handleUpdateAlertStatus}
                onUpdateRule={handleUpdateRule}
                onUpdateNotifications={handleUpdateNotifications}
                onOpenRingtoneModal={() => setIsRingtoneModalOpen(true)}
                language={language}
                onToggleLanguage={() => setLanguage((l) => (l === 'en' ? 'hi' : 'en'))}
                activeTab={mobileTab}
                onTabChange={setMobileTab}
              />
            )}

            {currentUser.role === 'installer' && (
              <InstallerDashboard
                sites={sites}
                leads={leads}
                onSubmitLead={handleSubmitLead}
                onRunInstallWizard={handleRunInstallWizard}
              />
            )}

            {currentUser.role === 'super_admin' && (
              <SuperAdminDashboard
                sites={sites}
                leads={leads}
                activationCodes={activationCodes}
                auditLogs={auditLogs}
                alerts={alerts}
                onGenerateCode={(siteName) => void handleGenerateCode(siteName)}
                onRevokeCode={(id) => void handleRevokeCode(id)}
                onApproveLead={(id) => void handleApproveLead(id)}
                onToggleSiteStatus={(id) => void handleToggleSiteStatus(id)}
              />
            )}

            {currentUser.role === 'viewer' && <ViewerDashboard alerts={alerts} />}
          </Suspense>
        )}
      </main>

      {currentUser.role === 'customer' && (
        <MobileBottomNav
          activeTab={mobileTab}
          onTabChange={setMobileTab}
          unreadCount={unreadAlertCount}
          language={language}
        />
      )}

      {activeToastAlert && (
        <div
          role="alert"
          aria-live="assertive"
          className="fixed bottom-20 lg:bottom-6 inset-x-3 sm:inset-x-auto sm:right-4 z-50 sm:max-w-md sm:w-full"
        >
          <div className="bg-rose-950/95 border-2 border-rose-500 rounded-xl p-4 shadow-2xl flex flex-col gap-3 text-rose-100">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                <div className="space-y-1 text-xs">
                  <div className="font-bold uppercase">{activeToastAlert.incidentType.replace(/_/g, ' ')}</div>
                  <p className="text-slate-200">{activeToastAlert.summary}</p>
                  <div className="text-slate-400 text-[11px]">{activeToastAlert.cameraName}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  stopAllAlertSounds();
                  setActiveToastAlert(null);
                }}
                aria-label="Dismiss alert toast"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-300 hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex items-center gap-2 pt-1 border-t border-rose-900">
              <button
                type="button"
                onClick={() => stopAllAlertSounds()}
                className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-white text-rose-700 font-bold text-xs"
              >
                <VolumeX className="w-3.5 h-3.5" />
                <span>{alarmState.isPlaying ? 'Stop Alarm' : 'Silence'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const nextMuted = toggleAlarmMuted();
                  void handleUpdateNotifications({ soundAlertsEnabled: !nextMuted }).catch(() => {});
                }}
                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-rose-900 text-rose-100 font-semibold text-xs"
              >
                {alarmState.isMuted ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                <span>{alarmState.isMuted ? 'Unmute' : 'Mute All'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <AuthLoginModal
        isOpen={isAuthModalOpen}
        language={language}
        onClose={() => setIsAuthModalOpen(false)}
        onLoginSuccess={(user) => {
          setCurrentUser(user);
          setMobileTab('overview');
          void loadWorkspaceData(user);
        }}
      />

      <Suspense fallback={null}>
        {isSosModalOpen && (
          <EmergencySosDispatchModal
            isOpen={isSosModalOpen}
            onClose={() => setIsSosModalOpen(false)}
            siteId={activeSite?.id}
            onSosTriggered={(alert) => setAlerts((prev) => [alert, ...prev])}
            language={language}
          />
        )}
        {isRingtoneModalOpen && (
          <AlertRingtoneModal
            isOpen={isRingtoneModalOpen}
            onClose={() => setIsRingtoneModalOpen(false)}
            language={language}
            onRingtoneUpdated={(id) => void handleUpdateNotifications({ chimeSound: id }).catch(() => {})}
          />
        )}
      </Suspense>

      <footer className="border-t border-slate-200 dark:border-slate-800 py-4 pb-24 lg:pb-4 text-xs text-slate-500 bg-white dark:bg-[#0d1320]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>AcuVision AI · Smart CCTV Operations</span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setIsSosModalOpen(true)}
              className="text-rose-600 dark:text-rose-400 font-semibold hover:underline"
            >
              Emergency SOS
            </button>
            <span>·</span>
            <button
              type="button"
              onClick={() => setIsAuthModalOpen(true)}
              className="text-blue-600 dark:text-blue-400 font-semibold hover:underline"
            >
              Switch Account
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
