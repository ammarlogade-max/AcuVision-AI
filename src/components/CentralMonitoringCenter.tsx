import React, { useState } from 'react';
import { 
  Building2, ShieldAlert, CheckCircle2, AlertTriangle, Eye, 
  MapPin, Phone, Radio, Filter, RefreshCw, ChevronRight, 
  ShieldCheck, Activity, Camera, ExternalLink, Volume2, Search
} from 'lucide-react';
import { CustomerSite, Alert } from '../types/index.ts';
import { playSecurityTone } from '../utils/audioAlert.ts';
import { AppLanguage, TRANSLATIONS, speakNotification } from '../utils/language.ts';

interface CentralMonitoringCenterProps {
  sites: CustomerSite[];
  alerts: Alert[];
  onSelectSite?: (siteId: string) => void;
  language?: AppLanguage;
}

export interface SiteHealthMetric {
  siteId: string;
  onlineCameras: number;
  totalCameras: number;
  guardStatus: 'on_duty' | 'sleeping' | 'absent' | 'off_duty';
  lastIncidentTime: string;
  dvrStorageDaysLeft: number;
  lensOcclusionOk: boolean;
  networkLatencyMs: number;
}

export const DEMO_SITE_METRICS: Record<string, SiteHealthMetric> = {
  'site-01': {
    siteId: 'site-01',
    onlineCameras: 4,
    totalCameras: 4,
    guardStatus: 'on_duty',
    lastIncidentTime: '12 mins ago',
    dvrStorageDaysLeft: 6.8,
    lensOcclusionOk: true,
    networkLatencyMs: 18,
  },
  'site-02': {
    siteId: 'site-02',
    onlineCameras: 6,
    totalCameras: 6,
    guardStatus: 'sleeping',
    lastIncidentTime: '1 hour ago',
    dvrStorageDaysLeft: 12.4,
    lensOcclusionOk: true,
    networkLatencyMs: 24,
  },
  'site-03': {
    siteId: 'site-03',
    onlineCameras: 3,
    totalCameras: 4,
    guardStatus: 'absent',
    lastIncidentTime: '3 hours ago',
    dvrStorageDaysLeft: 3.1,
    lensOcclusionOk: false, // Cam 3 partially occluded
    networkLatencyMs: 42,
  },
  'site-04': {
    siteId: 'site-04',
    onlineCameras: 8,
    totalCameras: 8,
    guardStatus: 'on_duty',
    lastIncidentTime: 'Yesterday',
    dvrStorageDaysLeft: 18.2,
    lensOcclusionOk: true,
    networkLatencyMs: 15,
  }
};

