import crypto from 'crypto';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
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
import { db, NvrVaultRecord, SuspectRecord, UserAccount, VehicleRecord } from './db.ts';
import { INITIAL_NOTIFICATIONS } from '../data/initialData.ts';
import { PushSubscriptionRecord } from './notifications.ts';
import {
  decryptRtspUrlIfNeeded,
  decryptSecret,
  encryptRtspUrlIfNeeded,
  encryptSecret,
  generateAgentApiKey,
  hashAgentApiKey,
  hashPassword,
  verifyPassword,
} from './security.ts';

const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
const SUPABASE_SERVICE_ROLE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
const isProduction = process.env.NODE_ENV === 'production';

export const isSupabaseBackendEnabled = Boolean(SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY);

const supabaseAdmin: SupabaseClient | null = isSupabaseBackendEnabled
  ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
  : null;

if (isSupabaseBackendEnabled) {
  console.log('[Store] Connected to Supabase Postgres + Storage (Single Source of Truth).');
} else if (isProduction && process.env.ALLOW_LOCAL_JSON_STORE !== 'true') {
  console.error('[Store] CRITICAL: Production requires SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY.');
} else {
  console.log('[Store] Local dev mode using atomic JSON store (Supabase env vars not set).');
}

function assertPersistenceAvailable(): SupabaseClient | null {
  if (supabaseAdmin) return supabaseAdmin;
  if (isProduction && process.env.ALLOW_LOCAL_JSON_STORE !== 'true') {
    throw new Error('Production persistence error: Supabase is not configured.');
  }
  return null;
}

function buildStarterRules(siteId: string): Array<SecurityRule & { siteId: string }> {
  return [
    {
      id: `rule-${siteId}-01`,
      siteId,
      name: 'Person at Night Curfew (12 AM - 5 AM)',
      incidentType: 'late_night_arrival',
      enabled: true,
      cameraIds: [],
      activeHours: { start: '00:00', end: '05:00', allDay: false },
      sensitivity: 85,
      cooldownSeconds: 120,
      alertChannels: { webPush: true, soundChime: true, email: false },
    },
    {
      id: `rule-${siteId}-02`,
      siteId,
      name: 'Restricted Zone Polygon Intrusion',
      incidentType: 'perimeter_intrusion',
      enabled: true,
      cameraIds: [],
      activeHours: { start: '00:00', end: '23:59', allDay: true },
      sensitivity: 90,
      cooldownSeconds: 60,
      alertChannels: { webPush: true, soundChime: true, email: false },
    },
    {
      id: `rule-${siteId}-03`,
      siteId,
      name: 'Loitering in Monitored Zone (> 15s)',
      incidentType: 'loitering',
      enabled: true,
      cameraIds: [],
      activeHours: { start: '22:00', end: '06:00', allDay: false },
      sensitivity: 75,
      cooldownSeconds: 120,
      alertChannels: { webPush: true, soundChime: true, email: false },
    },
    {
      id: `rule-${siteId}-04`,
      siteId,
      name: 'Camera Signal Loss & Tamper Detection',
      incidentType: 'camera_tamper',
      enabled: true,
      cameraIds: [],
      activeHours: { start: '00:00', end: '23:59', allDay: true },
      sensitivity: 95,
      cooldownSeconds: 300,
      alertChannels: { webPush: true, soundChime: true, email: false },
    },
  ];
}

function mapCameraRow(r: any): Camera {
  return {
    id: r.id,
    name: r.name,
    brand: r.brand || 'hikvision',
    ipAddress: r.ip_address || '',
    port: Number(r.port || 554),
    channel: Number(r.channel || 1),
    streamType: r.stream_type || 'sub',
    rtspUrl: decryptRtspUrlIfNeeded(r.rtsp_url || ''),
    location: r.location || '',
    status: r.status || 'online',
    resolution: r.resolution || '640x360',
    fps: Number(r.fps || 4),
    lastHeartbeat: r.last_heartbeat || 'Just now',
    siteId: r.site_id,
    zonePoints: Array.isArray(r.zone_points) ? r.zone_points : [],
  };
}

