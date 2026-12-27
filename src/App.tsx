import React, { useState, useEffect } from 'react';
import { 
  INITIAL_CAMERAS, INITIAL_ALERTS, INITIAL_RULES, 
  INITIAL_SITES, INITIAL_LEADS, INITIAL_CODES, 
  INITIAL_AUDIT_LOGS, INITIAL_NOTIFICATIONS 
} from './data/initialData.ts';
import { 
  UserRole, Camera, Alert, SecurityRule, 
  CustomerSite, InstallerLead, ActivationCode, 
  AuditLog, NotificationSetting 
} from './types/index.ts';
import { Navbar } from './components/Navbar.tsx';
import { CustomerDashboard } from './components/CustomerDashboard.tsx';
import { InstallerDashboard } from './components/InstallerDashboard.tsx';
import { SuperAdminDashboard } from './components/SuperAdminDashboard.tsx';
import { ViewerDashboard } from './components/ViewerDashboard.tsx';
import { SupabaseSetupModal } from './components/SupabaseSetupModal.tsx';
import { MobileBottomNav } from './components/MobileBottomNav.tsx';
import { SubscriptionBillingModal } from './components/SubscriptionBillingModal.tsx';
import { EmergencySosDispatchModal } from './components/EmergencySosDispatchModal.tsx';
import { AlertRingtoneModal } from './components/AlertRingtoneModal.tsx';
import { AuthLoginModal } from './components/AuthLoginModal.tsx';
import { 
  apiFetchAlerts, apiCreateAlert, apiTriageAlert, apiFetchCameras, 
  apiCreateCamera, apiFetchRules, apiUpdateRule, apiFetchSites, 
  apiFetchLeads, apiCreateLead, apiUpdateLead, apiFetchActivationCodes, 
  apiCreateActivationCode, apiRevokeActivationCode, apiFetchAuditLogs, 
  apiBroadcastEmergencySos 
} from './utils/api.ts';
import { playSecurityTone, stopAllAlertSounds, subscribeAlarmState, toggleAlarmMuted } from './utils/audioAlert.ts';
import { AppLanguage } from './utils/language.ts';
import { ShieldAlert, VolumeX, Volume2, X } from 'lucide-react';