export const CentralMonitoringCenter: React.FC<CentralMonitoringCenterProps> = ({
  sites,
  alerts,
  onSelectSite,
  language = 'en',
}) => {
  const [selectedSiteId, setSelectedSiteId] = useState<string>(sites[0]?.id || 'site-01');
  const [filterCity, setFilterCity] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isBroadcastingSiren, setIsBroadcastingSiren] = useState(false);

  const t = TRANSLATIONS[language];
  const selectedSite = sites.find((s) => s.id === selectedSiteId) || sites[0];
  const siteMetric = selectedSite ? DEMO_SITE_METRICS[selectedSite.id] || DEMO_SITE_METRICS['site-01'] : DEMO_SITE_METRICS['site-01'];

  const filteredSites = sites.filter((site) => {
    const matchesSearch = site.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          site.city.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          site.ownerName.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCity = filterCity === 'all' || site.city.toLowerCase() === filterCity.toLowerCase();
    return matchesSearch && matchesCity;
  });

  const siteAlerts = alerts.filter((a) => a.siteId === selectedSiteId);

  const triggerGlobalBroadcastSiren = () => {
    setIsBroadcastingSiren(true);
    playSecurityTone('siren');
    speakNotification(
      language === 'hi' 
        ? 'ध्यान दें: सेंट्रल मॉनिटरिंग कंट्रोल रूम से इमरजेंसी अलार्म बजाया गया है।' 
        : 'Attention: Emergency broadcast alarm triggered from Central Monitoring Station.',
      language
    );
    setTimeout(() => setIsBroadcastingSiren(false), 5000);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-5 bg-gradient-to-r from-slate-900 via-indigo-950/40 to-slate-900 border border-slate-800 rounded-2xl">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-xl bg-indigo-600/30 border border-indigo-500/40 flex items-center justify-center text-indigo-400 shrink-0">
            <Building2 className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-slate-100">
                {language === 'hi' ? 'फेज 3: सेंट्रल मॉनिटरिंग ऑपरेशन्स सेंटर (CMS)' : 'Phase 3: Central Monitoring Security Operations Center'}
              </h2>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-indigo-950 text-indigo-300 border border-indigo-800">
                MULTI-BRANCH SOC
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              {language === 'hi'
                ? 'सभी शाखाओं, गोदामों और दुकानों की एक साथ लाइव निगरानी व गार्ड चेकिंग।'
                : 'Command & control dashboard monitoring multi-tenant retail sites, guard shifts, and camera fleets in real time.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={triggerGlobalBroadcastSiren}
            disabled={isBroadcastingSiren}
            className={`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-xl transition-all shadow-md ${
              isBroadcastingSiren
                ? 'bg-rose-600 text-white animate-pulse'
                : 'bg-rose-950/80 hover:bg-rose-900 border border-rose-700 text-rose-200'
            }`}
          >
            <Volume2 className="w-4 h-4 text-rose-400" />
            <span>{isBroadcastingSiren ? 'BROADCASTING SIREN...' : 'Broadcast SOS to Branch'}</span>
          </button>
        </div>
      </div>

      {/* Fleet Overview Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl">
          <div className="text-xs text-slate-400 mb-1 flex items-center justify-between">
            <span>{language === 'hi' ? 'सक्रिय शाखाएं' : 'Monitored Branches'}</span>
            <Building2 className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-slate-100">{sites.length} Sites</div>
          <div className="text-[11px] text-emerald-400 mt-1 flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" /> 100% Heartbeat Active
          </div>
        </div>

        <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl">
          <div className="text-xs text-slate-400 mb-1 flex items-center justify-between">
            <span>{language === 'hi' ? 'कुल जुड़े कैमरे' : 'Total CCTV Fleet'}</span>
            <Camera className="w-4 h-4 text-blue-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-slate-100">
            {sites.reduce((acc, s) => acc + s.cameraCount, 0)} Channels
          </div>
          <div className="text-[11px] text-slate-400 mt-1">Hikvision & CP Plus DVRs</div>
        </div>

        <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl">
          <div className="text-xs text-slate-400 mb-1 flex items-center justify-between">
            <span>{language === 'hi' ? 'गार्ड सतर्कता स्थिति' : 'Night Guard Duty Alert'}</span>
            <ShieldCheck className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-amber-300">
            {Object.values(DEMO_SITE_METRICS).filter((m) => m.guardStatus === 'sleeping' || m.guardStatus === 'absent').length} Flags
          </div>
          <div className="text-[11px] text-rose-400 mt-1">Guard sleeping or missing</div>
        </div>

        <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl">
          <div className="text-xs text-slate-400 mb-1 flex items-center justify-between">
            <span>{language === 'hi' ? 'क्लाउड AI लेटेंसी' : 'Cloud AI Latency'}</span>
            <Activity className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-emerald-300">410 ms</div>
          <div className="text-[11px] text-slate-400 mt-1">Gemini 3.1 Flash Lite</div>
        </div>
      </div>

      {/* Main 2-Column Command Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left Column: Branch Site Directory */}
        <div className="lg:col-span-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-200">
              {language === 'hi' ? 'दुकान व गोदाम शाखाएं' : 'Branch Sites Directory'}
            </h3>
            <span className="text-xs font-mono text-slate-500">
              {filteredSites.length} of {sites.length}
            </span>
          </div>

          {/* Search & City Filter */}
          <div className="space-y-2">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={language === 'hi' ? 'शाखा, शहर या मालिक खोजें...' : 'Search branch, city, owner...'}
                className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-[11px]">
              {['all', 'Mumbai', 'Thane', 'Pune', 'Surat'].map((city) => (
                <button
                  key={city}
                  onClick={() => setFilterCity(city)}
                  className={`px-2.5 py-1 rounded-lg capitalize whitespace-nowrap transition-colors ${
                    filterCity === city
                      ? 'bg-indigo-600 text-white font-bold'
                      : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
                  }`}
                >
                  {city}
                </button>
              ))}
            </div>
          </div>

          {/* Site Cards List */}
          <div className="space-y-2 max-h-[640px] overflow-y-auto pr-1">
            {filteredSites.map((site) => {
              const isSelected = site.id === selectedSiteId;
              const metric = DEMO_SITE_METRICS[site.id] || DEMO_SITE_METRICS['site-01'];
              const siteThreats = alerts.filter((a) => a.siteId === site.id && a.status === 'new').length;

              return (
                <div
                  key={site.id}
                  onClick={() => {
                    setSelectedSiteId(site.id);
                    if (onSelectSite) onSelectSite(site.id);
                  }}
                  className={`p-3.5 rounded-xl border text-xs cursor-pointer transition-all ${
                    isSelected
                      ? 'bg-indigo-950/40 border-indigo-500 shadow-md shadow-indigo-950/30'
                      : 'bg-slate-900/80 hover:bg-slate-850 border-slate-800 text-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-100 text-sm">{site.name}</span>
                        {siteThreats > 0 && (
                          <span className="px-1.5 py-0.2 rounded-full bg-rose-600 text-white font-mono text-[10px] font-black animate-pulse">
                            {siteThreats} Threat{siteThreats > 1 ? 's' : ''}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mt-0.5">
                        <MapPin className="w-3 h-3 text-slate-500" />
                        <span>{site.city} · {site.address}</span>
                      </div>
                    </div>

                    <ChevronRight className={`w-4 h-4 shrink-0 transition-transform ${isSelected ? 'text-indigo-400 translate-x-0.5' : 'text-slate-600'}`} />
                  </div>

                  <div className="flex items-center justify-between pt-2.5 mt-2.5 border-t border-slate-800/80 text-[11px]">
                    <span className="text-slate-400">
                      {metric.onlineCameras}/{site.cameraCount} Cams Online
                    </span>

                    <span className={`px-2 py-0.5 rounded font-mono font-bold ${
                      metric.guardStatus === 'on_duty'
                        ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                        : metric.guardStatus === 'sleeping'
                        ? 'bg-rose-950 text-rose-300 border border-rose-800 animate-pulse'
                        : 'bg-amber-950 text-amber-300 border border-amber-800'
                    }`}>
                      {metric.guardStatus === 'on_duty' ? '🟢 Guard Alert' : metric.guardStatus === 'sleeping' ? '🔴 Guard Sleeping' : '🟡 Guard Absent'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Column: Site Live Command & Deep Telemetry */}
        <div className="lg:col-span-8 space-y-4">
          {selectedSite ? (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-5">
              
              {/* Active Site Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-slate-100">{selectedSite.name}</h3>
                    <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                      ID: {selectedSite.id}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Owner: <strong>{selectedSite.ownerName}</strong> ({selectedSite.ownerPhone}) · {selectedSite.planName}
                  </p>
                </div>

                <div className="flex items-center gap-2 text-xs">
                  <a
                    href={`tel:${selectedSite.ownerPhone}`}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold transition-colors"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>Call Store Phone</span>
                  </a>

                  <button
                    onClick={() => {
                      speakNotification(
                        `Central Operations Status for ${selectedSite.name}. All ${siteMetric.onlineCameras} cameras streaming. Guard status is ${siteMetric.guardStatus}.`,
                        language
                      );
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-semibold transition-colors"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Speak Audio Status</span>
                  </button>
                </div>
              </div>

              {/* 4 Health Cards for this Branch */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                  <span className="text-slate-400 block text-[11px]">Guard Night Shift</span>
                  <div className={`font-bold mt-1 ${
                    siteMetric.guardStatus === 'on_duty' ? 'text-emerald-400' : 'text-rose-400 font-mono'
                  }`}>
                    {siteMetric.guardStatus === 'on_duty' ? 'Active & Patrolling' : 'Flagged (Sleeping)'}
                  </div>
                  <span className="text-[10px] text-slate-500">12:00 AM - 05:00 AM</span>
                </div>

                <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                  <span className="text-slate-400 block text-[11px]">DVR Hard Drive Storage</span>
                  <div className="font-bold text-slate-200 mt-1 font-mono">
                    {siteMetric.dvrStorageDaysLeft} Days Remaining
                  </div>
                  <span className="text-[10px] text-emerald-400">1TB Seagate SkyHawk</span>
                </div>

                <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                  <span className="text-slate-400 block text-[11px]">Lens Clarity & Occlusion</span>
                  <div className={`font-bold mt-1 ${
                    siteMetric.lensOcclusionOk ? 'text-emerald-400' : 'text-amber-400 font-mono'
                  }`}>
                    {siteMetric.lensOcclusionOk ? 'Clear (No Obstruction)' : 'Partial Dust/Spray'}
                  </div>
                  <span className="text-[10px] text-slate-500">Auto-Tamper Check</span>
                </div>

                <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                  <span className="text-slate-400 block text-[11px]">Shop Wi-Fi / RTSP Ping</span>
                  <div className="font-bold text-indigo-300 mt-1 font-mono">
                    {siteMetric.networkLatencyMs} ms
                  </div>
                  <span className="text-[10px] text-slate-500">Sub-stream 4 FPS</span>
                </div>
              </div>

              {/* Branch Active Incidents Table */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-200">Recent Incidents at this Branch</span>
                  <span className="text-slate-500 font-mono text-[11px]">
                    {siteAlerts.length} recorded incidents
                  </span>
                </div>

                {siteAlerts.length > 0 ? (
                  <div className="space-y-2">
                    {siteAlerts.map((alt) => (
                      <div
                        key={alt.id}
                        className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg bg-rose-600/20 border border-rose-500/40 text-rose-400 flex items-center justify-center shrink-0">
                            <ShieldAlert className="w-4 h-4" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-slate-200 uppercase tracking-wide">
                                {alt.incidentType.replace(/_/g, ' ')}
                              </span>
                              <span className="px-1.5 py-0.2 rounded text-[10px] font-mono bg-rose-950 text-rose-300 border border-rose-800 font-bold">
                                {alt.severity.toUpperCase()}
                              </span>
                            </div>
                            <p className="text-slate-400 text-[11px] mt-0.5">{alt.summary}</p>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="font-mono text-slate-400 text-[11px]">{alt.timestamp}</div>
                          <span className={`text-[10px] font-mono font-bold ${
                            alt.status === 'new' ? 'text-rose-400' : 'text-emerald-400'
                          }`}>
                            {alt.status.toUpperCase()}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-6 text-center bg-slate-950 rounded-xl border border-slate-800 text-slate-400 text-xs">
                    <ShieldCheck className="w-8 h-8 text-emerald-400 mx-auto mb-2 opacity-80" />
                    <span>No active security threats logged at this branch. Everything is safe.</span>
                  </div>
                )}
              </div>

            </div>
          ) : (
            <div className="p-8 text-center text-slate-500 bg-slate-900 border border-slate-800 rounded-2xl">
              Select a branch site to view live central telemetry.
            </div>
          )}
        </div>

      </div>

    </div>
  );
};
