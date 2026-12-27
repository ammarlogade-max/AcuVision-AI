import { Alert, Camera, SecurityRule, CustomerSite, InstallerLead, ActivationCode, AuditLog, NotificationSetting } from '../types/index.ts';

// Clean initial state: zero dummy/mock cameras - ready for real camera pairing
export const INITIAL_CAMERAS: Camera[] = [];

// Clean initial state: zero dummy/mock alerts - real anomaly detections populate here live
export const INITIAL_ALERTS: Alert[] = [];

// Standard production security rules active for real camera streams
export const INITIAL_RULES: SecurityRule[] = [
  {
    id: 'rule-01',
    name: 'Person at Night Curfew (12 AM - 5 AM)',
    incidentType: 'late_night_arrival',
    enabled: true,
    cameraIds: [],
    activeHours: { start: '00:00', end: '05:00', allDay: false },
    sensitivity: 85,
    cooldownSeconds: 120,
    alertChannels: { webPush: true, soundChime: true, email: true }
  },
  {
    id: 'rule-02',
    name: 'Restricted Zone Polygon Intrusion',
    incidentType: 'perimeter_intrusion',
    enabled: true,
    cameraIds: [],
    activeHours: { start: '00:00', end: '23:59', allDay: true },
    sensitivity: 90,
    cooldownSeconds: 60,
    alertChannels: { webPush: true, soundChime: true, email: true }
  },
  {
    id: 'rule-03',
    name: 'Loitering in Monitored Zone (> 15s)',
    incidentType: 'loitering',
    enabled: true,
    cameraIds: [],
    activeHours: { start: '22:00', end: '06:00', allDay: false },
    sensitivity: 75,
    cooldownSeconds: 120,
    alertChannels: { webPush: true, soundChime: true, email: false }
  },
  {
    id: 'rule-04',
    name: 'Camera Signal Loss & Tamper Detection',
    incidentType: 'camera_tamper',
    enabled: true,
    cameraIds: [],
    activeHours: { start: '00:00', end: '23:59', allDay: true },
    sensitivity: 95,
    cooldownSeconds: 300,
    alertChannels: { webPush: true, soundChime: true, email: true }
  }
];

export const INITIAL_SITES: CustomerSite[] = [
  {
    id: 'site-01',
    name: 'My Store / Facility CCTV',
    ownerName: 'Site Owner',
    ownerPhone: '+91 98000 00000',
    ownerEmail: 'owner@acuvision.ai',
    address: 'Main Facility',
    city: 'Mumbai',
    cameraCount: 0,
    planName: 'Real-time AI Security',
    monthlyFee: 1199,
    installerId: 'inst-01',
    installerName: 'Direct Registration',
    activationCode: 'ACU-SIT-0001-DIR',
    lastAgentHeartbeat: 'Awaiting first camera connection',
    status: 'active',
    createdAt: new Date().toISOString().slice(0, 10),
    agentVersion: '1.0.0',
    falseAlarmRate: 0.0
  }
];

export const INITIAL_LEADS: InstallerLead[] = [];

export const INITIAL_CODES: ActivationCode[] = [];

export const INITIAL_AUDIT_LOGS: AuditLog[] = [];

export const INITIAL_NOTIFICATIONS: NotificationSetting = {
  webPushEnabled: true,
  soundAlertsEnabled: true,
  chimeSound: 'siren',
  criticalOnlyPush: false,
  quietHoursEnabled: false,
  quietHoursStart: '23:00',
  quietHoursEnd: '06:00',
  recipientEmail: 'owner@acuvision.ai'
};
