import {
  Alert,
  Camera,
  SecurityRule,
  CustomerSite,
  InstallerLead,
  ActivationCode,
  AuditLog,
  NotificationSetting,
} from '../types/index.ts';

export const API_ORIGIN = (((import.meta as any).env?.VITE_API_BASE_URL as string) || '').replace(/\/+$/, '');
const API_BASE = '/api';

export function getAuthToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('acuvision_token');
}

export function apiUrl(path: string, includeAuthToken = false): string {
  if (!path) return API_ORIGIN || '';
  if (
    path.startsWith('http://') ||
    path.startsWith('https://') ||
    path.startsWith('data:') ||
    path.startsWith('blob:')
  ) {
    return path;
  }
  const normalized = path.startsWith('/') ? path : `/${path}`;
  let full = API_ORIGIN ? `${API_ORIGIN}${normalized}` : normalized;

  if (includeAuthToken && normalized.startsWith('/api/')) {
    const token = getAuthToken();
    if (token) {
      const sep = full.includes('?') ? '&' : '?';
      full = `${full}${sep}token=${encodeURIComponent(token)}`;
    }
  }
  return full;
}

export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const token = getAuthToken();
  const headers = new Headers(init.headers || {});
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  return fetch(apiUrl(path), { ...init, headers });
}

export async function loginUser(email: string, password: string) {
  const res = await apiFetch(`${API_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Login failed' }));
    throw new Error(err.error || 'Authentication error');
  }
  return res.json();
}

export async function registerUser(name: string, email: string, password: string) {
  const res = await apiFetch(`${API_BASE}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, email, password }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Registration failed' }));
    throw new Error(err.error || 'Registration error');
  }
  return res.json();
}

export async function getMe(token?: string) {
  const headers: Record<string, string> = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await apiFetch(`${API_BASE}/auth/me`, { headers });
  if (!res.ok) throw new Error('Session expired');
  return res.json();
}

// --- Alerts ---
export async function apiFetchAlerts(siteId?: string): Promise<Alert[]> {
  const url = siteId ? `${API_BASE}/alerts?siteId=${encodeURIComponent(siteId)}` : `${API_BASE}/alerts`;
  const res = await apiFetch(url);
  if (!res.ok) throw new Error('Failed to load alerts');
  return res.json();
}

export async function apiCreateAlert(alert: Partial<Alert>): Promise<Alert> {
  const res = await apiFetch(`${API_BASE}/alerts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(alert),
  });
  if (!res.ok) throw new Error('Failed to create alert');
  return res.json();
}

export async function apiTriageAlert(
  alertId: string,
  status: Alert['status'],
  notes?: string,
  reviewerName?: string
): Promise<{ alert: Alert; tunedRule?: SecurityRule }> {
  const res = await apiFetch(`${API_BASE}/alerts/${alertId}/triage`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status, notes, reviewerName }),
  });
  if (!res.ok) throw new Error('Failed to triage alert');
  return res.json();
}

export async function apiGetAlertEvidence(alertId: string) {
  const res = await apiFetch(`${API_BASE}/alerts/${alertId}/evidence`);
  if (!res.ok) throw new Error('Failed to generate evidence hash');
  return res.json();
}

// --- Cameras ---
export async function apiFetchCameras(siteId?: string): Promise<Camera[]> {
  const url = siteId ? `${API_BASE}/cameras?siteId=${encodeURIComponent(siteId)}` : `${API_BASE}/cameras`;
  const res = await apiFetch(url);
  if (!res.ok) throw new Error('Failed to load cameras');
  return res.json();
}

export async function apiCreateCamera(camera: Camera): Promise<Camera> {
  const res = await apiFetch(`${API_BASE}/cameras`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(camera),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Failed to save camera' }));
    throw new Error(err.error || 'Failed to save camera');
  }
  return res.json();
}

export async function apiUpdateCamera(id: string, updates: Partial<Camera>): Promise<Camera> {
  const res = await apiFetch(`${API_BASE}/cameras/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(updates),
  });
  if (!res.ok) throw new Error('Failed to update camera');
  return res.json();
}

