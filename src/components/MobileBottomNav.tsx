import React from 'react';
import { Video, ShieldAlert, Sliders, Users, Settings } from 'lucide-react';
import { AppLanguage, TRANSLATIONS } from '../utils/language.ts';

interface MobileBottomNavProps {
  activeTab: string;
  onTabChange: (tab: string) => void;
  unreadCount: number;
  language: AppLanguage;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  onTabChange,
  unreadCount,
  language,
}) => {
  const t = TRANSLATIONS[language];
  const navItems = [
    { id: 'overview', label: t.navLive, icon: <Video className="w-5 h-5" /> },
    {
      id: 'alerts',
      label: t.navAlerts,
      badge: unreadCount > 0 ? unreadCount : undefined,
      icon: <ShieldAlert className="w-5 h-5" />,
    },
    { id: 'rules', label: t.navRules, icon: <Sliders className="w-5 h-5" /> },
    { id: 'tools', label: t.navWatchlist, icon: <Users className="w-5 h-5" /> },
    { id: 'settings', label: t.navDevices, icon: <Settings className="w-5 h-5" /> },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-[#0d1320]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 lg:hidden pb-safe"
    >
      <div className="grid grid-cols-5 h-16 items-center px-1">
        {navItems.map((item) => {
          const isActive = activeTab === item.id || (item.id === 'overview' && activeTab === 'matrix');
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onTabChange(item.id)}
              className={`flex flex-col items-center justify-center min-h-[48px] w-full py-1 transition-colors relative ${
                isActive
                  ? 'text-blue-600 dark:text-blue-400 font-semibold'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {isActive && (
                <div className="absolute top-0 w-8 h-0.5 bg-blue-600 dark:bg-blue-400 rounded-b-full" />
              )}
              <div className="relative mb-0.5">
                {item.icon}
                {item.badge !== undefined && (
                  <span className="absolute -top-1.5 -right-2 px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-mono font-bold leading-none">
                    {item.badge}
                  </span>
                )}
              </div>
              <span className="text-[10px] truncate max-w-[64px] leading-tight">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
