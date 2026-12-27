import React from 'react';
import { 
  ShieldCheck, Bell, ChevronDown, Languages, 
  Sun, Moon, AlertOctagon, Video, ShieldAlert, 
  Sliders, Sparkles, Server, Laptop, Volume2, VolumeX, Activity
} from 'lucide-react';
import { UserRole } from '../types/index.ts';
import { AppLanguage } from '../utils/language.ts';

interface NavbarProps {
  currentRole: UserRole;
  currentUser?: { name: string; role: UserRole; email: string };
  onRoleChange: (role: UserRole) => void;
  onOpenSupabaseGuide?: () => void;
  onOpenBilling?: () => void;
  onOpenSos?: () => void;
  onOpenRingtoneSettings?: () => void;
  onOpenAuthModal?: () => void;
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
  onOpenSos,
  onOpenRingtoneSettings,
  onOpenAuthModal,
  isAlarmPlaying = false,
  isAlarmMuted = false,
  onSilenceAlarm,
  onToggleMuteAlarm,
  unreadAlertCount,
  language = 'en',
  onToggleLanguage,
  activeTab = 'overview',
  onTabChange,
  theme = 'light',
  onToggleTheme,
}) => {
  const getRoleLabel = (role: UserRole) => {
    switch (role) {
      case 'super_admin': return 'Super Admin (Owner)';
      case 'installer': return 'Installer Partner';
      case 'customer': return 'Store Owner';
      case 'viewer': return 'Viewer (Read-Only)';
    }
  };

  const navLinks = [
    {
      id: 'overview',
      label: language === 'hi' ? 'लाइव' : 'Live',
      icon: <Video className="w-4 h-4" />,
    },
    {
      id: 'alerts',
      label: language === 'hi' ? 'अलर्ट' : 'Alerts',
      icon: <ShieldAlert className="w-4 h-4" />,
      badge: unreadAlertCount > 0 ? unreadAlertCount : undefined,
    },
    {
      id: 'rules',
      label: language === 'hi' ? 'नियम' : 'Rules',
      icon: <Sliders className="w-4 h-4" />,
    },
    {
      id: 'tools',
      label: language === 'hi' ? 'स्मार्ट AI' : 'Smart AI',
      icon: <Sparkles className="w-4 h-4" />,
    },
    {
      id: 'settings',
      label: language === 'hi' ? 'उपकरण' : 'Devices',
      icon: <Laptop className="w-4 h-4" />,
    },
    {
      id: 'reliability',
      label: language === 'hi' ? 'लागत' : 'Costs',
      icon: <Activity className="w-4 h-4 text-emerald-500" />,
    },
  ];

  return (
    <header className="sticky top-0 z-40 w-full border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-950/90 backdrop-blur-md transition-colors">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-2 px-2.5 sm:px-6 h-14 sm:h-16">
        
        {/* Brand & Store Location */}
        <div className="flex items-center gap-2 shrink-0 min-w-0">
          <div 
            onClick={() => onTabChange && onTabChange('overview')}
            className="flex items-center gap-2 cursor-pointer group select-none"
          >
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-indigo-600 flex items-center justify-center text-white shadow-md shadow-indigo-600/25 group-hover:bg-indigo-500 transition-colors shrink-0">
              <ShieldCheck className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <span className="text-sm sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
                  AcuVision<span className="text-indigo-600 dark:text-indigo-400">AI</span>
                </span>
              </div>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium hidden sm:block leading-none mt-0.5 truncate">
                Sharma Electronics · Main Store
              </p>
            </div>
          </div>
        </div>

        {/* Center: Desktop Navigation Tabs (Customer Role) */}
        {currentRole === 'customer' && onTabChange && (
          <nav className="hidden lg:flex items-center gap-0.5 xl:gap-1 bg-slate-100 dark:bg-slate-900 p-1 rounded-xl border border-slate-200/80 dark:border-slate-800 shrink-0">
            {navLinks.map((link) => {
              const isActive = activeTab === link.id || (link.id === 'overview' && activeTab === 'matrix');
              return (
                <button
                  key={link.id}
                  onClick={() => onTabChange(link.id)}
                  className={`flex items-center gap-1.5 px-2.5 xl:px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                    isActive
                      ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {link.icon}
                  <span>{link.label}</span>
                  {link.badge !== undefined && (
                    <span className="px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[10px] font-bold">
                      {link.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        )}

        {/* Right Actions: Clean, well-spaced, essential buttons only */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          
          {/* Light / Dark Mode Toggle */}
          {onToggleTheme && (
            <button
              onClick={onToggleTheme}
              className="flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors"
              title={theme === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
              aria-label="Toggle Theme"
            >
              {theme === 'light' ? (
                <Moon className="w-4 h-4 text-slate-700" />
              ) : (
                <Sun className="w-4 h-4 text-amber-400" />
              )}
            </button>
          )}

          {/* Bilingual Language Switcher */}
          {onToggleLanguage && (
            <button
              onClick={onToggleLanguage}
              className="flex items-center justify-center gap-1 px-1.5 sm:px-2.5 h-8 sm:h-9 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition-colors shadow-xs"
              title={language === 'en' ? 'हिन्दी में बदलें (Hindi)' : 'Switch to English'}
            >
              <Languages className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
              <span className="text-[10px] sm:text-[11px] font-bold hidden sm:inline">
                {language === 'en' ? 'हिन्दी' : 'ENG'}
              </span>
              <span className="text-[10px] font-bold sm:hidden">
                {language === 'en' ? 'हि' : 'EN'}
              </span>
            </button>
          )}

          {/* 1-Click Emergency SOS Dispatch */}
          {onOpenSos && (
            <button
              onClick={onOpenSos}
              className="flex items-center gap-1 px-2 sm:px-2.5 h-8 sm:h-9 text-xs font-black text-white bg-rose-600 hover:bg-rose-500 active:scale-95 rounded-xl transition-all shadow-xs shadow-rose-600/30"
              title="1-Click Emergency SOS (Police 112, Guard, Siren, WhatsApp)"
            >
              <AlertOctagon className="w-3.5 h-3.5 animate-pulse shrink-0" />
              <span className="font-black text-[11px] sm:text-xs">SOS</span>
            </button>
          )}

          {/* Active Alarm One-Tap Silence Button */}
          {isAlarmPlaying && onSilenceAlarm && (
            <button
              onClick={onSilenceAlarm}
              className="flex items-center gap-1 px-2 h-8 sm:h-9 text-xs font-black text-white bg-amber-600 hover:bg-amber-500 active:scale-95 rounded-xl transition-all shadow-md shadow-amber-600/30 animate-pulse"
              title={language === 'hi' ? 'बज रहा अलार्म तुरंत बंद करें' : 'Silence active alarm immediately'}
            >
              <VolumeX className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">{language === 'hi' ? 'बंद' : 'Silence'}</span>
            </button>
          )}

          {/* Global Alarm Mute / Unmute Toggle */}
          {onToggleMuteAlarm && (
            <button
              onClick={onToggleMuteAlarm}
              className={`flex items-center justify-center gap-1 px-2 h-8 sm:h-9 text-xs font-bold rounded-xl border transition-colors ${
                isAlarmMuted
                  ? 'bg-slate-800 text-slate-200 border-slate-600 hover:bg-slate-700'
                  : 'text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/50'
              }`}
              title={
                isAlarmMuted
                  ? (language === 'hi' ? 'अलार्म साइलेंट है — चालू करने के लिए क्लिक करें' : 'Alarms muted — click to unmute')
                  : (language === 'hi' ? 'अलार्म साइलेंट / बंद करें' : 'Mute / turn off alarm sound')
              }
            >
              {isAlarmMuted ? <VolumeX className="w-3.5 h-3.5 shrink-0" /> : <Volume2 className="w-3.5 h-3.5 shrink-0" />}
              <span className="hidden xl:inline text-[11px] whitespace-nowrap">
                {isAlarmMuted ? (language === 'hi' ? 'म्यूट' : 'Muted') : (language === 'hi' ? 'साउंड' : 'Alarm On')}
              </span>
            </button>
          )}

          {/* Loud Alert Ringtone & Siren Settings (Desktop/Tablet; accessible from settings on phones) */}
          {onOpenRingtoneSettings && (
            <button
              onClick={onOpenRingtoneSettings}
              className="hidden md:flex items-center justify-center w-9 h-9 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 rounded-xl transition-colors border border-rose-200/80 dark:border-rose-900/60"
              title={language === 'hi' ? 'लाउड अलार्म रिंगटोन सेटिंग्स' : 'Alert Ringtone & Loud Siren Settings'}
            >
              <Volume2 className="w-4 h-4" />
            </button>
          )}

          {/* Notification Bell (Desktop/Tablet; on mobile it is in the bottom bar) */}
          <button
            onClick={() => onTabChange && onTabChange('alerts')}
            className="hidden sm:flex relative items-center justify-center w-8 h-8 sm:w-9 sm:h-9 text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-900 rounded-xl transition-colors"
            title="Activity Notifications"
          >
            <Bell className="w-4 h-4" />
            {unreadAlertCount > 0 && (
              <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-rose-500" />
            )}
          </button>

          {/* User Account / Role Switcher */}
          <button
            onClick={onOpenAuthModal}
            className="flex items-center gap-1.5 p-1 xl:pl-2 xl:pr-3 h-8 sm:h-9 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-900 hover:bg-slate-200/80 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl transition-colors shadow-xs"
            title="User Profile & Role Access"
          >
            <div className="w-6 h-6 rounded-lg bg-indigo-600/15 text-indigo-600 dark:text-indigo-400 font-bold flex items-center justify-center text-xs shrink-0">
              {currentUser?.name ? currentUser.name[0].toUpperCase() : 'U'}
            </div>
            <div className="text-left hidden xl:block">
              <div className="font-bold text-[11px] text-slate-900 dark:text-white leading-tight whitespace-nowrap">
                {currentUser?.name?.split(' ')[0] || getRoleLabel(currentRole)}
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 capitalize leading-tight whitespace-nowrap">
                {currentRole.replace(/_/g, ' ')}
              </div>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 hidden sm:block" />
          </button>

        </div>

      </div>
    </header>
  );
};
