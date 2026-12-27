import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  Alert,
  Camera,
  SecurityRule,
  CustomerSite,
  InstallerLead,
  ActivationCode,
  AuditLog,
  NotificationSetting,
  UserRole,
} from '../types/index.ts';
import {
  INITIAL_ALERTS,
  INITIAL_CAMERAS,
  INITIAL_RULES,
  INITIAL_SITES,
  INITIAL_LEADS,
  INITIAL_CODES,
  INITIAL_AUDIT_LOGS,
  INITIAL_NOTIFICATIONS,
} from '../data/initialData.ts';
import { hashPassword } from './security.ts';
import { PushSubscriptionRecord } from './notifications.ts';

export interface UserAccount {
  id: string;
  email: string;
  password: string; // scrypt salted hash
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
  pushSubscriptions: PushSubscriptionRecord[];
  vehicles: VehicleRecord[];
  suspects: SuspectRecord[];
  agentHeartbeats: Record<
    string,
    { lastSeen: string; cpu: number; fps: number; online: boolean; fingerprint: string }
  >;
}

export const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), 'data'));
const SNAPSHOTS_DIR = path.join(DATA_DIR, 'snapshots');
const DB_FILE = path.resolve(DATA_DIR, 'acuvision-store.json');

function buildInitialUsers(): UserAccount[] {
  const adminPass = process.env.DEFAULT_ADMIN_PASSWORD || 'adminPassword2026';
  const installerPass = process.env.DEFAULT_INSTALLER_PASSWORD || 'installerPass2026';
  const customerPass = process.env.DEFAULT_CUSTOMER_PASSWORD || 'customerPass2026';
  const viewerPass = process.env.DEFAULT_VIEWER_PASSWORD || 'viewerPass2026';

  return [
    {
      id: 'user-admin',
      email: 'admin@acuvision.ai',
      password: hashPassword(adminPass),
      name: 'System Owner (Admin)',
      role: 'super_admin',
      phone: '+91 98201 00000',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'user-installer',
      email: 'installer@acuvision.ai',
      password: hashPassword(installerPass),
      name: 'Certified Installer',
      role: 'installer',
      phone: '+91 98401 22910',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'user-customer',
      email: 'ramesh@sharma-electronics.com',
      password: hashPassword(customerPass),
      name: 'Store Owner',
      role: 'customer',
      siteId: 'site-01',
      phone: '+91 98201 44821',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'user-viewer',
      email: 'pooja@gmail.com',
      password: hashPassword(viewerPass),
      name: 'Store Staff (Viewer)',
      role: 'viewer',
      siteId: 'site-01',
      phone: '+91 98201 44822',
      createdAt: new Date().toISOString(),
    },
  ];
}

class PersistentDatabase {
  private data: DatabaseSchema;

  constructor() {
    this.data = this.loadData();
    this.pruneOldSnapshots();
  }

