import React, { useState } from 'react';
import { 
  TrendingUp, Users, Clock, Flame, BarChart3, Download, 
  Calendar, MapPin, Eye, ArrowUpRight, Sparkles
} from 'lucide-react';
import { AppLanguage, TRANSLATIONS } from '../utils/language.ts';

interface HourlyData {
  hourStr: string;
  count: number;
  intensity: 'low' | 'medium' | 'high';
}

export const HOURLY_FOOTFALL: HourlyData[] = [
  { hourStr: '10 AM', count: 18, intensity: 'low' },
  { hourStr: '11 AM', count: 34, intensity: 'medium' },
  { hourStr: '12 PM', count: 52, intensity: 'medium' },
  { hourStr: '01 PM', count: 48, intensity: 'medium' },
  { hourStr: '02 PM', count: 22, intensity: 'low' },
  { hourStr: '03 PM', count: 19, intensity: 'low' },
  { hourStr: '04 PM', count: 38, intensity: 'medium' },
  { hourStr: '05 PM', count: 64, intensity: 'high' },
  { hourStr: '06 PM', count: 88, intensity: 'high' },
  { hourStr: '07 PM', count: 96, intensity: 'high' },
  { hourStr: '08 PM', count: 82, intensity: 'high' },
  { hourStr: '09 PM', count: 44, intensity: 'medium' },
];

interface RetailFootfallHeatmapProps {
  language?: AppLanguage;
}

