import React from 'react';
import {
  ShieldCheck,
  Languages,
  Sun,
  Moon,
  AlertOctagon,
  Video,
  ShieldAlert,
  Sliders,
  Users,
  Settings,
  Volume2,
  VolumeX,
  LogOut,
  UserCheck,
} from 'lucide-react';
import { UserRole } from '../types/index.ts';
import { AppLanguage, TRANSLATIONS } from '../utils/language.ts';

interface NavbarProps {
  currentRole: UserRole;
  currentUser?: { name: string; role: UserRole; email: string };
  siteName?: string;
  onOpenSos?: () => void;
  onOpenRingtoneSettings?: () => void;
  onOpenAuthModal?: () => void;
  onLogout?: () => void;
  isAlarmPlaying?: boolean;
  isAlarmMuted?: boolean;
  onSilenceAlarm?: () => void;
  onToggleMuteAlarm?: () => void;
  unreadAlertCount: number;
  language?: AppLanguage;
  onToggleLanguage?: () => void;
  activeTab?: string;
  onTabChange?: (tab: string) => void;
  theme?: 'light' | 'dark';
  onToggleTheme?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentRole,
  currentUser,
  siteName,
  onOpenSos,
  onOpenRingtoneSettings,
  onOpenAuthModal,
  onLogout,
  isAlarmPlaying = false,
  isAlarmMuted = false,
  onSilenceAlarm,
  onToggleMuteAlarm,
  unreadAlertCount,
  language = 'en',
  onToggleLanguage,
  activeTab = 'overview',
  onTabChange,
  theme = 'dark',
  onToggleTheme,
}) => {
  const t = TRANSLATIONS[language];

  const getContextSubtitle = () => {
    if (currentRole === 'super_admin') return language === 'hi' ? 'सिस्टम एडमिन कंसोल' : 'System Admin Console';
    if (currentRole === 'installer') return language === 'hi' ? 'इंस्टॉलर पार्टनर पोर्टल' : 'Installer Partner Portal';
    if (currentRole === 'viewer') return language === 'hi' ? 'रीड-ओनली व्यूअर' : 'Read-Only Viewer';
    return siteName || 'Primary Facility';
  };

  const navLinks = [
    { id: 'overview', label: t.navLive, icon: <Video className="w-4 h-4" /> },
    {
      id: 'alerts',
      label: t.navAlerts,
      icon: <ShieldAlert className="w-4 h-4" />,
      badge: unreadAlertCount > 0 ? unreadAlertCount : undefined,
    },
    { id: 'rules', label: t.navRules, icon: <Sliders className="w-4 h-4" /> },
    { id: 'tools', label: t.navWatchlist, icon: <Users className="w-4 h-4" /> },
    { id: 'settings', label: t.navDevices, icon: <Settings className="w-4 h-4" /> },
  ];

  return (
    <header className="sticky top-0 z-40 w-full border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0d1320]/95 backdrop-blur-md">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-2 px-3 sm:px-6 h-16">
        {/* Brand */}
        <button
          type="button"
          onClick={() => onTabChange && onTabChange('overview')}
          className="flex items-center gap-2.5 text-left min-w-0 shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-lg p-1"
        >
          <div className="w-9 h-9 rounded-lg bg-blue-600 flex items-center justify-center text-white shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-sm sm:text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 block leading-tight">
              AcuVision AI
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 hidden sm:block truncate max-w-[180px]">
              {getContextSubtitle()}
            </span>
          </div>
        </button>

        {/* Center Navigation (Customer Role) */}
        {currentRole === 'customer' && onTabChange && (
          <nav
            aria-label="Primary sections"
            className="hidden lg:flex items-center gap-1 bg-slate-100 dark:bg-[#090d16] p-1 rounded-lg border border-slate-200 dark:border-slate-800"
          >
            {navLinks.map((link) => {
              const isActive = activeTab === link.id || (link.id === 'overview' && activeTab === 'matrix');
              return (
                <button
                  key={link.id}
                  type="button"
                  onClick={() => onTabChange(link.id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {link.icon}
                  <span>{link.label}</span>
                  {link.badge !== undefined && (
                    <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-mono leading-none">
                      {link.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        )}

        {/* Right Controls (min 40-44px touch targets) */}
        <div className="flex items-center gap-1.5 shrink-0">
          {onToggleTheme && (
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4 text-amber-400" />}
            </button>
          )}

          {onToggleLanguage && (
            <button
              type="button"
              onClick={onToggleLanguage}
              aria-label="Switch language"
              className="min-h-[40px] px-2.5 flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <Languages className="w-4 h-4 text-blue-500 shrink-0" />
              <span>{t.switchLanguage}</span>
            </button>
          )}

          {isAlarmPlaying && onSilenceAlarm && (
            <button
              type="button"
              onClick={onSilenceAlarm}
              className="min-h-[40px] px-2.5 flex items-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold"
            >
              <VolumeX className="w-4 h-4" />
              <span className="hidden sm:inline">{t.stopAlarm}</span>
            </button>
          )}

          {onToggleMuteAlarm && (
            <button
              type="button"
              onClick={onToggleMuteAlarm}
              aria-label={isAlarmMuted ? 'Unmute alarms' : 'Mute alarms'}
              title={isAlarmMuted ? 'Unmute alarm siren' : 'Mute alarm siren'}
              className={`min-w-[40px] min-h-[40px] px-2.5 flex items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                isAlarmMuted
                  ? 'bg-slate-200 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
              }`}
            >
              {isAlarmMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              <span className="hidden xl:inline">{isAlarmMuted ? 'Muted' : 'Siren On'}</span>
            </button>
          )}

          {onOpenRingtoneSettings && currentRole === 'customer' && (
            <button
              type="button"
              onClick={onOpenRingtoneSettings}
              aria-label="Siren tone settings"
              title="Configure alert siren sound"
              className="hidden md:flex min-w-[40px] min-h-[40px] items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <Sliders className="w-4 h-4" />
            </button>
          )}

          {onOpenSos && (
            <button
              type="button"
              onClick={onOpenSos}
              className="min-h-[40px] px-3 flex items-center gap-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-colors"
            >
              <AlertOctagon className="w-4 h-4" />
              <span>SOS</span>
            </button>
          )}

          {onOpenAuthModal && (
            <button
              type="button"
              onClick={onOpenAuthModal}
              aria-label="Switch user account"
              className="min-h-[40px] px-2.5 flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#111827] hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors"
            >
              <UserCheck className="w-4 h-4 text-blue-500 shrink-0" />
              <span className="hidden md:inline max-w-[110px] truncate">{currentUser?.name?.split(' ')[0] || 'Account'}</span>
            </button>
          )}

          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              aria-label={t.signOut}
              title={t.signOut}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