export async function apiSaveCameraZone(id: string, zonePoints: Array<{ x: number; y: number }>) {
  const res = await apiFetch(`${API_BASE}/cameras/${id}/zone`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ zone_points: zonePoints }),
  });
  if (!res.ok) throw new Error('Failed to save restricted zone');
  return res.json();
}

export async function apiDeleteCamera(id: string): Promise<boolean> {
  const res = await apiFetch(`${API_BASE}/cameras/${id}`, { method: 'DELETE' });
  return res.ok;
}

export async function apiTestCameraRtsp(id: string, rtspUrl?: string) {
  const res = await apiFetch(`${API_BASE}/cameras/${id}/test-rtsp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rtspUrl }),
  });
  return res.json();
}

// --- Rules ---
export async function apiFetchRules(): Promise<SecurityRule[]> {
  const res = await apiFetch(`${API_BASE}/rules`);
  if (!res.ok) throw new Error('Failed to load rules');
  return res.json();
}

export async function apiUpdateRule(id: string, updates: Partial<SecurityRule>): Promise<SecurityRule> {
  const res = await apiFetch(`${API_BASE}/rules/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(updates),
  });
  if (!res.ok) throw new Error('Failed to update rule');
  return res.json();
}

// --- Sites & Leads ---
export async function apiFetchSites(): Promise<CustomerSite[]> {
  const res = await apiFetch(`${API_BASE}/sites`);
  if (!res.ok) throw new Error('Failed to load sites');
  return res.json();
}

export async function apiUpdateSite(id: string, updates: Partial<CustomerSite>): Promise<CustomerSite> {
  const res = await apiFetch(`${API_BASE}/sites/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(updates),
  });
  if (!res.ok) throw new Error('Failed to update site');
  return res.json();
}

export async function apiFetchLeads(): Promise<InstallerLead[]> {
  const res = await apiFetch(`${API_BASE}/leads`);
  if (!res.ok) throw new Error('Failed to load leads');
  return res.json();
}

export async function apiCreateLead(lead: Partial<InstallerLead>): Promise<InstallerLead> {
  const res = await apiFetch(`${API_BASE}/leads`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(lead),
  });
  if (!res.ok) throw new Error('Failed to submit lead');
  return res.json();
}

export async function apiUpdateLead(id: string, updates: Partial<InstallerLead>): Promise<InstallerLead> {
  const res = await apiFetch(`${API_BASE}/leads/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(updates),
  });
  if (!res.ok) throw new Error('Failed to update lead');
  return res.json();
}

// --- Activation Codes ---
export async function apiFetchActivationCodes(): Promise<ActivationCode[]> {
  const res = await apiFetch(`${API_BASE}/activation-codes`);
  if (!res.ok) throw new Error('Failed to load codes');
  return res.json();
}