function mapAlertRow(r: any): Alert {
  return {
    id: r.id,
    cameraId: r.camera_id,
    cameraName: r.camera_name,
    cameraBrand: r.camera_brand || 'hikvision',
    siteId: r.site_id,
    siteName: r.site_name || 'My Facility',
    timestamp: r.timestamp_label || new Date(r.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    incidentType: r.incident_type,
    severity: r.severity,
    status: r.status,
    confidence: Number(r.confidence || 0.9),
    summary: r.summary,
    details: r.details || '',
    suggestedAction: r.suggested_action || '',
    snapshotUrl: r.snapshot_url || '',
    boundingBoxes: Array.isArray(r.bounding_boxes) ? r.bounding_boxes : [],
    reviewedBy: r.reviewed_by || undefined,
    reviewedAt: r.reviewed_at || undefined,
    reviewNotes: r.review_notes || undefined,
  };
}

function mapRuleRow(r: any): SecurityRule {
  return {
    id: r.id,
    name: r.name,
    incidentType: r.incident_type,
    enabled: Boolean(r.enabled),
    cameraIds: Array.isArray(r.camera_ids) ? r.camera_ids : [],
    activeHours: r.active_hours || { start: '00:00', end: '05:00', allDay: false },
    sensitivity: Number(r.sensitivity || 80),
    cooldownSeconds: Number(r.cooldown_seconds || 120),
    alertChannels: r.alert_channels || { webPush: true, soundChime: true, email: false },
  };
}

function mapSiteRow(r: any): CustomerSite {
  return {
    id: r.id,
    name: r.name,
    ownerName: r.owner_name,
    ownerPhone: r.owner_phone || '',
    ownerEmail: r.owner_email || '',
    address: r.address || '',
    city: r.city || 'Mumbai',
    cameraCount: Number(r.camera_count || 0),
    planName: r.plan_name || 'Free Tier Security',
    monthlyFee: Number(r.monthly_fee || 0),
    installerId: r.installer_id || 'inst-01',
    installerName: r.installer_name || 'Direct Registration',
    activationCode: r.activation_code || '',
    deviceFingerprint: r.device_fingerprint || undefined,
    status: r.status || 'active',
    createdAt: (r.created_at || '').slice(0, 10),
    lastAgentHeartbeat: r.last_agent_heartbeat || 'Awaiting connection',
    agentVersion: r.agent_version || '2.0.0',
    falseAlarmRate: Number(r.false_alarm_rate || 0),
  };
}

class UnifiedStore {
  public getMode(): 'supabase' | 'local-json' {
    return isSupabaseBackendEnabled ? 'supabase' : 'local-json';
  }

  public async verifySupabaseAuthToken(token: string): Promise<{
    id: string;
    email: string;
    name: string;
    role: UserRole;
    siteId?: string;
  } | null> {
    if (!supabaseAdmin) return null;
    try {
      const { data, error } = await supabaseAdmin.auth.getUser(token);
      if (error || !data?.user) return null;
      const u = data.user;
      const { data: profile } = await supabaseAdmin
        .from('profiles')
        .select('*')
        .eq('id', u.id)
        .maybeSingle();

      const role = ((u.app_metadata?.role || profile?.role || 'viewer') as UserRole);
      const siteId = (u.app_metadata?.site_id || profile?.site_id || undefined) as string | undefined;
      if (role !== 'super_admin' && !siteId) {
        return null;
      }
      const name = profile?.full_name || u.user_metadata?.full_name || u.email?.split('@')[0] || 'User';

      return {
        id: u.id,
        email: u.email || '',
        name,
        role,
        siteId,
      };
    } catch {
      return null;
    }
  }

  public async uploadSnapshot(siteId: string, alertId: string, bufferOrDataUri: Buffer | string): Promise<string> {
    if (!bufferOrDataUri) return '';
    if (typeof bufferOrDataUri === 'string' && (bufferOrDataUri.startsWith('/api/snapshots/') || bufferOrDataUri.startsWith('https://'))) {
      return bufferOrDataUri;
    }

    let imgBuf: Buffer;
    let ext = 'jpg';
    let contentType = 'image/jpeg';

    if (Buffer.isBuffer(bufferOrDataUri)) {
      imgBuf = bufferOrDataUri;
    } else {
      const match = bufferOrDataUri.match(/^data:image\/(jpeg|jpg|png|webp);base64,(.+)$/i);
      const rawB64 = match ? match[2] : bufferOrDataUri;
      if (match?.[1]?.toLowerCase() === 'png') {
        ext = 'png';
        contentType = 'image/png';
      }
      imgBuf = Buffer.from(rawB64, 'base64');
    }

    const sb = assertPersistenceAvailable();
    if (sb) {
      const safeSite = (siteId || 'unassigned').replace(/[^a-zA-Z0-9_-]/g, '');
      const storagePath = `${safeSite}/${alertId.replace(/[^a-zA-Z0-9_-]/g, '')}.${ext}`;
      const { error: upErr } = await sb.storage
        .from('snapshots')
        .upload(storagePath, imgBuf, { contentType, upsert: true });
      if (upErr) {
        throw new Error(`Supabase Storage snapshot upload failed: ${upErr.message}`);
      }
      const { data: signed, error: signErr } = await sb.storage
        .from('snapshots')
        .createSignedUrl(storagePath, 60 * 60 * 24 * 7);
      if (signErr || !signed?.signedUrl) {
        throw new Error(`Failed to generate signed snapshot URL: ${signErr?.message || 'unknown'}`);
      }
      return signed.signedUrl;
    }

    const b64Uri = `data:${contentType};base64,${imgBuf.toString('base64')}`;
    return db.saveSnapshotToDisk(alertId, b64Uri, siteId);
  }

  // --- Users & Strict Tenant-Isolated Auth ---
  public findUserByEmail(email: string): UserAccount | undefined {
    if (supabaseAdmin) return undefined;
    return db.findUserByEmail(email);
  }

  public findUserById(id: string): UserAccount | undefined {
    if (supabaseAdmin) return undefined;
    return db.findUserById(id);
  }

  public async authenticateUser(
    email: string,
    password: string
  ): Promise<{ id: string; email: string; name: string; role: UserRole; siteId?: string; phone?: string } | null> {
    const normalized = email.trim().toLowerCase();
    const sb = assertPersistenceAvailable();

    if (sb) {
      const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_SERVICE_ROLE_KEY,
        },
        body: JSON.stringify({ email: normalized, password }),
      });
      if (!res.ok) return null;
      const authData: any = await res.json();
      const u = authData?.user;
      if (!u?.id) return null;

      const { data: profile, error: profErr } = await sb
        .from('profiles')
        .select('*')
        .eq('id', u.id)
        .maybeSingle();
      if (profErr) throw new Error(profErr.message);

      const role = (u.app_metadata?.role || profile?.role || 'customer') as UserRole;
      let siteId = (u.app_metadata?.site_id || profile?.site_id || undefined) as string | undefined;

      // Ensure every non-super_admin account has an isolated tenant site
      if (role !== 'super_admin' && !siteId) {
        siteId = await this.provisionIsolatedSite(
          profile?.full_name || u.user_metadata?.full_name || normalized.split('@')[0],
          normalized
        );
        await sb.auth.admin.updateUserById(u.id, { app_metadata: { ...u.app_metadata, role, site_id: siteId } });
        await sb.from('profiles').upsert({
          id: u.id,
          email: normalized,
          full_name: profile?.full_name || normalized.split('@')[0],
          role,
          site_id: siteId,
        });
      }

      const name = profile?.full_name || u.user_metadata?.full_name || normalized.split('@')[0];
      return { id: u.id, email: u.email || normalized, name, role, siteId, phone: profile?.phone };
    }

    const localUser = db.findUserByEmail(normalized);
    if (localUser && verifyPassword(password, localUser.password)) {
      return {
        id: localUser.id,
        email: localUser.email,
        name: localUser.name,
        role: localUser.role,
        siteId: localUser.siteId,
        phone: localUser.phone,
      };
    }
    return null;
  }

  private async provisionIsolatedSite(displayName: string, ownerEmail: string): Promise<string> {
    const hex = crypto.randomBytes(4).toString('hex');
    const siteId = `site-${hex}`;
    const activationCode = `ACU-${hex.toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const siteName = `${displayName} Facility`;
    const sb = assertPersistenceAvailable();

    if (sb) {
      const { error: siteErr } = await sb.from('sites').insert({
        id: siteId,
        name: siteName,
        owner_name: displayName,
        owner_email: ownerEmail,
        city: 'Mumbai',
        plan_name: 'Free Tier Security',
        monthly_fee: 0,
        activation_code: activationCode,
        status: 'active',
      });
      if (siteErr) throw new Error(`Failed to provision tenant site: ${siteErr.message}`);

      const starterRules = buildStarterRules(siteId).map((r) => ({
        id: r.id,
        site_id: siteId,
        name: r.name,
        incident_type: r.incidentType,
        enabled: r.enabled,
        camera_ids: r.cameraIds,
        active_hours: r.activeHours,
        sensitivity: r.sensitivity,
        cooldown_seconds: r.cooldownSeconds,
        alert_channels: r.alertChannels,
      }));
      const { error: rulesErr } = await sb.from('security_rules').insert(starterRules);
      if (rulesErr) {
        await sb.from('sites').delete().eq('id', siteId);
        throw new Error(`Failed to seed starter security rules: ${rulesErr.message}`);
      }
      return siteId;
    }

    db.createSite({
      id: siteId,
      name: siteName,
      ownerName: displayName,
      ownerPhone: '',
      ownerEmail,
      address: '',
      city: 'Mumbai',
      cameraCount: 0,
      planName: 'Free Tier Security',
      monthlyFee: 0,
      installerId: 'direct',
      installerName: 'Self Registered',
      activationCode,
      status: 'active',
      createdAt: new Date().toISOString().slice(0, 10),
      lastAgentHeartbeat: 'Awaiting connection',
      agentVersion: '2.0.0',
      falseAlarmRate: 0,
    });
    for (const r of buildStarterRules(siteId)) {
      db.createRule(r);
    }
    return siteId;
  }

  public async registerUser(
    name: string,
    email: string,
    password: string
  ): Promise<{ id: string; email: string; name: string; role: UserRole; siteId?: string }> {
    const normalized = email.trim().toLowerCase();
    const displayName = String(name || normalized.split('@')[0]).slice(0, 80);
    const sb = assertPersistenceAvailable();

    if (sb) {
      const siteId = await this.provisionIsolatedSite(displayName, normalized);

      const { data: createdAuth, error: authErr } = await sb.auth.admin.createUser({
        email: normalized,
        password,
        email_confirm: true,
        app_metadata: { role: 'customer', site_id: siteId },
        user_metadata: { full_name: displayName },
      });

      if (authErr || !createdAuth?.user) {
        await sb.from('sites').delete().eq('id', siteId);
        const msg = authErr?.message || 'Registration failed';
        if (msg.toLowerCase().includes('already') || msg.toLowerCase().includes('exists')) {
          const err: any = new Error('An account with this email already exists');
          err.statusCode = 409;
          throw err;
        }
        throw new Error(msg);
      }

      const uid = createdAuth.user.id;
      const { error: profErr } = await sb.from('profiles').upsert({
        id: uid,
        email: normalized,
        full_name: displayName,
        role: 'customer',
        site_id: siteId,
      });
      if (profErr) {
        throw new Error(`Failed to persist user profile: ${profErr.message}`);
      }

      return { id: uid, email: normalized, name: displayName, role: 'customer', siteId };
    }

    if (db.findUserByEmail(normalized)) {
      const err: any = new Error('An account with this email already exists');
      err.statusCode = 409;
      throw err;
    }

    const siteId = await this.provisionIsolatedSite(displayName, normalized);
    const created = db.createUser({
      id: `user-${Date.now()}`,
      email: normalized,
      password: hashPassword(password),
      name: displayName,
      role: 'customer',
      siteId,
    });

    return {
      id: created.id,
      email: created.email,
      name: created.name,
      role: created.role,
      siteId: created.siteId,
    };
  }

  // --- Alerts ---
  public async getAlerts(siteId?: string): Promise<Alert[]> {
    const sb = assertPersistenceAvailable();
    if (sb) {
      let query = sb.from('alerts').select('*').order('created_at', { ascending: false }).limit(200);
      if (siteId) query = query.eq('site_id', siteId);
      const { data, error } = await query;
      if (error) throw new Error(`Failed to query alerts: ${error.message}`);
      return (data || []).map(mapAlertRow);
    }
    return db.getAlerts(siteId);
  }

  public async createAlert(
    alert: Alert,
    rawSnapshotBuf?: Buffer,
    telemetry?: { modelUsed?: string; inferenceMs?: number; temporalVerified?: boolean }
  ): Promise<Alert> {
    const snapUrl = rawSnapshotBuf
      ? await this.uploadSnapshot(alert.siteId, alert.id, rawSnapshotBuf)
      : alert.snapshotUrl?.startsWith('data:image/')
      ? await this.uploadSnapshot(alert.siteId, alert.id, alert.snapshotUrl)
      : alert.snapshotUrl;

    const toSave: Alert = { ...alert, snapshotUrl: snapUrl || '' };
    const sb = assertPersistenceAvailable();

    if (sb) {
      const baseRow = {
        id: toSave.id,
        site_id: toSave.siteId,
        camera_id: toSave.cameraId,
        camera_name: toSave.cameraName,
        camera_brand: toSave.cameraBrand,
        site_name: toSave.siteName,
        timestamp_label: toSave.timestamp,
        incident_type: toSave.incidentType,
        severity: toSave.severity,
        status: toSave.status,
        confidence: toSave.confidence,
        summary: toSave.summary,
        details: toSave.details,
        suggested_action: toSave.suggestedAction,
        snapshot_url: toSave.snapshotUrl,
        bounding_boxes: toSave.boundingBoxes || [],
      };
      let { data, error } = await sb
        .from('alerts')
        .insert({
          ...baseRow,
          model_used: telemetry?.modelUsed || '',
          inference_ms: telemetry?.inferenceMs || 0,
          temporal_verified: telemetry?.temporalVerified ?? true,
        })
        .select()
        .single();
      if (error && (error.message.includes('column') || error.code === 'PGRST204')) {
        ({ data, error } = await sb.from('alerts').insert(baseRow).select().single());
      }
      if (error || !data) throw new Error(`Failed to save alert to Postgres: ${error?.message}`);
      return mapAlertRow(data);
    }
    return db.createAlert(toSave);
  }

  public async triageAlert(
    alertId: string,
    status: Alert['status'],
    notes?: string,
    reviewerName: string = 'Store Owner',
    siteId?: string
  ): Promise<{ alert: Alert; tunedRule?: SecurityRule }> {
    const sb = assertPersistenceAvailable();
    if (sb) {
      let query = sb.from('alerts').select('*').eq('id', alertId);
      if (siteId) query = query.eq('site_id', siteId);
      const { data: existing, error: selErr } = await query.maybeSingle();
      if (selErr) throw new Error(selErr.message);
      if (!existing) throw new Error(`Alert not found: ${alertId}`);

      const { data: updated, error } = await sb
        .from('alerts')
        .update({
          status,
          review_notes: notes,
          reviewed_by: reviewerName,
          reviewed_at: new Date().toISOString(),
        })
        .eq('id', alertId)
        .select()
        .single();
      if (error || !updated) throw new Error(error?.message || 'Failed to update alert');

      let tunedRule: SecurityRule | undefined;
      const { data: ruleRow } = await sb
        .from('security_rules')
        .select('*')
        .eq('site_id', existing.site_id)
        .eq('incident_type', existing.incident_type)
        .maybeSingle();

      if (ruleRow) {
        let sensitivity = Number(ruleRow.sensitivity || 80);
        let cooldown = Number(ruleRow.cooldown_seconds || 120);
        if (status === 'false_alarm') {
          sensitivity = Math.max(10, sensitivity - 5);
          cooldown = Math.min(300, cooldown + 15);
        } else if (status === 'real') {
          sensitivity = Math.min(100, sensitivity + 2);
        }
        const { data: updatedRule } = await sb
          .from('security_rules')
          .update({ sensitivity, cooldown_seconds: cooldown, updated_at: new Date().toISOString() })
          .eq('id', ruleRow.id)
          .select()
          .single();
        if (updatedRule) tunedRule = mapRuleRow(updatedRule);
      }

      // Recompute site's persisted false alarm rate
      const { data: siteAlerts } = await sb.from('alerts').select('status').eq('site_id', existing.site_id);
      if (siteAlerts) {
        const verified = siteAlerts.filter((a: any) => a.status === 'real' || a.status === 'false_alarm');
        if (verified.length > 0) {
          const fp = verified.filter((a: any) => a.status === 'false_alarm').length;
          const far = Math.round((fp / verified.length) * 1000) / 10;
          await sb.from('sites').update({ false_alarm_rate: far }).eq('id', existing.site_id);
        }
      }

      return { alert: mapAlertRow(updated), tunedRule };
    }

    if (siteId) {
      const existing = db.getAlerts(siteId).find((a) => a.id === alertId);
      if (!existing) throw new Error(`Alert not found: ${alertId}`);
    }
    return db.triageAlert(alertId, status, notes, reviewerName);
  }

  public async getMeasuredAccuracyMetrics(siteId?: string) {
    const alerts = await this.getAlerts(siteId);
    const totalAlerts = alerts.length;
    const realCount = alerts.filter((a) => a.status === 'real').length;
    const falseAlarmCount = alerts.filter((a) => a.status === 'false_alarm').length;
    const resolvedCount = alerts.filter((a) => a.status === 'resolved').length;
    const newCount = alerts.filter((a) => a.status === 'new').length;
    const triagedTotal = realCount + falseAlarmCount;

    const precisionPct = triagedTotal > 0 ? Math.round((realCount / triagedTotal) * 1000) / 10 : null;
    const falseAlarmRatePct = triagedTotal > 0 ? Math.round((falseAlarmCount / triagedTotal) * 1000) / 10 : null;
    const avgConfidencePct =
      totalAlerts > 0
        ? Math.round((alerts.reduce((acc, a) => acc + Number(a.confidence || 0), 0) / totalAlerts) * 1000) / 10
        : null;

    const byTypeMap = new Map<string, { total: number; real: number; falseAlarm: number }>();
    for (const a of alerts) {
      const entry = byTypeMap.get(a.incidentType) || { total: 0, real: 0, falseAlarm: 0 };
      entry.total++;
      if (a.status === 'real') entry.real++;
      if (a.status === 'false_alarm') entry.falseAlarm++;
      byTypeMap.set(a.incidentType, entry);
    }

    return {
      totalAlerts,
      triagedTotal,
      realCount,
      falseAlarmCount,
      resolvedCount,
      newCount,
      precisionPct,
      falseAlarmRatePct,
      avgConfidencePct,
      byType: Array.from(byTypeMap.entries()).map(([incidentType, counts]) => ({
        incidentType,
        ...counts,
      })),
    };
  }

  // --- Cameras (RTSP secrets encrypted at rest) ---
  public async getCameras(siteId?: string): Promise<Camera[]> {
    const sb = assertPersistenceAvailable();
    if (sb) {
      let query = sb.from('cameras').select('*').order('created_at', { ascending: true });
      if (siteId) query = query.eq('site_id', siteId);
      const { data, error } = await query;
      if (error) throw new Error(`Failed to fetch cameras: ${error.message}`);
      return (data || []).map(mapCameraRow);
    }
    return db.getCameras(siteId).map((c) => ({ ...c, rtspUrl: decryptRtspUrlIfNeeded(c.rtspUrl) }));
  }

  public async createCamera(
    cam: Camera,
    meta?: { nvrId?: string; connectivityMode?: string }
  ): Promise<Camera> {
    const encryptedRtsp = cam.rtspUrl ? encryptRtspUrlIfNeeded(cam.rtspUrl) : '';
    const sb = assertPersistenceAvailable();

    if (sb) {
      const baseCam = {
        id: cam.id,
        site_id: cam.siteId,
        name: cam.name,
        brand: cam.brand,
        ip_address: cam.ipAddress,
        port: cam.port,
        channel: cam.channel,
        stream_type: cam.streamType,
        rtsp_url: encryptedRtsp,
        location: cam.location,
        resolution: cam.resolution,
        fps: cam.fps,
        zone_points: cam.zonePoints || [],
        status: cam.status,
        last_heartbeat: cam.lastHeartbeat,
      };
      let { data, error } = await sb
        .from('cameras')
        .insert({
          ...baseCam,
          ...(meta?.nvrId ? { nvr_id: meta.nvrId } : {}),
          ...(meta?.connectivityMode ? { connectivity_mode: meta.connectivityMode } : {}),
        })
        .select()
        .single();
      if (error && (error.message.includes('column') || error.code === 'PGRST204')) {
        ({ data, error } = await sb.from('cameras').insert(baseCam).select().single());
      }
      if (error || !data) throw new Error(`Failed to create camera: ${error?.message}`);

      // Keep camera_count synced
      const allCams = await this.getCameras(cam.siteId);
      await sb.from('sites').update({ camera_count: allCams.length }).eq('id', cam.siteId);

      return mapCameraRow(data);
    }

    const saved = db.createCamera({ ...cam, rtspUrl: encryptedRtsp });
    return { ...saved, rtspUrl: decryptRtspUrlIfNeeded(saved.rtspUrl) };
  }

  public async updateCamera(id: string, updates: Partial<Camera>, siteId?: string): Promise<Camera> {
    const sb = assertPersistenceAvailable();
    if (sb) {
      const patch: Record<string, any> = {};
      if (updates.name !== undefined) patch.name = updates.name;
      if (updates.brand !== undefined) patch.brand = updates.brand;
      if (updates.ipAddress !== undefined) patch.ip_address = updates.ipAddress;
      if (updates.port !== undefined) patch.port = updates.port;
      if (updates.channel !== undefined) patch.channel = updates.channel;
      if (updates.streamType !== undefined) patch.stream_type = updates.streamType;
      if (updates.rtspUrl !== undefined) patch.rtsp_url = encryptRtspUrlIfNeeded(updates.rtspUrl);
      if (updates.location !== undefined) patch.location = updates.location;
      if (updates.status !== undefined) patch.status = updates.status;
      if (updates.lastHeartbeat !== undefined) patch.last_heartbeat = updates.lastHeartbeat;
      if (updates.zonePoints !== undefined) patch.zone_points = updates.zonePoints;

      let query = sb.from('cameras').update(patch).eq('id', id);
      if (siteId) query = query.eq('site_id', siteId);
      const { data, error } = await query.select().maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) throw new Error(`Camera not found: ${id}`);
      return mapCameraRow(data);
    }

    if (siteId) {
      const cam = db.getCameras(siteId).find((c) => c.id === id);
      if (!cam) throw new Error(`Camera not found: ${id}`);
    }
    const patchLocal = { ...updates };
    if (patchLocal.rtspUrl) patchLocal.rtspUrl = encryptRtspUrlIfNeeded(patchLocal.rtspUrl);
    const updated = db.updateCamera(id, patchLocal);
    return { ...updated, rtspUrl: decryptRtspUrlIfNeeded(updated.rtspUrl) };
  }

  public async deleteCamera(id: string, siteId?: string): Promise<boolean> {
    const sb = assertPersistenceAvailable();
    if (sb) {
      let query = sb.from('cameras').delete().eq('id', id);
      if (siteId) query = query.eq('site_id', siteId);
      const { error } = await query;
      if (error) throw new Error(error.message);
      if (siteId) {
        const remaining = await this.getCameras(siteId);
        await sb.from('sites').update({ camera_count: remaining.length }).eq('id', siteId);
      }
      return true;
    }
    if (siteId) {
      const cam = db.getCameras(siteId).find((c) => c.id === id);
      if (!cam) return false;
    }
    return db.deleteCamera(id);
  }

  // --- NVRs (Encrypted Credentials Vault) ---
  public async getNvrs(siteId?: string): Promise<NvrVaultRecord[]> {
    const sb = assertPersistenceAvailable();
    if (sb) {
      let query = sb.from('nvrs').select('*').order('created_at', { ascending: false });
      if (siteId) query = query.eq('site_id', siteId);
      const { data, error } = await query;
      if (error) throw new Error(`Failed to fetch NVRs: ${error.message}`);
      return (data || []).map((r: any) => ({
        id: r.id,
        siteId: r.site_id,
        name: r.name,
        brand: r.brand,
        host: r.host,
        port: Number(r.port || 554),
        channelsCount: Number(r.channels_count || 4),
        connectivityMode: r.connectivity_mode || 'cloud_direct_rtsp',
        status: r.status || 'online',
        secretVaultCipher: r.secret_vault_cipher ? '[VAULTED]' : '',
        discoveredChannels: Array.isArray(r.discovered_channels) ? r.discovered_channels : [],
        lastHeartbeat: r.last_heartbeat,
      }));
    }
    return db.getNvrs(siteId).map((n) => ({
      ...n,
      secretVaultCipher: n.secretVaultCipher ? '[VAULTED]' : '',
    }));
  }

  public async upsertNvr(
    nvr: Omit<NvrVaultRecord, 'secretVaultCipher'>,
    plainCredentials?: { username: string; password: string }
  ): Promise<NvrVaultRecord> {
    const cipher = plainCredentials ? encryptSecret(JSON.stringify(plainCredentials)) : '';
    const sb = assertPersistenceAvailable();

    if (sb) {
      const { data, error } = await sb
        .from('nvrs')
        .upsert({
          id: nvr.id,
          tenant_id: nvr.siteId,
          site_id: nvr.siteId,
          name: nvr.name,
          brand: nvr.brand,
          host: nvr.host,
          port: nvr.port,
          channels_count: nvr.channelsCount,
          connectivity_mode: nvr.connectivityMode,
          status: nvr.status,
          secret_vault_cipher: cipher,
          discovered_channels: nvr.discoveredChannels || [],
          last_heartbeat: new Date().toISOString(),
        })
        .select()
        .single();
      if (error || !data) throw new Error(`Failed to persist NVR vault: ${error?.message}`);
      return {
        id: data.id,
        siteId: data.site_id,
        name: data.name,
        brand: data.brand,
        host: data.host,
        port: Number(data.port || 554),
        channelsCount: Number(data.channels_count || 4),
        connectivityMode: data.connectivity_mode,
        status: data.status,
        secretVaultCipher: '[VAULTED]',
        discoveredChannels: Array.isArray(data.discovered_channels) ? data.discovered_channels : [],
        lastHeartbeat: data.last_heartbeat,
      };
    }

    return db.upsertNvr({ ...nvr, secretVaultCipher: cipher });
  }

  public async getDecryptedNvrCredentials(
    nvrId: string,
    siteId?: string
  ): Promise<{ username: string; password: string } | null> {
    const sb = assertPersistenceAvailable();
    if (sb) {
      let query = sb.from('nvrs').select('secret_vault_cipher').eq('id', nvrId);
      if (siteId) query = query.eq('site_id', siteId);
      const { data, error } = await query.maybeSingle();
      if (error) throw new Error(error.message);
      if (!data?.secret_vault_cipher) return null;
      const plain = decryptSecret(data.secret_vault_cipher);
      return plain ? JSON.parse(plain) : null;
    }

    const found = db.getNvrs(siteId).find((n) => n.id === nvrId);
    if (!found?.secretVaultCipher) return null;
    const plain = decryptSecret(found.secretVaultCipher);
    return plain ? JSON.parse(plain) : null;
  }

  // --- Rules ---
  public async getRules(siteId?: string): Promise<SecurityRule[]> {
    const sb = assertPersistenceAvailable();
    if (sb) {
      let query = sb.from('security_rules').select('*').order('id', { ascending: true });
      if (siteId) query = query.eq('site_id', siteId);
      const { data, error } = await query;
      if (error) throw new Error(`Failed to fetch rules: ${error.message}`);
      return (data || []).map(mapRuleRow);
    }
    return db.getRules(siteId);
  }

  public async createRule(rule: SecurityRule, siteId: string): Promise<SecurityRule> {
    const sb = assertPersistenceAvailable();
    if (sb) {
      const { data, error } = await sb
        .from('security_rules')
        .upsert({
          id: rule.id,
          site_id: siteId,
          name: rule.name,
          incident_type: rule.incidentType,
          enabled: rule.enabled,
          camera_ids: rule.cameraIds,
          active_hours: rule.activeHours,
          sensitivity: rule.sensitivity,
          cooldown_seconds: rule.cooldownSeconds,
          alert_channels: rule.alertChannels,
        })
        .select()
        .single();
      if (error || !data) throw new Error(`Failed to create security rule: ${error?.message}`);
      return mapRuleRow(data);
    }
    return db.createRule({ ...rule, siteId });
  }

  public async updateRule(id: string, updates: Partial<SecurityRule>, siteId?: string): Promise<SecurityRule> {
    const sb = assertPersistenceAvailable();
    if (sb) {
      const patch: Record<string, any> = { updated_at: new Date().toISOString() };
      if (updates.name !== undefined) patch.name = updates.name;
      if (updates.enabled !== undefined) patch.enabled = updates.enabled;
      if (updates.cameraIds !== undefined) patch.camera_ids = updates.cameraIds;
      if (updates.activeHours !== undefined) patch.active_hours = updates.activeHours;
      if (updates.sensitivity !== undefined) patch.sensitivity = updates.sensitivity;
      if (updates.cooldownSeconds !== undefined) patch.cooldown_seconds = updates.cooldownSeconds;
      if (updates.alertChannels !== undefined) patch.alert_channels = updates.alertChannels;

      let query = sb.from('security_rules').update(patch).eq('id', id);
      if (siteId) query = query.eq('site_id', siteId);
      const { data, error } = await query.select().maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) throw new Error(`Rule not found: ${id}`);
      return mapRuleRow(data);
    }
    return db.updateRule(id, updates, siteId);
  }

  // --- Sites ---
  public async getSites(siteId?: string): Promise<CustomerSite[]> {
    const sb = assertPersistenceAvailable();
    if (sb) {
      let query = sb.from('sites').select('*').order('created_at', { ascending: false });
      if (siteId) query = query.eq('id', siteId);
      const { data, error } = await query;
      if (error) throw new Error(`Failed to fetch sites: ${error.message}`);
      return (data || []).map(mapSiteRow);
    }
    const sites = db.getSites();
    return siteId ? sites.filter((s) => s.id === siteId) : sites;
  }

  public async updateSite(id: string, updates: Partial<CustomerSite>): Promise<CustomerSite> {
    const sb = assertPersistenceAvailable();
    if (sb) {
      const patch: Record<string, any> = {};
      if (updates.name !== undefined) patch.name = updates.name;
      if (updates.status !== undefined) patch.status = updates.status;
      if (updates.cameraCount !== undefined) patch.camera_count = updates.cameraCount;
      if (updates.lastAgentHeartbeat !== undefined) patch.last_agent_heartbeat = updates.lastAgentHeartbeat;
      if (updates.deviceFingerprint !== undefined) patch.device_fingerprint = updates.deviceFingerprint;
      const { data, error } = await sb.from('sites').update(patch).eq('id', id).select().maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) throw new Error(`Site not found: ${id}`);
      return mapSiteRow(data);
    }
    return db.updateSite(id, updates);
  }

  // --- Leads & Activation Codes ---
  public async getLeads(installerId?: string): Promise<InstallerLead[]> {
    const sb = assertPersistenceAvailable();
    if (sb) {
      let query = sb.from('installer_leads').select('*').order('created_at', { ascending: false });
      if (installerId) query = query.eq('installer_id', installerId);
      const { data, error } = await query;
      if (error) throw new Error(error.message);
      return (data || []).map((r: any) => ({
        id: r.id,
        installerId: r.installer_id,
        installerName: r.installer_name,
        customerName: r.customer_name,
        phone: r.phone,
        siteType: r.site_type,
        cameraCount: Number(r.camera_count),
        brand: r.brand,
        status: r.status,
        monthlyCommission: Number(r.monthly_commission),
        notes: r.notes || '',
        createdAt: (r.created_at || '').slice(0, 10),
      }));
    }
    const all = db.getLeads();
    return installerId ? all.filter((l) => l.installerId === installerId) : all;
  }

  public async createLead(lead: InstallerLead): Promise<InstallerLead> {
    const sb = assertPersistenceAvailable();
    if (sb) {
      const { data, error } = await sb
        .from('installer_leads')
        .insert({
          id: lead.id,
          installer_id: lead.installerId,
          installer_name: lead.installerName,
          customer_name: lead.customerName,
          phone: lead.phone,
          site_type: lead.siteType,
          camera_count: lead.cameraCount,
          brand: lead.brand,
          status: lead.status,
          monthly_commission: lead.monthlyCommission,
          notes: lead.notes,
        })
        .select()
        .single();
      if (error || !data) throw new Error(error?.message || 'Failed to save lead');
      return { ...lead, createdAt: (data.created_at || '').slice(0, 10) };
    }
    return db.createLead(lead);
  }

  public async updateLead(id: string, updates: Partial<InstallerLead>): Promise<InstallerLead> {
    const sb = assertPersistenceAvailable();
    if (sb) {
      const patch: Record<string, any> = {};
      if (updates.status !== undefined) patch.status = updates.status;
      if (updates.notes !== undefined) patch.notes = updates.notes;
      if (updates.monthlyCommission !== undefined) patch.monthly_commission = updates.monthlyCommission;
      const { data, error } = await sb
        .from('installer_leads')
        .update(patch)
        .eq('id', id)
        .select()
        .maybeSingle();
      if (error || !data) throw new Error(error?.message || `Lead not found: ${id}`);
      return {
        id: data.id,
        installerId: data.installer_id,
        installerName: data.installer_name,
        customerName: data.customer_name,
        phone: data.phone,
        siteType: data.site_type,
        cameraCount: Number(data.camera_count),
        brand: data.brand,
        status: data.status,
        monthlyCommission: Number(data.monthly_commission),
        notes: data.notes || '',
        createdAt: (data.created_at || '').slice(0, 10),
      };
    }
    return db.updateLead(id, updates);
  }

  public async getActivationCodes(): Promise<ActivationCode[]> {
    const sb = assertPersistenceAvailable();
    if (sb) {
      const { data, error } = await sb
        .from('activation_codes')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw new Error(error.message);
      return (data || []).map((r: any) => ({
        id: r.id,
        code: r.code,
        siteId: r.site_id,
        siteName: r.site_name,
        installerId: r.installer_id,
        status: r.status,
        deviceFingerprint: r.device_fingerprint || undefined,
        createdAt: (r.created_at || '').slice(0, 10),
        activatedAt: r.activated_at || undefined,
        expiresAt: (r.expires_at || '').slice(0, 10),
      }));
    }
    return db.getActivationCodes();
  }

  public async createActivationCode(code: ActivationCode): Promise<ActivationCode> {
    const sb = assertPersistenceAvailable();
    if (sb) {
      const { error } = await sb.from('activation_codes').insert({
        id: code.id,
        code: code.code,
        site_id: code.siteId,
        site_name: code.siteName,
        installer_id: code.installerId,
        status: code.status,
      });
      if (error) throw new Error(error.message);
      return code;
    }
    return db.createActivationCode(code);
  }

  public async revokeActivationCode(id: string): Promise<boolean> {
    const sb = assertPersistenceAvailable();
    if (sb) {
      const { error } = await sb.from('activation_codes').update({ status: 'revoked' }).eq('id', id);
      if (error) throw new Error(error.message);
      return true;
    }
    return db.revokeActivationCode(id);
  }

  public async verifyActivationCode(
    codeStr: string,
    fingerprint: string
  ): Promise<{ valid: boolean; site?: CustomerSite; error?: string }> {
    const sb = assertPersistenceAvailable();
    if (sb) {
      if (!codeStr) return { valid: false, error: 'Activation code is required' };
      const { data: code, error: codeErr } = await sb
        .from('activation_codes')
        .select('*')
        .eq('code', codeStr)
        .maybeSingle();
      if (codeErr) throw new Error(codeErr.message);

      if (code) {
        if (code.status === 'revoked' || code.status === 'expired') {
          return { valid: false, error: `Activation code is ${code.status}` };
        }
        if (code.device_fingerprint && code.device_fingerprint !== fingerprint) {
          return { valid: false, error: 'Device hardware fingerprint mismatch' };
        }
        if (!code.device_fingerprint) {
          await sb
            .from('activation_codes')
            .update({
              device_fingerprint: fingerprint,
              status: 'activated',
              activated_at: new Date().toISOString(),
            })
            .eq('id', code.id);
        }
        const sites = await this.getSites(code.site_id);
        return { valid: true, site: sites[0] };
      }

      const { data: siteRow, error: siteErr } = await sb
        .from('sites')
        .select('*')
        .eq('activation_code', codeStr)
        .maybeSingle();
      if (siteErr) throw new Error(siteErr.message);
      if (siteRow) {
        if (siteRow.status === 'suspended') {
          return { valid: false, error: 'Site is suspended' };
        }
        return { valid: true, site: mapSiteRow(siteRow) };
      }
      return { valid: false, error: 'Invalid activation code' };
    }
    return db.verifyActivationCode(codeStr, fingerprint);
  }

  // --- Edge Agent Hashed API Keys (`agent_api_keys`) ---
  public async createAgentApiKey(
    siteId: string,
    deviceFingerprint: string = ''
  ): Promise<{ id: string; rawKey: string; siteId: string; deviceFingerprint: string; createdAt: string }> {
    const { rawKey, keyHash } = generateAgentApiKey();
    const id = `key-${crypto.randomBytes(5).toString('hex')}`;
    const createdAt = new Date().toISOString();
    const sb = assertPersistenceAvailable();

    if (sb) {
      const { error } = await sb.from('agent_api_keys').insert({
        id,
        site_id: siteId,
        key_hash: keyHash,
        device_fingerprint: deviceFingerprint,
        is_active: true,
      });
      if (error) throw new Error(`Failed to provision Edge Agent API key: ${error.message}`);
      return { id, rawKey, siteId, deviceFingerprint, createdAt };
    }

    db.createAgentApiKey(siteId, rawKey, deviceFingerprint);
    return { id, rawKey, siteId, deviceFingerprint, createdAt };
  }

  public async listAgentApiKeys(siteId: string) {
    const sb = assertPersistenceAvailable();
    if (sb) {
      const { data, error } = await sb
        .from('agent_api_keys')
        .select('id, site_id, device_fingerprint, is_active, created_at, last_used_at')
        .eq('site_id', siteId)
        .order('created_at', { ascending: false });
      if (error) throw new Error(error.message);
      return (data || []).map((r: any) => ({
        id: r.id,
        siteId: r.site_id,
        deviceFingerprint: r.device_fingerprint || 'Unbound (binds on first connect)',
        isActive: Boolean(r.is_active),
        createdAt: r.created_at,
        lastUsedAt: r.last_used_at,
      }));
    }
    return db.listAgentApiKeys(siteId).map((k) => ({
      id: k.id,
      siteId: k.siteId,
      deviceFingerprint: k.deviceFingerprint || 'Unbound',
      isActive: k.isActive,
      createdAt: k.createdAt,
      lastUsedAt: k.lastUsedAt,
    }));
  }

  public async revokeAgentApiKey(id: string, siteId?: string): Promise<boolean> {
    const sb = assertPersistenceAvailable();
    if (sb) {
      let query = sb.from('agent_api_keys').update({ is_active: false }).eq('id', id);
      if (siteId) query = query.eq('site_id', siteId);
      const { error } = await query;
      if (error) throw new Error(error.message);
      return true;
    }
    return db.revokeAgentApiKey(id, siteId);
  }

  public async verifyAgentApiKey(
    rawKey: string,
    fingerprint: string
  ): Promise<{ valid: boolean; siteId?: string; site?: CustomerSite; keyId?: string; error?: string }> {
    if (!rawKey) return { valid: false, error: 'Missing X-Agent-Key header' };
    const sb = assertPersistenceAvailable();

    if (sb) {
      const keyHash = hashAgentApiKey(rawKey);
      const { data: keyRow, error } = await sb
        .from('agent_api_keys')
        .select('*')
        .eq('key_hash', keyHash)
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!keyRow || !keyRow.is_active) {
        return { valid: false, error: 'Invalid or revoked Edge Agent API key' };
      }
      if (keyRow.device_fingerprint && fingerprint && keyRow.device_fingerprint !== fingerprint) {
        return { valid: false, error: 'Edge Agent hardware fingerprint mismatch' };
      }

      await sb
        .from('agent_api_keys')
        .update({
          last_used_at: new Date().toISOString(),
          ...(!keyRow.device_fingerprint && fingerprint ? { device_fingerprint: fingerprint } : {}),
        })
        .eq('id', keyRow.id);

      const sites = await this.getSites(keyRow.site_id);
      if (sites[0]?.status === 'suspended') {
        return { valid: false, error: 'Site is suspended' };
      }
      return { valid: true, siteId: keyRow.site_id, site: sites[0], keyId: keyRow.id };
    }

    const res = db.verifyAgentApiKey(rawKey, fingerprint);
    if (!res.valid) return res;
    const site = db.getSites().find((s) => s.id === res.siteId);
    return { ...res, site };
  }

  public async recordAgentHeartbeat(siteId: string, fingerprint: string, cpu: number, fps: number): Promise<void> {
    const sb = assertPersistenceAvailable();
    if (sb) {
      const { error: hbErr } = await sb.from('agent_heartbeats').upsert({
        site_id: siteId,
        fingerprint,
        cpu,
        fps,
        online: true,
        last_seen: new Date().toISOString(),
      });
      if (hbErr) throw new Error(hbErr.message);
      await sb
        .from('sites')
        .update({ last_agent_heartbeat: 'Just now', device_fingerprint: fingerprint })
        .eq('id', siteId);
      return;
    }
    db.recordAgentHeartbeat(siteId, fingerprint, cpu, fps);
  }

  // --- Push Subscriptions ---
  public async getPushSubscriptions(siteId?: string): Promise<PushSubscriptionRecord[]> {
    const sb = assertPersistenceAvailable();
    if (sb) {
      let query = sb.from('push_subscriptions').select('*');
      if (siteId) query = query.eq('site_id', siteId);
      const { data, error } = await query;
      if (error) throw new Error(error.message);
      return (data || []).map((r: any) => ({
        id: r.id,
        siteId: r.site_id,
        endpoint: r.endpoint,
        p256dh: r.p256dh,
        auth: r.auth,
      }));
    }
    return db.getPushSubscriptions(siteId);
  }

  public async upsertPushSubscription(sub: PushSubscriptionRecord): Promise<PushSubscriptionRecord> {
    const sb = assertPersistenceAvailable();
    if (sb) {
      const { error } = await sb.from('push_subscriptions').upsert(
        {
          id: sub.id,
          site_id: sub.siteId,
          endpoint: sub.endpoint,
          p256dh: sub.p256dh,
          auth: sub.auth,
        },
        { onConflict: 'endpoint' }
      );
      if (error) throw new Error(error.message);
      return sub;
    }
    return db.upsertPushSubscription(sub);
  }

  public async deletePushSubscription(endpoint: string): Promise<void> {
    const sb = assertPersistenceAvailable();
    if (sb) {
      const { error } = await sb.from('push_subscriptions').delete().eq('endpoint', endpoint);
      if (error) throw new Error(error.message);
      return;
    }
    db.deletePushSubscription(endpoint);
  }

  // --- Vehicles & Suspects ---
  public async getVehicles(siteId?: string): Promise<VehicleRecord[]> {
    const sb = assertPersistenceAvailable();
    if (sb) {
      let query = sb.from('vehicles').select('*').order('created_at', { ascending: false });
      if (siteId) query = query.eq('site_id', siteId);
      const { data, error } = await query;
      if (error) throw new Error(error.message);
      return (data || []).map((r: any) => ({
        id: r.id,
        plateNumber: r.plate_number,
        vehicleType: r.vehicle_type,
        status: r.status,
        timestamp: new Date(r.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        confidence: Number(r.confidence || 0.95),
        location: r.location || '',
        notes: r.notes || '',
        snapshotUrl: r.snapshot_url || '',
        siteId: r.site_id,
      }));
    }
    return db.getVehicles(siteId);
  }

  public async createVehicle(veh: VehicleRecord): Promise<VehicleRecord> {
    const sb = assertPersistenceAvailable();
    if (sb) {
      const { error } = await sb.from('vehicles').insert({
        id: veh.id,
        site_id: veh.siteId,
        plate_number: veh.plateNumber,
        vehicle_type: veh.vehicleType,
        status: veh.status,
        confidence: veh.confidence,
        location: veh.location,
        notes: veh.notes,
        snapshot_url: veh.snapshotUrl,
      });
      if (error) throw new Error(error.message);
      return veh;
    }
    return db.createVehicle(veh);
  }

  public async deleteVehicle(id: string, siteId?: string): Promise<boolean> {
    const sb = assertPersistenceAvailable();
    if (sb) {
      let q = sb.from('vehicles').delete().eq('id', id);
      if (siteId) q = q.eq('site_id', siteId);
      const { error } = await q;
      if (error) throw new Error(error.message);
      return true;
    }
    return db.deleteVehicle(id);
  }

  public async getSuspects(siteId?: string): Promise<SuspectRecord[]> {
    const sb = assertPersistenceAvailable();
    if (sb) {
      let query = sb.from('suspects').select('*').order('created_at', { ascending: false });
      if (siteId) query = query.eq('site_id', siteId);
      const { data, error } = await query;
      if (error) throw new Error(error.message);
      return (data || []).map((r: any) => ({
        id: r.id,
        alias: r.alias,
        riskLevel: r.risk_level,
        disguiseType: r.disguise_type || 'None',
        pastIncidentsCount: Number(r.past_incidents_count || 1),
        totalLossAmount: r.total_loss_amount || '₹0',
        lastSeenDate: r.last_seen_date || '',
        lastSeenCamera: r.last_seen_camera || '',
        notes: r.notes || '',
        snapshotUrl: r.snapshot_url || '',
        siteId: r.site_id,
      }));
    }
    return db.getSuspects(siteId);
  }

  public async createSuspect(sus: SuspectRecord): Promise<SuspectRecord> {
    const sb = assertPersistenceAvailable();
    if (sb) {
      const { error } = await sb.from('suspects').insert({
        id: sus.id,
        site_id: sus.siteId,
        alias: sus.alias,
        risk_level: sus.riskLevel,
        disguise_type: sus.disguiseType,
        past_incidents_count: sus.pastIncidentsCount,
        total_loss_amount: sus.totalLossAmount,
        last_seen_date: sus.lastSeenDate,
        last_seen_camera: sus.lastSeenCamera,
        notes: sus.notes,
        snapshot_url: sus.snapshotUrl,
      });
      if (error) throw new Error(error.message);
      return sus;
    }
    return db.createSuspect(sus);
  }

  public async deleteSuspect(id: string, siteId?: string): Promise<boolean> {
    const sb = assertPersistenceAvailable();
    if (sb) {
      let q = sb.from('suspects').delete().eq('id', id);
      if (siteId) q = q.eq('site_id', siteId);
      const { error } = await q;
      if (error) throw new Error(error.message);
      return true;
    }
    return db.deleteSuspect(id);
  }

  // --- Audit Logs ---
  public async getAuditLogs(siteId?: string): Promise<AuditLog[]> {
    const sb = assertPersistenceAvailable();
    if (sb) {
      let query = sb.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(200);
      if (siteId) query = query.eq('site_id', siteId);
      const { data, error } = await query;
      if (error) throw new Error(error.message);
      return (data || []).map((r: any) => ({
        id: r.id,
        timestamp: new Date(r.created_at).toLocaleString(),
        actorEmail: r.actor_email,
        actorRole: r.actor_role,
        action: r.action,
        target: r.target,
        ipAddress: r.ip_address || '0.0.0.0',
        details: r.details || '',
      }));
    }
    return db.getAuditLogs(siteId);
  }

  public async createAuditLog(log: AuditLog, siteId?: string): Promise<AuditLog> {
    const sb = assertPersistenceAvailable();
    if (sb) {
      const { error } = await sb.from('audit_logs').insert({
        id: log.id,
        site_id: siteId || null,
        actor_email: log.actorEmail,
        actor_role: log.actorRole,
        action: log.action,
        target: log.target,
        ip_address: log.ipAddress,
        details: log.details,
      });
      if (error) console.warn('[AuditLog] Postgres insert failed:', error.message);
      return log;
    }
    return db.createAuditLog({ ...log, siteId });
  }

  // --- Notification Settings (Telegram bot token AES-256-GCM encrypted at rest) ---
  public async getNotifications(siteId: string): Promise<NotificationSetting> {
    const sb = assertPersistenceAvailable();
    if (sb) {
      const { data, error } = await sb
        .from('notification_settings')
        .select('*')
        .eq('site_id', siteId)
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (data) {
        return {
          webPushEnabled: data.web_push_enabled,
          soundAlertsEnabled: data.sound_alerts_enabled,
          chimeSound: data.chime_sound,
          criticalOnlyPush: data.critical_only_push,
          quietHoursEnabled: data.quiet_hours_enabled,
          quietHoursStart: data.quiet_hours_start,
          quietHoursEnd: data.quiet_hours_end,
          recipientEmail: data.recipient_email || '',
          telegramEnabled: data.telegram_enabled,
          telegramBotToken: decryptSecret(data.telegram_bot_token_enc || ''),
          telegramChatId: data.telegram_chat_id || '',
          emergencyContacts: Array.isArray(data.emergency_contacts) ? data.emergency_contacts : [],
        };
      }
      return {
        ...INITIAL_NOTIFICATIONS,
        recipientEmail: '',
        telegramBotToken: '',
      };
    }

    const local = db.getNotifications(siteId);
    return {
      ...local,
      telegramBotToken: decryptSecret(local.telegramBotToken || ''),
    };
  }

  public async updateNotifications(updates: Partial<NotificationSetting>, siteId: string): Promise<NotificationSetting> {
    const current = await this.getNotifications(siteId);
    const merged: NotificationSetting = { ...current, ...updates };
    const encryptedBotToken = merged.telegramBotToken ? encryptSecret(merged.telegramBotToken) : '';
    const sb = assertPersistenceAvailable();

    if (sb) {
      const { error } = await sb.from('notification_settings').upsert({
        site_id: siteId,
        web_push_enabled: merged.webPushEnabled,
        sound_alerts_enabled: merged.soundAlertsEnabled,
        chime_sound: merged.chimeSound,
        critical_only_push: merged.criticalOnlyPush,
        quiet_hours_enabled: merged.quietHoursEnabled,
        quiet_hours_start: merged.quietHoursStart,
        quiet_hours_end: merged.quietHoursEnd,
        recipient_email: merged.recipientEmail || '',
        telegram_enabled: Boolean(merged.telegramEnabled),
        telegram_bot_token_enc: encryptedBotToken,
        telegram_chat_id: merged.telegramChatId || '',
        emergency_contacts: merged.emergencyContacts || [],
        updated_at: new Date().toISOString(),
      });
      if (error) throw new Error(error.message);
      return merged;
    }

    const saved = db.updateNotifications(updates, siteId);
    return {
      ...saved,
      telegramBotToken: decryptSecret(saved.telegramBotToken || ''),
    };
  }
}

export const store = new UnifiedStore();
