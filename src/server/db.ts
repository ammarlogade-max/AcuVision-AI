import fs from 'fs';
import path from 'path';
import { 
  Alert, Camera, SecurityRule, CustomerSite, InstallerLead, 
  ActivationCode, AuditLog, NotificationSetting, UserRole 
} from '../types/index.ts';
import { 
  INITIAL_ALERTS, INITIAL_CAMERAS, INITIAL_RULES, INITIAL_SITES, 
  INITIAL_LEADS, INITIAL_CODES, INITIAL_AUDIT_LOGS, INITIAL_NOTIFICATIONS 
} from '../data/initialData.ts';

export interface UserAccount {
  id: string;
  email: string;
  password: string; // Plain/hashed for demo verification
  name: string;
  role: UserRole;
  siteId?: string;
  phone?: string;
  createdAt: string;
}

export interface VehicleRecord {
  id: string;
  plateNumber: string;
  vehicleType: 'car' | 'truck' | 'motorcycle' | 'van';
  status: 'whitelisted' | 'blacklisted' | 'guest';
  timestamp: string;
  confidence: number;
  location: string;
  notes: string;
  snapshotUrl: string;
  siteId: string;
}

export interface SuspectRecord {
  id: string;
  alias: string;
  riskLevel: 'watch' | 'high' | 'critical';
  disguiseType: string;
  pastIncidentsCount: number;
  totalLossAmount: string;
  lastSeenDate: string;
  lastSeenCamera: string;
  notes: string;
  snapshotUrl: string;
  siteId: string;
}

export interface DatabaseSchema {
  users: UserAccount[];
  sites: CustomerSite[];
  cameras: Camera[];
  alerts: Alert[];
  rules: SecurityRule[];
  leads: InstallerLead[];
  activationCodes: ActivationCode[];
  auditLogs: AuditLog[];
  notifications: NotificationSetting;
  vehicles: VehicleRecord[];
  suspects: SuspectRecord[];
  agentHeartbeats: Record<string, { lastSeen: string; cpu: number; fps: number; online: boolean; fingerprint: string }>;
}

export const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), 'data'));
const DB_FILE = path.resolve(DATA_DIR, 'acuvision-store.json');

const INITIAL_USERS: UserAccount[] = [
  {
    id: 'user-admin',
    email: 'admin@acuvision.ai',
    password: 'adminPassword2026',
    name: 'Ammar Logade (System Owner)',
    role: 'super_admin',
    phone: '+91 98201 00000',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'user-installer',
    email: 'installer@acuvision.ai',
    password: 'installerPass2026',
    name: 'Vikram Singh (Certified Installer)',
    role: 'installer',
    phone: '+91 98401 22910',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'user-customer',
    email: 'ramesh@sharma-electronics.com',
    password: 'customerPass2026',
    name: 'Ramesh Sharma (Shop Owner)',
    role: 'customer',
    siteId: 'site-01',
    phone: '+91 98201 44821',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'user-viewer',
    email: 'pooja@gmail.com',
    password: 'viewerPass2026',
    name: 'Pooja Sharma (Family / Store Staff)',
    role: 'viewer',
    siteId: 'site-01',
    phone: '+91 98201 44822',
    createdAt: new Date().toISOString(),
  },
];

const INITIAL_VEHICLES: VehicleRecord[] = [];

const INITIAL_SUSPECTS: SuspectRecord[] = [];

class PersistentDatabase {
  private data: DatabaseSchema;

  constructor() {
    this.data = this.loadData();
  }