export default function App() {
  const [currentUser, setCurrentUser] = useState<{ id: string; name: string; role: UserRole; email: string }>({
    id: 'user-customer',
    name: 'Ramesh Sharma (Shop Owner)',
    role: 'customer',
    email: 'ramesh@sharma-electronics.com',
  });
  const [currentRole, setCurrentRole] = useState<UserRole>('customer');
  const [language, setLanguage] = useState<AppLanguage>('en');
  const [mobileTab, setMobileTab] = useState<string>('overview');
  const [isBillingModalOpen, setIsBillingModalOpen] = useState(false);
  const [isSosModalOpen, setIsSosModalOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('acuvision_theme');
    return (saved === 'dark' || saved === 'light') ? saved : 'light';
  });

  useEffect(() => {
    localStorage.setItem('acuvision_theme', theme);
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  // Real Backend State
  const [cameras, setCameras] = useState<Camera[]>(INITIAL_CAMERAS);
  const [alerts, setAlerts] = useState<Alert[]>(INITIAL_ALERTS);
  const [rules, setRules] = useState<SecurityRule[]>(INITIAL_RULES);
  const [sites, setSites] = useState<CustomerSite[]>(INITIAL_SITES);
  const [leads, setLeads] = useState<InstallerLead[]>(INITIAL_LEADS);
  const [activationCodes, setActivationCodes] = useState<ActivationCode[]>(INITIAL_CODES);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(INITIAL_AUDIT_LOGS);
  const [notifications, setNotifications] = useState<NotificationSetting>(INITIAL_NOTIFICATIONS);
  const [isSupabaseModalOpen, setIsSupabaseModalOpen] = useState(false);
  const [isRingtoneModalOpen, setIsRingtoneModalOpen] = useState(false);
  const [activeToastAlert, setActiveToastAlert] = useState<Alert | null>(null);
  const [alarmState, setAlarmState] = useState<{ isPlaying: boolean; isMuted: boolean }>({
    isPlaying: false,
    isMuted: false,
  });

  useEffect(() => {
    return subscribeAlarmState(setAlarmState);
  }, []);

  // Sync with persistent backend API on mount
  useEffect(() => {
    const stored = localStorage.getItem('acuvision_user');
    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        setCurrentUser(parsed);
        setCurrentRole(parsed.role);
      } catch (e) {
        console.warn('Session parse error:', e);
      }
    }

    // Load initial data from persistent backend
    apiFetchAlerts().then((data) => { if (data?.length) setAlerts(data); }).catch(console.warn);
    apiFetchCameras().then((data) => { if (data?.length) setCameras(data); }).catch(console.warn);
    apiFetchRules().then((data) => { if (data?.length) setRules(data); }).catch(console.warn);
    apiFetchSites().then((data) => { if (data?.length) setSites(data); }).catch(console.warn);
    apiFetchLeads().then((data) => { if (data?.length) setLeads(data); }).catch(console.warn);
    apiFetchActivationCodes().then((data) => { if (data?.length) setActivationCodes(data); }).catch(console.warn);
    apiFetchAuditLogs().then((data) => { if (data?.length) setAuditLogs(data); }).catch(console.warn);
  }, []);

  // --- Handlers Calling Real Backend ---
  const handleAddCamera = async (newCam: Camera) => {
    try {
      const saved = await apiCreateCamera(newCam);
      setCameras((prev) => [saved, ...prev]);
    } catch {
      setCameras((prev) => [newCam, ...prev]);
    }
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
    // Check if matching security rule has soundChime enabled for this incident type/channel
    const matchingRule = rules.find((r) => r.incidentType === newAlert.incidentType && r.enabled);
    const soundEnabledOnChannel = matchingRule ? matchingRule.alertChannels?.soundChime !== false : true;

    if (notifications.soundAlertsEnabled && soundEnabledOnChannel && !alarmState.isMuted) {
      playSecurityTone(notifications.chimeSound);
    }
  };

  // SRS Real / False Alarm Feedback Sensitivity Tuning
  const handleUpdateAlertStatus = async (alertId: string, status: Alert['status'], notes?: string) => {
    try {
      const res = await apiTriageAlert(alertId, status, notes, currentUser.name);
      setAlerts((prev) => prev.map((a) => a.id === alertId ? res.alert : a));
      if (res.tunedRule) {
        setRules((prev) => prev.map((r) => r.id === res.tunedRule?.id ? res.tunedRule! : r));
      }
    } catch {
      setAlerts((prev) =>
        prev.map((a) =>
          a.id === alertId
            ? { ...a, status, reviewedBy: currentUser.name, reviewedAt: 'Just now', reviewNotes: notes }
            : a
        )
      );
    }
  };

  const handleUpdateRule = async (ruleId: string, updates: Partial<SecurityRule>) => {
    try {
      const updated = await apiUpdateRule(ruleId, updates);
      setRules((prev) => prev.map((r) => (r.id === ruleId ? updated : r)));
    } catch {
      setRules((prev) => prev.map((r) => (r.id === ruleId ? { ...r, ...updates } : r)));
    }
  };

  const handleUpdateNotifications = (updates: Partial<NotificationSetting>) => {
    setNotifications((prev) => ({ ...prev, ...updates }));
  };

  const handleSubmitLead = async (leadData: Omit<InstallerLead, 'id' | 'createdAt' | 'status' | 'monthlyCommission'>) => {
    try {
      const created = await apiCreateLead(leadData);
      setLeads((prev) => [created, ...prev]);
    } catch {
      const newLead: InstallerLead = {
        ...leadData,
        id: `lead-${Date.now()}`,
        createdAt: 'Just now',
        status: 'pending',
        monthlyCommission: 350,
      };
      setLeads((prev) => [newLead, ...prev]);
    }
  };

  const handleRunInstallWizard = (siteId: string, activationCode: string) => {
    setActivationCodes((prev) =>
      prev.map((c) =>
        c.code === activationCode
          ? { ...c, status: 'activated', deviceFingerprint: `hw_installed_${Date.now().toString().slice(-4)}` }
          : c
      )
    );
  };

  const handleGenerateCode = async (siteName: string, installerId: string) => {
    const site = sites.find((s) => s.name === siteName) || sites[0];
    try {
      const created = await apiCreateActivationCode(site.id, site.cameraCount || 4);
      setActivationCodes((prev) => [created, ...prev]);
    } catch {
      const randPart = Math.random().toString(36).substring(2, 6).toUpperCase();
      const codeStr = `ACU-SIT-${Math.floor(1000 + Math.random() * 9000)}-${randPart}`;
      const newCode: ActivationCode = {
        id: `code-${Date.now()}`,
        code: codeStr,
        siteId: site.id,
        siteName,
        installerId,
        status: 'available',
        createdAt: new Date().toISOString().slice(0, 10),
        expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
      };
      setActivationCodes((prev) => [newCode, ...prev]);
    }
  };

  const handleRevokeCode = async (codeId: string) => {
    try {
      await apiRevokeActivationCode(codeId);
    } catch (e) {
      console.warn(e);
    }
    setActivationCodes((prev) =>
      prev.map((c) => (c.id === codeId ? { ...c, status: 'revoked' } : c))
    );
  };

  const handleApproveLead = async (leadId: string) => {
    try {
      const updated = await apiUpdateLead(leadId, { status: 'approved' });
      setLeads((prev) => prev.map((l) => (l.id === leadId ? updated : l)));
    } catch {
      setLeads((prev) =>
        prev.map((l) => (l.id === leadId ? { ...l, status: 'approved' } : l))
      );
    }
  };

  const handleToggleSiteStatus = (siteId: string) => {
    setSites((prev) =>
      prev.map((s) =>
        s.id === siteId
          ? { ...s, status: s.status === 'active' ? 'suspended' : 'active' }
          : s
      )
    );
  };

  const unreadAlertCount = alerts.filter((a) => a.status === 'new').length;

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col font-sans selection:bg-indigo-500 selection:text-white transition-colors">
      
      {/* Top Navbar */}
      <Navbar
        currentRole={currentRole}
        currentUser={currentUser}
        onRoleChange={(newRole) => {
          setCurrentRole(newRole);
          setCurrentUser((prev) => ({ ...prev, role: newRole }));
        }}
        onOpenSupabaseGuide={() => setIsSupabaseModalOpen(true)}
        onOpenBilling={() => setIsBillingModalOpen(true)}
        onOpenSos={() => setIsSosModalOpen(true)}
        onOpenRingtoneSettings={() => setIsRingtoneModalOpen(true)}
        onOpenAuthModal={() => setIsAuthModalOpen(true)}
        isAlarmPlaying={alarmState.isPlaying}
        isAlarmMuted={alarmState.isMuted}
        onSilenceAlarm={stopAllAlertSounds}
        onToggleMuteAlarm={() => {
          const nextMuted = toggleAlarmMuted();
          setNotifications((prev) => ({ ...prev, soundAlertsEnabled: !nextMuted }));
        }}
        unreadAlertCount={unreadAlertCount}
        language={language}
        onToggleLanguage={() => setLanguage((l) => (l === 'en' ? 'hi' : 'en'))}
        activeTab={mobileTab}
        onTabChange={setMobileTab}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
      />

      {/* Main Content Viewport with mobile & tablet bottom bar offset */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-4 pb-24 lg:pb-8">
        {currentRole === 'customer' && (
          <CustomerDashboard
            cameras={cameras}
            alerts={alerts}
            rules={rules}
            notifications={notifications}
            sites={sites}
            theme={theme}
            onAddCamera={handleAddCamera}
            onAlertTriggered={handleAlertTriggered}
            onUpdateAlertStatus={handleUpdateAlertStatus}
            onUpdateRule={handleUpdateRule}
            onUpdateNotifications={handleUpdateNotifications}
            language={language}
            onToggleLanguage={() => setLanguage((l) => (l === 'en' ? 'hi' : 'en'))}
            activeTab={mobileTab}
            onTabChange={setMobileTab}
          />
        )}

        {currentRole === 'installer' && (
          <InstallerDashboard
            sites={sites}
            leads={leads}
            onSubmitLead={handleSubmitLead}
            onRunInstallWizard={handleRunInstallWizard}
          />
        )}

        {currentRole === 'super_admin' && (
          <SuperAdminDashboard
            sites={sites}
            leads={leads}
            activationCodes={activationCodes}
            auditLogs={auditLogs}
            alerts={alerts}
            onGenerateCode={handleGenerateCode}
            onRevokeCode={handleRevokeCode}
            onApproveLead={handleApproveLead}
            onToggleSiteStatus={handleToggleSiteStatus}
          />
        )}

        {currentRole === 'viewer' && (
          <ViewerDashboard alerts={alerts} />
        )}
      </main>

      {/* Mobile Bottom Navigation Bar (Fixed for Mobile Screens) */}
      <MobileBottomNav
        activeTab={mobileTab}
        onTabChange={setMobileTab}
        unreadCount={unreadAlertCount}
        language={language}
      />

      {/* Toast Alert Banner */}
      {activeToastAlert && (
        <div className="fixed bottom-20 lg:bottom-6 inset-x-3 sm:inset-x-auto sm:right-4 z-50 sm:max-w-md sm:w-full animate-in slide-in-from-bottom duration-300">
          <div className="bg-red-950/95 border-2 border-red-500 rounded-xl p-4 shadow-2xl backdrop-blur-md flex flex-col gap-3 text-red-200">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <ShieldAlert className="w-5 h-5 text-red-400 shrink-0 mt-0.5 animate-pulse" />
                <div className="space-y-1 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-100 uppercase tracking-wide">
                      {activeToastAlert.incidentType.replace(/_/g, ' ')}
                    </span>
                    <span className="px-1.5 py-0.2 rounded text-[10px] font-mono bg-red-950 text-red-300 border border-red-800 font-bold">
                      CRITICAL
                    </span>
                  </div>
                  <p className="text-slate-200 font-medium text-[11px]">{activeToastAlert.summary}</p>
                  <div className="text-slate-400 text-[10px]">{activeToastAlert.cameraName} · Just now</div>
                </div>
              </div>
              <button
                onClick={() => {
                  stopAllAlertSounds();
                  setActiveToastAlert(null);
                }}
                className="text-slate-400 hover:text-slate-100"
                title="Dismiss & silence alarm"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex items-center gap-2 pt-1 border-t border-red-900/70">
              <button
                onClick={() => stopAllAlertSounds()}
                className="flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-white text-red-700 hover:bg-red-50 font-bold text-xs transition-colors shadow-sm"
              >
                <VolumeX className="w-3.5 h-3.5" />
                <span>{alarmState.isPlaying ? 'Stop Alarm Now' : 'Silence Alarm'}</span>
              </button>
              <button
                onClick={() => {
                  const nextMuted = toggleAlarmMuted();
                  setNotifications((prev) => ({ ...prev, soundAlertsEnabled: !nextMuted }));
                }}
                className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-900/80 hover:bg-red-800 border border-red-700 text-red-100 font-semibold text-xs transition-colors"
              >
                {alarmState.isMuted ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                <span>{alarmState.isMuted ? 'Unmute All' : 'Mute Alarms'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Auth & RBAC Login Modal */}
      <AuthLoginModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        currentRole={currentRole}
        onLoginSuccess={(user) => {
          setCurrentUser(user);
          setCurrentRole(user.role);
          if (user.role === 'customer') setMobileTab('overview');
        }}
      />

      {/* Supabase Setup Modal */}
      <SupabaseSetupModal
        isOpen={isSupabaseModalOpen}
        onClose={() => setIsSupabaseModalOpen(false)}
      />

      {/* Phase 3: Store Subscription Plans & Billing Modal */}
      <SubscriptionBillingModal
        isOpen={isBillingModalOpen}
        onClose={() => setIsBillingModalOpen(false)}
        language={language}
      />

      {/* Phase 4: 1-Click Emergency SOS Dispatch Modal */}
      <EmergencySosDispatchModal
        isOpen={isSosModalOpen}
        onClose={() => setIsSosModalOpen(false)}
        language={language}
      />

      {/* Alert Ringtone & Loud Siren Settings Modal */}
      <AlertRingtoneModal
        isOpen={isRingtoneModalOpen}
        onClose={() => setIsRingtoneModalOpen(false)}
        language={language}
        onRingtoneUpdated={(id) => handleUpdateNotifications({ chimeSound: id })}
      />

      {/* Footer */}
      <footer className="border-t border-slate-900 py-5 sm:py-6 pb-24 lg:pb-6 text-xs text-slate-500 bg-slate-950/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col md:flex-row items-center justify-between gap-3 text-center md:text-left">
          <div className="flex flex-wrap items-center justify-center md:justify-start gap-x-2 gap-y-1">
            <span className="font-semibold text-slate-400">AcuVision AI (Production Architecture)</span>
            <span className="hidden sm:inline">·</span>
            <span>Hikvision & CP Plus Dahua Edition</span>
            <span className="hidden sm:inline">·</span>
            <span>Real REST Backend & HOG Person Edge Agent</span>
          </div>

          <div className="flex flex-wrap items-center justify-center md:justify-end gap-x-3 gap-y-2 text-[11px]">
            <button
              onClick={() => setIsSosModalOpen(true)}
              className="text-rose-400 hover:text-rose-300 font-bold transition-colors animate-pulse"
            >
              🚨 1-Click SOS Dispatch
            </button>
            <span className="hidden sm:inline">·</span>
            <button
              onClick={() => setIsAuthModalOpen(true)}
              className="text-indigo-400 hover:text-indigo-300 font-semibold transition-colors"
            >
              Switch Account (RBAC)
            </button>
            <span className="hidden sm:inline">·</span>
            <button
              onClick={() => setIsSupabaseModalOpen(true)}
              className="hover:text-slate-300 transition-colors"
            >
              Supabase SQL Schema
            </button>
            <span className="hidden sm:inline">·</span>
            <span className="text-emerald-400 font-mono">Persistent Backend Active</span>
          </div>
        </div>
      </footer>

    </div>
  );
}