export const RetailFootfallHeatmap: React.FC<RetailFootfallHeatmapProps> = ({
  language = 'en',
}) => {
  const [selectedZone, setSelectedZone] = useState<string>('all');
  const t = TRANSLATIONS[language];

  const totalVisitorsToday = HOURLY_FOOTFALL.reduce((acc, h) => acc + h.count, 0);
  const peakHour = HOURLY_FOOTFALL.reduce((prev, current) => (prev.count > current.count) ? prev : current);

  const zones = [
    { id: 'counter', name: 'Billing Desk & Cash Counter', share: '38% Dwell Share', heat: 'High' },
    { id: 'smartphones', name: 'Smartphone Display Aisle', share: '32% Dwell Share', heat: 'High' },
    { id: 'appliances', name: 'Home Appliances Shelf', share: '18% Dwell Share', heat: 'Medium' },
    { id: 'accessories', name: 'Cases & Accessories Wall', share: '12% Dwell Share', heat: 'Low' },
  ];

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-5 bg-gradient-to-r from-slate-900 via-indigo-950/30 to-slate-900 border border-slate-800 rounded-2xl">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-xl bg-indigo-600/30 border border-indigo-500/40 flex items-center justify-center text-indigo-400 shrink-0">
            <TrendingUp className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-slate-100">
                {language === 'hi' ? 'फेज 4: दुकान ग्राहक फुटफॉल व हीटमैप एनालिटिक्स' : 'Phase 4: Retail Footfall & Store Heatmap Analytics'}
              </h2>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-indigo-950 text-indigo-300 border border-indigo-800">
                BUSINESS INTELLIGENCE
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              {language === 'hi'
                ? 'सीसीटीवी कैमरों से ग्राहकों की संख्या, सबसे व्यस्त समय और सबसे ज्यादा बिकने वाले काउंटरों का विश्लेषण।'
                : 'Turn security cameras into sales growth tools: track footfall traffic, peak rush hours, and customer dwell heatmaps.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs font-mono text-emerald-400 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            Live Customer Counter Active
          </span>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl">
          <span className="text-xs text-slate-400 block mb-1">Today's Total Customers</span>
          <div className="text-2xl font-bold font-mono text-slate-100">{totalVisitorsToday} Shoppers</div>
          <div className="text-[11px] text-emerald-400 mt-1 flex items-center gap-1">
            <ArrowUpRight className="w-3.5 h-3.5" /> +16.4% vs last week
          </div>
        </div>

        <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl">
          <span className="text-xs text-slate-400 block mb-1">Peak Store Rush Hour</span>
          <div className="text-2xl font-bold font-mono text-amber-300">{peakHour.hourStr}</div>
          <div className="text-[11px] text-slate-400 mt-1">{peakHour.count} concurrent visitors</div>
        </div>

        <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl">
          <span className="text-xs text-slate-400 block mb-1">Average Dwell Time</span>
          <div className="text-2xl font-bold font-mono text-indigo-300">9.4 Mins</div>
          <div className="text-[11px] text-slate-400 mt-1">High conversion interest</div>
        </div>

        <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl">
          <span className="text-xs text-slate-400 block mb-1">Hottest Counter Zone</span>
          <div className="text-2xl font-bold font-mono text-rose-400">Cash Counter</div>
          <div className="text-[11px] text-slate-400 mt-1">38% total in-store time</div>
        </div>
      </div>

      {/* Main 2-Column: Left = Floor Heatmap Overlay, Right = Hourly Footfall Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left Column: Visual Retail Floor Heatmap */}
        <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                <Flame className="w-4 h-4 text-rose-400" />
                <span>Store Floor Heatmap & Customer Density</span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Red areas show where customers spend the longest time browsing products.
              </p>
            </div>
            <span className="text-xs font-mono text-slate-500">Camera 1 AI Projection</span>
          </div>

          {/* Interactive Heatmap Floorplan Simulation */}
          <div className="relative aspect-video rounded-xl overflow-hidden border border-slate-800 bg-slate-950">
            <div className="w-full h-full bg-slate-950 flex flex-col items-center justify-center p-6 text-slate-500 relative select-none">
              <div className="absolute inset-0 bg-[radial-gradient(#334155_1px,transparent_1px)] [background-size:20px_20px] opacity-40" />
              <div className="z-10 text-center space-y-1 pointer-events-none">
                <span className="font-mono text-xs font-bold text-slate-400">SURVEILLANCE FLOORPLAN DENSITY GRID</span>
                <p className="text-[10px] text-slate-600">Motion density mapping calibrated to camera field of view</p>
              </div>
            </div>

            {/* Glowing Heat Spots */}
            <div className="absolute top-[35%] left-[60%] w-32 h-32 rounded-full bg-rose-500/40 blur-xl pointer-events-none animate-pulse" />
            <div className="absolute top-[40%] left-[25%] w-28 h-28 rounded-full bg-amber-500/40 blur-xl pointer-events-none" />
            <div className="absolute top-[65%] left-[45%] w-36 h-36 rounded-full bg-emerald-500/30 blur-xl pointer-events-none" />

            {/* Zone Tags */}
            <div className="absolute top-[30%] left-[58%] px-2 py-1 rounded bg-rose-950/90 border border-rose-500 text-rose-200 font-mono text-[10px] font-bold">
              🔥 Hot: Billing Desk (92% Density)
            </div>

            <div className="absolute top-[36%] left-[20%] px-2 py-1 rounded bg-amber-950/90 border border-amber-500 text-amber-200 font-mono text-[10px] font-bold">
              ⚡ Medium: Phone Showcase (64%)
            </div>

            <div className="absolute top-[62%] left-[40%] px-2 py-1 rounded bg-emerald-950/90 border border-emerald-500 text-emerald-200 font-mono text-[10px] font-bold">
              🟢 Normal: Entrance Corridor (35%)
            </div>
          </div>

          {/* Zone Breakdown List */}
          <div className="grid grid-cols-2 gap-2 text-xs pt-1">
            {zones.map((zone) => (
              <div key={zone.id} className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-between">
                <div>
                  <span className="font-bold text-slate-200">{zone.name}</span>
                  <div className="text-[10px] text-slate-400">{zone.share}</div>
                </div>
                <span className={`text-[10px] font-mono px-2 py-0.5 rounded font-bold ${
                  zone.heat === 'High' ? 'bg-rose-950 text-rose-300 border border-rose-800' : 'bg-slate-900 text-slate-400'
                }`}>
                  {zone.heat}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Right Column: Hourly Footfall Distribution Chart */}
        <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-indigo-400" />
              <span>Hourly Customer Rush (10 AM - 10 PM)</span>
            </h3>
            <span className="text-xs text-indigo-400 font-mono font-bold">Today</span>
          </div>

          <div className="space-y-2 pt-2">
            {HOURLY_FOOTFALL.map((h, idx) => {
              const maxCount = 100;
              const percent = (h.count / maxCount) * 100;

              return (
                <div key={idx} className="space-y-1 text-xs">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-mono text-slate-300 font-semibold">{h.hourStr}</span>
                    <span className="font-mono text-slate-400">{h.count} visitors</span>
                  </div>
                  <div className="w-full bg-slate-950 h-2 rounded-full overflow-hidden border border-slate-800">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        h.intensity === 'high'
                          ? 'bg-rose-500'
                          : h.intensity === 'medium'
                          ? 'bg-indigo-500'
                          : 'bg-slate-700'
                      }`}
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 text-[11px] text-slate-400">
            <strong>Staff Scheduling Insight:</strong> Heavy traffic observed between <strong>6:00 PM and 8:30 PM</strong>. Recommend positioning 2 additional staff members near the smartphone and counter aisles during these hours.
          </div>
        </div>

      </div>

    </div>
  );
};