  private loadData(): DatabaseSchema {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      if (!fs.existsSync(SNAPSHOTS_DIR)) {
        fs.mkdirSync(SNAPSHOTS_DIR, { recursive: true });
      }

      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf-8');
        const parsed = JSON.parse(raw);
        const users: UserAccount[] = (parsed.users || buildInitialUsers()).map((u: UserAccount) => ({
          ...u,
          // Transparently upgrade any legacy plaintext passwords on load
          password: u.password?.startsWith('scrypt$') ? u.password : hashPassword(u.password || crypto.randomBytes(12).toString('hex')),
        }));

        return {
          users,
          sites: parsed.sites || INITIAL_SITES,
          cameras: parsed.cameras || INITIAL_CAMERAS,
          alerts: parsed.alerts || INITIAL_ALERTS,
          rules: parsed.rules || INITIAL_RULES,
          leads: parsed.leads || INITIAL_LEADS,
          activationCodes: parsed.activationCodes || INITIAL_CODES,
          auditLogs: parsed.auditLogs || INITIAL_AUDIT_LOGS,
          notifications: parsed.notifications || INITIAL_NOTIFICATIONS,
          pushSubscriptions: parsed.pushSubscriptions || [],
          vehicles: parsed.vehicles || [],
          suspects: parsed.suspects || [],
          agentHeartbeats: parsed.agentHeartbeats || {},
        };
      }
    } catch (err) {
      console.error('Failed to load database file, falling back to initial data:', err);
    }

    const defaultState: DatabaseSchema = {
      users: buildInitialUsers(),
      sites: INITIAL_SITES,
      cameras: INITIAL_CAMERAS,
      alerts: INITIAL_ALERTS,
      rules: INITIAL_RULES,
      leads: INITIAL_LEADS,
      activationCodes: INITIAL_CODES,
      auditLogs: INITIAL_AUDIT_LOGS,
      notifications: INITIAL_NOTIFICATIONS,
      pushSubscriptions: [],
      vehicles: [],
      suspects: [],
      agentHeartbeats: {},
    };

    this.persist(defaultState);
    return defaultState;
  }

  /**
   * Atomic JSON write (temp file + rename) to prevent corruption on crash/restart.
   */
  private persist(dataToSave: DatabaseSchema) {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const tmpFile = `${DB_FILE}.${process.pid}.tmp`;
      fs.writeFileSync(tmpFile, JSON.stringify(dataToSave, null, 2), 'utf-8');
      fs.renameSync(tmpFile, DB_FILE);
    } catch (err) {
      console.error('Error persisting database file:', err);
    }
  }

  /**
   * Offloads inline base64 data URI snapshots to disk files so JSON store stays tiny.
   */
  public saveSnapshotToDisk(alertId: string, base64OrDataUri: string): string {
    if (!base64OrDataUri) return '';
    if (base64OrDataUri.startsWith('/api/snapshots/') || base64OrDataUri.startsWith('https://')) {
      return base64OrDataUri;
    }
    const match = base64OrDataUri.match(/^data:image\/(jpeg|jpg|png|webp);base64,(.+)$/i);
    const rawB64 = match ? match[2] : base64OrDataUri;
    const ext = match?.[1]?.toLowerCase() === 'png' ? 'png' : 'jpg';
    try {
      if (!fs.existsSync(SNAPSHOTS_DIR)) fs.mkdirSync(SNAPSHOTS_DIR, { recursive: true });
      const fileName = `snap_${alertId.replace(/[^a-zA-Z0-9_-]/g, '')}.${ext}`;
      fs.writeFileSync(path.join(SNAPSHOTS_DIR, fileName), Buffer.from(rawB64, 'base64'));
      return `/api/snapshots/${fileName}`;
    } catch {
      return '';
    }
  }

  public pruneOldSnapshots(maxAgeDays = 7): void {
    try {
      if (!fs.existsSync(SNAPSHOTS_DIR)) return;
      const cutoff = Date.now() - maxAgeDays * 24 * 60 * 60 * 1000;
      for (const file of fs.readdirSync(SNAPSHOTS_DIR)) {
        const full = path.join(SNAPSHOTS_DIR, file);
        const stat = fs.statSync(full);
        if (stat.isFile() && stat.mtimeMs < cutoff) {
          fs.unlinkSync(full);
        }
      }
    } catch {
      // ignore cleanup failures
    }
  }

  // --- Users & Authentication ---
  findUserByEmail(email: string): UserAccount | undefined {
    return this.data.users.find((u) => u.email.toLowerCase() === email.toLowerCase());
  }

  findUserById(id: string): UserAccount | undefined {
    return this.data.users.find((u) => u.id === id);
  }

  createUser(user: Omit<UserAccount, 'createdAt'>): UserAccount {
    const created: UserAccount = { ...user, createdAt: new Date().toISOString() };
    this.data.users.push(created);
    this.persist(this.data);
    return created;
  }

  // --- Alerts ---
  getAlerts(siteId?: string): Alert[] {
    if (siteId) {
      return this.data.alerts.filter((a) => a.siteId === siteId);
    }
    return this.data.alerts;
  }

  createAlert(alert: Alert): Alert {
    const cleanSnapshot =
      alert.snapshotUrl && alert.snapshotUrl.startsWith('data:image/')
        ? this.saveSnapshotToDisk(alert.id, alert.snapshotUrl)
        : alert.snapshotUrl;
    const saved: Alert = { ...alert, snapshotUrl: cleanSnapshot || '' };
    this.data.alerts.unshift(saved);
    if (this.data.alerts.length > 500) {
      this.data.alerts.length = 500;
    }
    this.persist(this.data);
    return saved;
  }

  triageAlert(
    alertId: string,
    status: Alert['status'],
    reviewNotes?: string,
    reviewerName: string = 'Store Owner'
  ): { alert: Alert; tunedRule?: SecurityRule } {
    const alertIndex = this.data.alerts.findIndex((a) => a.id === alertId);
    if (alertIndex === -1) {
      throw new Error(`Alert not found: ${alertId}`);
    }

    const alert = this.data.alerts[alertIndex];
    alert.status = status;
    alert.reviewedBy = reviewerName;
    alert.reviewedAt = new Date().toISOString();
    if (reviewNotes !== undefined) alert.reviewNotes = reviewNotes;

    let tunedRule: SecurityRule | undefined;
    const matchingRule = this.data.rules.find(
      (r) => r.incidentType === alert.incidentType
    );

    if (matchingRule) {
      if (status === 'false_alarm') {
        matchingRule.sensitivity = Math.max(10, matchingRule.sensitivity - 5);
        matchingRule.cooldownSeconds = Math.min(300, matchingRule.cooldownSeconds + 15);
        tunedRule = matchingRule;
      } else if (status === 'real') {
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

  verifyActivationCode(
    codeStr: string,
    hardwareFingerprint: string
  ): { valid: boolean; site?: CustomerSite; error?: string } {
    if (!codeStr) {
      return { valid: false, error: 'Activation code is required' };
    }
    // Also match site default activation code for streamlined initial setup
    const siteMatch = this.data.sites.find((s) => s.activationCode === codeStr);
    const code = this.data.activationCodes.find((c) => c.code === codeStr);

    if (!code && !siteMatch) {
      return { valid: false, error: 'Invalid activation code' };
    }
    if (code) {
      if (code.status === 'revoked' || code.status === 'expired') {
        return { valid: false, error: `Activation code is ${code.status}` };
      }
      if (code.deviceFingerprint && code.deviceFingerprint !== hardwareFingerprint) {
        return { valid: false, error: 'Device hardware fingerprint mismatch' };
      }
      if (!code.deviceFingerprint) {
        code.deviceFingerprint = hardwareFingerprint;
        code.status = 'activated';
        code.activatedAt = new Date().toISOString();
      }
      const site = this.data.sites.find((s) => s.id === code.siteId) || this.data.sites[0];
      this.persist(this.data);
      return { valid: true, site };
    }

    if (siteMatch) {
      if (siteMatch.status === 'suspended') {
        return { valid: false, error: 'Site subscription is suspended' };
      }
      return { valid: true, site: siteMatch };
    }

    return { valid: false, error: 'Activation verification failed' };
  }

  // --- Edge Agent Heartbeat & Telemetry ---
  recordAgentHeartbeat(siteId: string, fingerprint: string, cpu: number, fps: number): boolean {
    const nowIso = new Date().toISOString();
    this.data.agentHeartbeats[siteId] = {
      lastSeen: nowIso,
      cpu,
      fps,
      online: true,
      fingerprint,
    };
    const site = this.data.sites.find((s) => s.id === siteId);
    if (site) {
      site.lastAgentHeartbeat = 'Just now';
      site.deviceFingerprint = fingerprint;
    }
    this.persist(this.data);
    return true;
  }

  getAgentHeartbeat(siteId: string) {
    return this.data.agentHeartbeats[siteId];
  }

  // --- Push Subscriptions ---
  getPushSubscriptions(siteId?: string): PushSubscriptionRecord[] {
    if (siteId) {
      return this.data.pushSubscriptions.filter((s) => s.siteId === siteId);
    }
    return this.data.pushSubscriptions;
  }

  upsertPushSubscription(sub: PushSubscriptionRecord): PushSubscriptionRecord {
    const idx = this.data.pushSubscriptions.findIndex((s) => s.endpoint === sub.endpoint);
    if (idx >= 0) {
      this.data.pushSubscriptions[idx] = sub;
    } else {
      this.data.pushSubscriptions.push(sub);
    }
    this.persist(this.data);
    return sub;
  }

  deletePushSubscription(endpoint: string): void {
    this.data.pushSubscriptions = this.data.pushSubscriptions.filter((s) => s.endpoint !== endpoint);
    this.persist(this.data);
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

  deleteVehicle(id: string): boolean {
    const prev = this.data.vehicles.length;
    this.data.vehicles = this.data.vehicles.filter((v) => v.id !== id);
    if (this.data.vehicles.length !== prev) {
      this.persist(this.data);
      return true;
    }
    return false;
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

  deleteSuspect(id: string): boolean {
    const prev = this.data.suspects.length;
    this.data.suspects = this.data.suspects.filter((s) => s.id !== id);
    if (this.data.suspects.length !== prev) {
      this.persist(this.data);
      return true;
    }
    return false;
  }

  // --- Audit Logs ---
  getAuditLogs(): AuditLog[] {
    return this.data.auditLogs;
  }

  createAuditLog(log: AuditLog): AuditLog {
    this.data.auditLogs.unshift(log);
    if (this.data.auditLogs.length > 500) {
      this.data.auditLogs.length = 500;
    }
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
