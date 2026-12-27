import React from 'react';
import { Video, ShieldAlert, Sliders, Sparkles, Laptop } from 'lucide-react';
import { AppLanguage } from '../utils/language.ts';

interface MobileBottomNavProps {
  activeTab: string;
  onTabChange: (tab: any) => void;
  unreadCount: number;
  language: AppLanguage;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  onTabChange,
  unreadCount,
  language,
}) => {
  const navItems = [
    {
      id: 'overview',
      label: language === 'hi' ? 'लाइव' : 'Live',
      icon: <Video className="w-5 h-5" />,
    },
    {
      id: 'alerts',
      label: language === 'hi' ? 'अलर्ट' : 'Activity',
      badge: unreadCount > 0 ? unreadCount : undefined,
      icon: <ShieldAlert className="w-5 h-5" />,
    },
    {
      id: 'rules',
      label: language === 'hi' ? 'नियम' : 'Rules',
      icon: <Sliders className="w-5 h-5" />,
    },
    {
      id: 'tools',
      label: language === 'hi' ? 'स्मार्ट' : 'Smart AI',
      icon: <Sparkles className="w-5 h-5" />,
    },
    {
      id: 'settings',
      label: language === 'hi' ? 'उपकरण' : 'Devices',
      icon: <Laptop className="w-5 h-5" />,
    },
  ];

  return (
    <nav className="fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-slate-950/95 backdrop-blur-lg border-t border-slate-200 dark:border-slate-800 lg:hidden pb-safe">
      <div className="grid grid-cols-5 h-16 items-center px-1">
        {navItems.map((item) => {
          const isActive = activeTab === item.id || (item.id === 'overview' && activeTab === 'matrix');

          return (
            <button
              key={item.id}
              onClick={() => onTabChange(item.id)}
              className={`flex flex-col items-center justify-center h-full w-full py-1 transition-all relative ${
                isActive 
                  ? 'text-indigo-600 dark:text-indigo-400 font-bold' 
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {/* Active Indicator Top Bar */}
              {isActive && (
                <div className="absolute top-0 w-8 h-1 bg-indigo-600 dark:bg-indigo-500 rounded-b-full shadow-xs shadow-indigo-500/50" />
              )}

              <div className="relative mb-0.5">
                {item.icon}
                {item.badge !== undefined && (
                  <span className="absolute -top-1.5 -right-2 px-1.5 py-0.2 rounded-full bg-rose-600 text-white text-[10px] font-mono font-bold shadow-xs">
                    {item.badge}
                  </span>
                )}
              </div>

              <span className="text-[10px] tracking-tight truncate max-w-[56px] leading-tight">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