export async function apiCreateActivationCode(siteId: string, maxCameras: number): Promise<ActivationCode> {
  const res = await apiFetch(`${API_BASE}/activation-codes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ siteId, maxCameras }),
  });
  if (!res.ok) throw new Error('Failed to create code');
  return res.json();
}

export async function apiRevokeActivationCode(id: string): Promise<boolean> {
  const res = await apiFetch(`${API_BASE}/activation-codes/${id}`, { method: 'DELETE' });
  return res.ok;
}

// --- Notifications, Telegram & Push ---
export async function apiFetchNotifications(): Promise<NotificationSetting> {
  const res = await apiFetch(`${API_BASE}/notifications`);
  if (!res.ok) throw new Error('Failed to load notification settings');
  return res.json();
}

export async function apiUpdateNotifications(updates: Partial<NotificationSetting>): Promise<NotificationSetting> {
  const res = await apiFetch(`${API_BASE}/notifications`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(updates),
  });
  if (!res.ok) throw new Error('Failed to save notification settings');
  return res.json();
}

export async function apiTestTelegram(botToken?: string, chatId?: string) {
  const res = await apiFetch(`${API_BASE}/notifications/test-telegram`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ botToken, chatId }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) {
    throw new Error(data.error || 'Telegram test failed');
  }
  return data;
}

export async function apiTestWebPush() {
  const res = await apiFetch(`${API_BASE}/push/test`, { method: 'POST' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Push test failed');
  return data;
}

// --- Vehicles & Suspects ---
export async function apiFetchVehicles() {
  const res = await apiFetch(`${API_BASE}/vehicles`);
  if (!res.ok) throw new Error('Failed to load vehicles');
  return res.json();
}

export async function apiCreateVehicle(veh: any) {
  const res = await apiFetch(`${API_BASE}/vehicles`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(veh),
  });
  if (!res.ok) throw new Error('Failed to save vehicle');
  return res.json();
}

export async function apiDeleteVehicle(id: string) {
  const res = await apiFetch(`${API_BASE}/vehicles/${id}`, { method: 'DELETE' });
  return res.ok;
}

export async function apiFetchSuspects() {
  const res = await apiFetch(`${API_BASE}/suspects`);
  if (!res.ok) throw new Error('Failed to load watchlist');
  return res.json();
}

export async function apiCreateSuspect(sus: any) {
  const res = await apiFetch(`${API_BASE}/suspects`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(sus),
  });
  if (!res.ok) throw new Error('Failed to save suspect');
  return res.json();
}

export async function apiDeleteSuspect(id: string) {
  const res = await apiFetch(`${API_BASE}/suspects/${id}`, { method: 'DELETE' });
  return res.ok;
}

// --- Audit & Emergency SOS ---
export async function apiFetchAuditLogs(): Promise<AuditLog[]> {
  const res = await apiFetch(`${API_BASE}/audit-logs`);
  if (!res.ok) throw new Error('Failed to load audit logs');
  return res.json();
}

export async function apiBroadcastEmergencySos(siteId: string, channels: any): Promise<any> {
  const res = await apiFetch(`${API_BASE}/sos/broadcast`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ siteId, channels }),
  });
  if (!res.ok) throw new Error('Failed to broadcast SOS');
  return res.json();
}

// --- Edge Agent Keys, LAN Discovery & AI Accuracy Metrics ---
export interface AccuracyMetricsResponse {
  totalAlerts: number;
  triagedTotal: number;
  realCount: number;
  falseAlarmCount: number;
  resolvedCount: number;
  newCount: number;
  precisionPct: number | null;
  falseAlarmRatePct: number | null;
  avgConfidencePct: number | null;
  byType: Array<{ incidentType: string; total: number; real: number; falseAlarm: number }>;
  engine?: {
    totalInferences: number;
    avgInferenceLatencyMs: number;
    lastModelUsed: string;
  };
}

export async function apiFetchAccuracyMetrics(siteId?: string): Promise<AccuracyMetricsResponse> {
  const url = siteId ? `${API_BASE}/metrics/accuracy?siteId=${encodeURIComponent(siteId)}` : `${API_BASE}/metrics/accuracy`;
  const res = await apiFetch(url);
  if (!res.ok) throw new Error('Failed to load accuracy metrics');
  return res.json();
}

export async function apiFetchDiscoveredDevices() {
  const res = await apiFetch(`${API_BASE}/connector/discovered`);
  if (!res.ok) return { devices: [] };
  return res.json();
}

export async function apiListAgentKeys() {
  const res = await apiFetch(`${API_BASE}/agent/keys`);
  if (!res.ok) throw new Error('Failed to fetch agent keys');
  return res.json();
}

export async function apiCreateAgentKey(deviceFingerprint?: string) {
  const res = await apiFetch(`${API_BASE}/agent/keys`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ deviceFingerprint: deviceFingerprint || '' }),
  });
  if (!res.ok) throw new Error('Failed to generate Edge Agent key');
  return res.json();
}

export async function apiRevokeAgentKey(id: string): Promise<boolean> {
  const res = await apiFetch(`${API_BASE}/agent/keys/${id}`, { method: 'DELETE' });
  return res.ok;
}