  private loadData(): DatabaseSchema {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }

      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf-8');
        const parsed = JSON.parse(raw);
        return {
          users: parsed.users || INITIAL_USERS,
          sites: parsed.sites || INITIAL_SITES,
          cameras: parsed.cameras || INITIAL_CAMERAS,
          alerts: parsed.alerts || INITIAL_ALERTS,
          rules: parsed.rules || INITIAL_RULES,
          leads: parsed.leads || INITIAL_LEADS,
          activationCodes: parsed.activationCodes || INITIAL_CODES,
          auditLogs: parsed.auditLogs || INITIAL_AUDIT_LOGS,
          notifications: parsed.notifications || INITIAL_NOTIFICATIONS,
          vehicles: parsed.vehicles || INITIAL_VEHICLES,
          suspects: parsed.suspects || INITIAL_SUSPECTS,
          agentHeartbeats: parsed.agentHeartbeats || {},
        };
      }
    } catch (err) {
      console.error('Failed to load database file, falling back to initial data:', err);
    }

    const defaultState: DatabaseSchema = {
      users: INITIAL_USERS,
      sites: INITIAL_SITES,
      cameras: INITIAL_CAMERAS,
      alerts: INITIAL_ALERTS,
      rules: INITIAL_RULES,
      leads: INITIAL_LEADS,
      activationCodes: INITIAL_CODES,
      auditLogs: INITIAL_AUDIT_LOGS,
      notifications: INITIAL_NOTIFICATIONS,
      vehicles: INITIAL_VEHICLES,
      suspects: INITIAL_SUSPECTS,
      agentHeartbeats: {},
    };

    this.persist(defaultState);
    return defaultState;
  }

  private persist(dataToSave: DatabaseSchema) {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(DB_FILE, JSON.stringify(dataToSave, null, 2), 'utf-8');
    } catch (err) {
      console.error('Error persisting database file:', err);
    }
  }

  // --- Users & Authentication ---
  findUserByEmail(email: string): UserAccount | undefined {
    return this.data.users.find((u) => u.email.toLowerCase() === email.toLowerCase());
  }

  findUserById(id: string): UserAccount | undefined {
    return this.data.users.find((u) => u.id === id);
  }

  // --- Alerts ---
  getAlerts(siteId?: string): Alert[] {
    if (siteId) {
      return this.data.alerts.filter((a) => a.siteId === siteId);
    }
    return this.data.alerts;
  }

  createAlert(alert: Alert): Alert {
    this.data.alerts.unshift(alert);
    this.persist(this.data);
    return alert;
  }

  triageAlert(alertId: string, status: Alert['status'], reviewNotes?: string, reviewerName: string = 'Store Owner'): { alert: Alert; tunedRule?: SecurityRule } {
    const alertIndex = this.data.alerts.findIndex((a) => a.id === alertId);
    if (alertIndex === -1) {
      throw new Error(`Alert not found: ${alertId}`);
    }

    const alert = this.data.alerts[alertIndex];
    alert.status = status;
    alert.reviewedBy = reviewerName;
    alert.reviewedAt = new Date().toISOString();
    if (reviewNotes) alert.reviewNotes = reviewNotes;

    // SRS Sensitivity Feedback Tuning Loop
    let tunedRule: SecurityRule | undefined;
    const matchingRule = this.data.rules.find((r) => r.incidentType === alert.incidentType);
    
    if (matchingRule) {
      if (status === 'false_alarm') {
        // Customer feedback: false alarm -> decrease sensitivity by 5% and increase cooldown
        matchingRule.sensitivity = Math.max(10, matchingRule.sensitivity - 5);
        matchingRule.cooldownSeconds = Math.min(300, matchingRule.cooldownSeconds + 15);
        tunedRule = matchingRule;
      } else if (status === 'real') {
        // Customer feedback: real alarm verified -> enforce strict monitoring
        matchingRule.sensitivity = Math.min(100, matchingRule.sensitivity + 2);
        tunedRule = matchingRule;
      }
    }

    this.persist(this.data);
    return { alert, tunedRule };
  }

  // --- Cameras ---
  getCameras(siteId?: string): Camera[] {
    if (siteId) {
      return this.data.cameras.filter((c) => c.siteId === siteId);
    }
    return this.data.cameras;
  }

  createCamera(cam: Camera): Camera {
    this.data.cameras.push(cam);
    this.persist(this.data);
    return cam;
  }

  updateCamera(id: string, updates: Partial<Camera>): Camera {
    const idx = this.data.cameras.findIndex((c) => c.id === id);
    if (idx === -1) throw new Error(`Camera not found: ${id}`);
    this.data.cameras[idx] = { ...this.data.cameras[idx], ...updates };
    this.persist(this.data);
    return this.data.cameras[idx];
  }

  deleteCamera(id: string): boolean {
    const initialLen = this.data.cameras.length;
    this.data.cameras = this.data.cameras.filter((c) => c.id !== id);
    if (this.data.cameras.length !== initialLen) {
      this.persist(this.data);
      return true;
    }
    return false;
  }

  // --- Rules ---
  getRules(): SecurityRule[] {
    return this.data.rules;
  }

  createRule(rule: SecurityRule): SecurityRule {
    this.data.rules.push(rule);
    this.persist(this.data);
    return rule;
  }

  updateRule(id: string, updates: Partial<SecurityRule>): SecurityRule {
    const idx = this.data.rules.findIndex((r) => r.id === id);
    if (idx === -1) throw new Error(`Rule not found: ${id}`);
    this.data.rules[idx] = { ...this.data.rules[idx], ...updates };
    this.persist(this.data);
    return this.data.rules[idx];
  }

  // --- Sites ---
  getSites(): CustomerSite[] {
    return this.data.sites;
  }

  updateSite(id: string, updates: Partial<CustomerSite>): CustomerSite {
    const idx = this.data.sites.findIndex((s) => s.id === id);
    if (idx === -1) throw new Error(`Site not found: ${id}`);
    this.data.sites[idx] = { ...this.data.sites[idx], ...updates };
    this.persist(this.data);
    return this.data.sites[idx];
  }

  // --- Leads & Activation Codes ---
  getLeads(): InstallerLead[] {
    return this.data.leads;
  }

  createLead(lead: InstallerLead): InstallerLead {
    this.data.leads.unshift(lead);
    this.persist(this.data);
    return lead;
  }

  updateLead(id: string, updates: Partial<InstallerLead>): InstallerLead {
    const idx = this.data.leads.findIndex((l) => l.id === id);
    if (idx === -1) throw new Error(`Lead not found: ${id}`);
    this.data.leads[idx] = { ...this.data.leads[idx], ...updates };
    this.persist(this.data);
    return this.data.leads[idx];
  }

  getActivationCodes(): ActivationCode[] {
    return this.data.activationCodes;
  }

  createActivationCode(code: ActivationCode): ActivationCode {
    this.data.activationCodes.unshift(code);
    this.persist(this.data);
    return code;
  }

  revokeActivationCode(id: string): boolean {
    const code = this.data.activationCodes.find((c) => c.id === id);
    if (code) {
      code.status = 'revoked';
      this.persist(this.data);
      return true;
    }
    return false;
  }

  verifyActivationCode(codeStr: string, hardwareFingerprint: string): { valid: boolean; site?: CustomerSite; error?: string } {
    const code = this.data.activationCodes.find((c) => c.code === codeStr);
    if (!code) {
      return { valid: false, error: 'Invalid activation code' };
    }
    if (code.status === 'revoked' || code.status === 'expired') {
      return { valid: false, error: `Activation code is ${code.status}` };
    }
    if (code.deviceFingerprint && code.deviceFingerprint !== hardwareFingerprint) {
      return { valid: false, error: 'Device hardware fingerprint mismatch' };
    }

    // Bind fingerprint on first run
    if (!code.deviceFingerprint) {
      code.deviceFingerprint = hardwareFingerprint;
      code.status = 'activated';
    }

    const site = this.data.sites.find((s) => s.id === code.siteId) || this.data.sites[0];
    this.persist(this.data);
    return { valid: true, site };
  }

  // --- Edge Agent Heartbeat & Telemetry ---
  recordAgentHeartbeat(siteId: string, fingerprint: string, cpu: number, fps: number): boolean {
    this.data.agentHeartbeats[siteId] = {
      lastSeen: new Date().toISOString(),
      cpu,
      fps,
      online: true,
      fingerprint,
    };
    this.persist(this.data);
    return true;
  }

  getAgentHeartbeat(siteId: string) {
    return this.data.agentHeartbeats[siteId];
  }

  // --- Vehicles (ANPR) ---
  getVehicles(siteId?: string): VehicleRecord[] {
    if (siteId) {
      return this.data.vehicles.filter((v) => v.siteId === siteId);
    }
    return this.data.vehicles;
  }

  createVehicle(veh: VehicleRecord): VehicleRecord {
    this.data.vehicles.unshift(veh);
    this.persist(this.data);
    return veh;
  }

  // --- Suspect Watchlist ---
  getSuspects(siteId?: string): SuspectRecord[] {
    if (siteId) {
      return this.data.suspects.filter((s) => s.siteId === siteId);
    }
    return this.data.suspects;
  }

  createSuspect(suspect: SuspectRecord): SuspectRecord {
    this.data.suspects.unshift(suspect);
    this.persist(this.data);
    return suspect;
  }

  // --- Audit Logs ---
  getAuditLogs(): AuditLog[] {
    return this.data.auditLogs;
  }

  createAuditLog(log: AuditLog): AuditLog {
    this.data.auditLogs.unshift(log);
    this.persist(this.data);
    return log;
  }

  // --- Notifications ---
  getNotifications(): NotificationSetting {
    return this.data.notifications;
  }

  updateNotifications(updates: Partial<NotificationSetting>): NotificationSetting {
    this.data.notifications = { ...this.data.notifications, ...updates };
    this.persist(this.data);
    return this.data.notifications;
  }
}

export const db = new PersistentDatabase();
