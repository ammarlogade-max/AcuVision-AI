import { 
  Alert, Camera, SecurityRule, CustomerSite, InstallerLead, 
  ActivationCode, AuditLog, NotificationSetting 
} from '../types/index.ts';

export const API_ORIGIN = (((import.meta as any).env?.VITE_API_BASE_URL as string) || '').replace(/\/+$/, '');
const API_BASE = '/api';

export function apiUrl(path: string): string {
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
  return API_ORIGIN ? `${API_ORIGIN}${normalized}` : normalized;
}

export function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const token = typeof window !== 'undefined' ? localStorage.getItem('acuvision_token') : null;
  const headers = new Headers(init.headers || {});
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  return fetch(apiUrl(path), { ...init, headers });
}

export async function loginUser(email: string, password?: string) {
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

export async function getMe(token?: string) {
  const headers: Record<string, string> = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await apiFetch(`${API_BASE}/auth/me`, { headers });
  if (!res.ok) throw new Error('Failed to fetch user session');
  return res.json();
}

// --- Alerts ---
export async function apiFetchAlerts(siteId?: string): Promise<Alert[]> {
  const url = siteId ? `${API_BASE}/alerts?siteId=${siteId}` : `${API_BASE}/alerts`;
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
  if (!res.ok) throw new Error('Failed to generate legal evidence');
  return res.json();
}

// --- Cameras ---
export async function apiFetchCameras(siteId?: string): Promise<Camera[]> {
  const url = siteId ? `${API_BASE}/cameras?siteId=${siteId}` : `${API_BASE}/cameras`;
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
  if (!res.ok) throw new Error('Failed to save camera');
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
