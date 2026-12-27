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
import { db, SuspectRecord, UserAccount, VehicleRecord } from './db.ts';
import { PushSubscriptionRecord } from './notifications.ts';
import { hashPassword, verifyPassword } from './security.ts';

const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
const SUPABASE_SERVICE_ROLE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

export const isSupabaseBackendEnabled = Boolean(SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY);

const supabaseAdmin: SupabaseClient | null = isSupabaseBackendEnabled
  ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
  : null;

if (isSupabaseBackendEnabled) {
  console.log('[Store] Connected to Supabase Postgres + Storage backend.');
} else {
  console.log('[Store] Running with local atomic JSON store (set SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY for Supabase persistence).');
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
    rtspUrl: r.rtsp_url || '',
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

      const role = ((u.app_metadata?.role || profile?.role || 'customer') as UserRole);
      const siteId = (u.app_metadata?.site_id || profile?.site_id || 'site-01') as string;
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

    if (supabaseAdmin) {
      try {
        const storagePath = `${siteId || 'site-01'}/${alertId.replace(/[^a-zA-Z0-9_-]/g, '')}.${ext}`;
        const { error: upErr } = await supabaseAdmin.storage
          .from('snapshots')
          .upload(storagePath, imgBuf, { contentType, upsert: true });
        if (!upErr) {
          const { data: signed } = await supabaseAdmin.storage
            .from('snapshots')
            .createSignedUrl(storagePath, 60 * 60 * 24 * 7);
          if (signed?.signedUrl) {
            return signed.signedUrl;
          }
        }
      } catch (err) {
        console.warn('[Store] Supabase snapshot upload failed, falling back to local disk:', err);
      }
    }

    const b64Uri = `data:${contentType};base64,${imgBuf.toString('base64')}`;
    return db.saveSnapshotToDisk(alertId, b64Uri);
  }

  // --- Users & Supabase Auth ---
  public findUserByEmail(email: string): UserAccount | undefined {
    return db.findUserByEmail(email);
  }

  public findUserById(id: string): UserAccount | undefined {
    return db.findUserById(id);
  }

  public async authenticateUser(
    email: string,
    password: string
  ): Promise<{ id: string; email: string; name: string; role: UserRole; siteId?: string; phone?: string } | null> {
    const normalized = email.trim().toLowerCase();

    if (supabaseAdmin) {
      try {
        const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: SUPABASE_SERVICE_ROLE_KEY,
          },
          body: JSON.stringify({ email: normalized, password }),
        });
        if (res.ok) {
          const authData: any = await res.json();
          const u = authData?.user;
          if (u?.id) {
            const { data: profile } = await supabaseAdmin
              .from('profiles')
              .select('*')
              .eq('id', u.id)
              .maybeSingle();
            const role = (u.app_metadata?.role || profile?.role || 'customer') as UserRole;
            const siteId = (u.app_metadata?.site_id || profile?.site_id || 'site-01') as string;
            const name = profile?.full_name || u.user_metadata?.full_name || normalized.split('@')[0];
            return { id: u.id, email: u.email || normalized, name, role, siteId, phone: profile?.phone };
          }
        }
      } catch (err) {
        console.warn('[Store] Supabase password sign-in check error:', err);
      }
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

  public async registerUser(
    name: string,
    email: string,
    password: string
  ): Promise<{ id: string; email: string; name: string; role: UserRole; siteId?: string }> {
    const normalized = email.trim().toLowerCase();
    const displayName = String(name || normalized.split('@')[0]).slice(0, 80);

    if (supabaseAdmin) {
      const { data: createdAuth, error: authErr } = await supabaseAdmin.auth.admin.createUser({
        email: normalized,
        password,
        email_confirm: true,
        app_metadata: { role: 'customer', site_id: 'site-01' },
        user_metadata: { full_name: displayName },
      });

      if (authErr || !createdAuth?.user) {
        const msg = authErr?.message || 'Registration failed';
        if (msg.toLowerCase().includes('already') || msg.toLowerCase().includes('exists')) {
          const err: any = new Error('An account with this email already exists');
          err.statusCode = 409;
          throw err;
        }
        throw new Error(msg);
      }

      const uid = createdAuth.user.id;
      await supabaseAdmin.from('profiles').upsert({
        id: uid,
        email: normalized,
        full_name: displayName,
        role: 'customer',
        site_id: 'site-01',
      });

      return { id: uid, email: normalized, name: displayName, role: 'customer', siteId: 'site-01' };
    }

    if (db.findUserByEmail(normalized)) {
      const err: any = new Error('An account with this email already exists');
      err.statusCode = 409;
      throw err;
    }

    const created = db.createUser({
      id: `user-${Date.now()}`,
      email: normalized,
      password: hashPassword(password),
      name: displayName,
      role: 'customer',
      siteId: 'site-01',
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
    if (supabaseAdmin) {
      let query = supabaseAdmin.from('alerts').select('*').order('created_at', { ascending: false }).limit(200);
      if (siteId) query = query.eq('site_id', siteId);
      const { data, error } = await query;
      if (!error && data) return data.map(mapAlertRow);
    }
    return db.getAlerts(siteId);
  }

  public async createAlert(alert: Alert, rawSnapshotBuf?: Buffer): Promise<Alert> {
    const snapUrl = rawSnapshotBuf
      ? await this.uploadSnapshot(alert.siteId, alert.id, rawSnapshotBuf)
      : alert.snapshotUrl?.startsWith('data:image/')
      ? await this.uploadSnapshot(alert.siteId, alert.id, alert.snapshotUrl)
      : alert.snapshotUrl;

    const toSave: Alert = { ...alert, snapshotUrl: snapUrl || '' };

    if (supabaseAdmin) {
      const { data, error } = await supabaseAdmin
        .from('alerts')
        .insert({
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
        })
        .select()
        .single();
      if (!error && data) return mapAlertRow(data);
      console.error('[Store] Supabase insert alert error:', error?.message);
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
    if (supabaseAdmin) {
      let query = supabaseAdmin.from('alerts').select('*').eq('id', alertId);
      if (siteId) query = query.eq('site_id', siteId);
      const { data: existing } = await query.maybeSingle();
      if (!existing) throw new Error(`Alert not found: ${alertId}`);

      const { data: updated, error } = await supabaseAdmin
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
      const { data: ruleRow } = await supabaseAdmin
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
        const { data: updatedRule } = await supabaseAdmin
          .from('security_rules')
          .update({ sensitivity, cooldown_seconds: cooldown, updated_at: new Date().toISOString() })
          .eq('id', ruleRow.id)
          .select()
          .single();
        if (updatedRule) tunedRule = mapRuleRow(updatedRule);
      }

      return { alert: mapAlertRow(updated), tunedRule };
    }

    if (siteId) {
      const existing = db.getAlerts(siteId).find((a) => a.id === alertId);
      if (!existing) throw new Error(`Alert not found: ${alertId}`);
    }
    return db.triageAlert(alertId, status, notes, reviewerName);
  }

  // --- Cameras ---
  public async getCameras(siteId?: string): Promise<Camera[]> {
    if (supabaseAdmin) {
      let query = supabaseAdmin.from('cameras').select('*').order('created_at', { ascending: true });
      if (siteId) query = query.eq('site_id', siteId);
      const { data, error } = await query;
      if (!error && data) return data.map(mapCameraRow);
    }
    return db.getCameras(siteId);
  }

  public async createCamera(cam: Camera): Promise<Camera> {
    if (supabaseAdmin) {
      const { data, error } = await supabaseAdmin
        .from('cameras')
        .insert({
          id: cam.id,
          site_id: cam.siteId,
          name: cam.name,
          brand: cam.brand,
          ip_address: cam.ipAddress,
          port: cam.port,
          channel: cam.channel,
          stream_type: cam.streamType,
          rtsp_url: cam.rtspUrl,
          location: cam.location,
          resolution: cam.resolution,
          fps: cam.fps,
          zone_points: cam.zonePoints || [],
          status: cam.status,
          last_heartbeat: cam.lastHeartbeat,
        })
        .select()
        .single();
      if (!error && data) return mapCameraRow(data);
      console.error('[Store] Supabase insert camera error:', error?.message);
    }
    return db.createCamera(cam);
  }

  public async updateCamera(id: string, updates: Partial<Camera>, siteId?: string): Promise<Camera> {
    if (supabaseAdmin) {
      const patch: Record<string, any> = {};
      if (updates.name !== undefined) patch.name = updates.name;
      if (updates.brand !== undefined) patch.brand = updates.brand;
      if (updates.ipAddress !== undefined) patch.ip_address = updates.ipAddress;
      if (updates.port !== undefined) patch.port = updates.port;
      if (updates.channel !== undefined) patch.channel = updates.channel;
      if (updates.streamType !== undefined) patch.stream_type = updates.streamType;
      if (updates.rtspUrl !== undefined) patch.rtsp_url = updates.rtspUrl;
      if (updates.location !== undefined) patch.location = updates.location;
      if (updates.status !== undefined) patch.status = updates.status;
      if (updates.lastHeartbeat !== undefined) patch.last_heartbeat = updates.lastHeartbeat;
      if (updates.zonePoints !== undefined) patch.zone_points = updates.zonePoints;

      let query = supabaseAdmin.from('cameras').update(patch).eq('id', id);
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
    return db.updateCamera(id, updates);
  }

  public async deleteCamera(id: string, siteId?: string): Promise<boolean> {
    if (supabaseAdmin) {
      let query = supabaseAdmin.from('cameras').delete().eq('id', id);
      if (siteId) query = query.eq('site_id', siteId);
      const { error } = await query;
      return !error;
    }
    if (siteId) {
      const cam = db.getCameras(siteId).find((c) => c.id === id);
      if (!cam) return false;
    }
    return db.deleteCamera(id);
  }

  // --- Rules ---
  public async getRules(siteId?: string): Promise<SecurityRule[]> {
    if (supabaseAdmin) {
      let query = supabaseAdmin.from('security_rules').select('*').order('id', { ascending: true });
      if (siteId) query = query.eq('site_id', siteId);
      const { data, error } = await query;
      if (!error && data) return data.map(mapRuleRow);
    }
    return db.getRules();
  }

  public async updateRule(id: string, updates: Partial<SecurityRule>, siteId?: string): Promise<SecurityRule> {
    if (supabaseAdmin) {
      const patch: Record<string, any> = { updated_at: new Date().toISOString() };
      if (updates.name !== undefined) patch.name = updates.name;
      if (updates.enabled !== undefined) patch.enabled = updates.enabled;
      if (updates.cameraIds !== undefined) patch.camera_ids = updates.cameraIds;
      if (updates.activeHours !== undefined) patch.active_hours = updates.activeHours;
      if (updates.sensitivity !== undefined) patch.sensitivity = updates.sensitivity;
      if (updates.cooldownSeconds !== undefined) patch.cooldown_seconds = updates.cooldownSeconds;
      if (updates.alertChannels !== undefined) patch.alert_channels = updates.alertChannels;

      let query = supabaseAdmin.from('security_rules').update(patch).eq('id', id);
      if (siteId) query = query.eq('site_id', siteId);
      const { data, error } = await query.select().maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) throw new Error(`Rule not found: ${id}`);
      return mapRuleRow(data);
    }
    return db.updateRule(id, updates);
  }

  // --- Sites ---
  public async getSites(siteId?: string): Promise<CustomerSite[]> {
    if (supabaseAdmin) {
      let query = supabaseAdmin.from('sites').select('*').order('created_at', { ascending: false });
      if (siteId) query = query.eq('id', siteId);
      const { data, error } = await query;
      if (!error && data) return data.map(mapSiteRow);
    }
    const sites = db.getSites();
    return siteId ? sites.filter((s) => s.id === siteId) : sites;
  }

  public async updateSite(id: string, updates: Partial<CustomerSite>): Promise<CustomerSite> {
    if (supabaseAdmin) {
      const patch: Record<string, any> = {};
      if (updates.name !== undefined) patch.name = updates.name;
      if (updates.status !== undefined) patch.status = updates.status;
      if (updates.cameraCount !== undefined) patch.camera_count = updates.cameraCount;
      if (updates.lastAgentHeartbeat !== undefined) patch.last_agent_heartbeat = updates.lastAgentHeartbeat;
      if (updates.deviceFingerprint !== undefined) patch.device_fingerprint = updates.deviceFingerprint;
      const { data, error } = await supabaseAdmin.from('sites').update(patch).eq('id', id).select().maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) throw new Error(`Site not found: ${id}`);
      return mapSiteRow(data);
    }
    return db.updateSite(id, updates);
  }

  // --- Leads & Activation Codes ---
  public async getLeads(installerId?: string): Promise<InstallerLead[]> {
    if (supabaseAdmin) {
      let query = supabaseAdmin.from('installer_leads').select('*').order('created_at', { ascending: false });
      if (installerId) query = query.eq('installer_id', installerId);
      const { data, error } = await query;
      if (!error && data) {
        return data.map((r: any) => ({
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
    }
    const all = db.getLeads();
    return installerId ? all.filter((l) => l.installerId === installerId) : all;
  }

  public async createLead(lead: InstallerLead): Promise<InstallerLead> {
    if (supabaseAdmin) {
      const { data, error } = await supabaseAdmin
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
      if (!error && data) return { ...lead, createdAt: (data.created_at || '').slice(0, 10) };
    }
    return db.createLead(lead);
  }

  public async updateLead(id: string, updates: Partial<InstallerLead>): Promise<InstallerLead> {
    if (supabaseAdmin) {
      const patch: Record<string, any> = {};
      if (updates.status !== undefined) patch.status = updates.status;
      if (updates.notes !== undefined) patch.notes = updates.notes;
      if (updates.monthlyCommission !== undefined) patch.monthly_commission = updates.monthlyCommission;
      const { data, error } = await supabaseAdmin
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
    if (supabaseAdmin) {
      const { data, error } = await supabaseAdmin
        .from('activation_codes')
        .select('*')
        .order('created_at', { ascending: false });
      if (!error && data) {
        return data.map((r: any) => ({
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
    }
    return db.getActivationCodes();
  }

  public async createActivationCode(code: ActivationCode): Promise<ActivationCode> {
    if (supabaseAdmin) {
      await supabaseAdmin.from('activation_codes').insert({
        id: code.id,
        code: code.code,
        site_id: code.siteId,
        site_name: code.siteName,
        installer_id: code.installerId,
        status: code.status,
      });
    }
    return db.createActivationCode(code);
  }

  public async revokeActivationCode(id: string): Promise<boolean> {
    if (supabaseAdmin) {
      await supabaseAdmin.from('activation_codes').update({ status: 'revoked' }).eq('id', id);
    }
    return db.revokeActivationCode(id);
  }

  public async verifyActivationCode(
    codeStr: string,
    fingerprint: string
  ): Promise<{ valid: boolean; site?: CustomerSite; error?: string }> {
    if (supabaseAdmin) {
      if (!codeStr) return { valid: false, error: 'Activation code is required' };
      const { data: code } = await supabaseAdmin
        .from('activation_codes')
        .select('*')
        .eq('code', codeStr)
        .maybeSingle();

      if (code) {
        if (code.status === 'revoked' || code.status === 'expired') {
          return { valid: false, error: `Activation code is ${code.status}` };
        }
        if (code.device_fingerprint && code.device_fingerprint !== fingerprint) {
          return { valid: false, error: 'Device hardware fingerprint mismatch' };
        }
        if (!code.device_fingerprint) {
          await supabaseAdmin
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

      const { data: siteRow } = await supabaseAdmin
        .from('sites')
        .select('*')
        .eq('activation_code', codeStr)
        .maybeSingle();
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

  public async recordAgentHeartbeat(siteId: string, fingerprint: string, cpu: number, fps: number): Promise<void> {
    if (supabaseAdmin) {
      await supabaseAdmin.from('agent_heartbeats').upsert({
        site_id: siteId,
        fingerprint,
        cpu,
        fps,
        online: true,
        last_seen: new Date().toISOString(),
      });
      await supabaseAdmin
        .from('sites')
        .update({ last_agent_heartbeat: 'Just now', device_fingerprint: fingerprint })
        .eq('id', siteId);
      return;
    }
    db.recordAgentHeartbeat(siteId, fingerprint, cpu, fps);
  }

  // --- Push Subscriptions ---
  public async getPushSubscriptions(siteId?: string): Promise<PushSubscriptionRecord[]> {
    if (supabaseAdmin) {
      let query = supabaseAdmin.from('push_subscriptions').select('*');
      if (siteId) query = query.eq('site_id', siteId);
      const { data, error } = await query;
      if (!error && data) {
        return data.map((r: any) => ({
          id: r.id,
          siteId: r.site_id,
          endpoint: r.endpoint,
          p256dh: r.p256dh,
          auth: r.auth,
        }));
      }
    }
    return db.getPushSubscriptions(siteId);
  }

  public async upsertPushSubscription(sub: PushSubscriptionRecord): Promise<PushSubscriptionRecord> {
    if (supabaseAdmin) {
      await supabaseAdmin.from('push_subscriptions').upsert(
        {
          id: sub.id,
          site_id: sub.siteId,
          endpoint: sub.endpoint,
          p256dh: sub.p256dh,
          auth: sub.auth,
        },
        { onConflict: 'endpoint' }
      );
      return sub;
    }
    return db.upsertPushSubscription(sub);
  }

  public async deletePushSubscription(endpoint: string): Promise<void> {
    if (supabaseAdmin) {
      await supabaseAdmin.from('push_subscriptions').delete().eq('endpoint', endpoint);
      return;
    }
    db.deletePushSubscription(endpoint);
  }

  // --- Vehicles & Suspects ---
  public async getVehicles(siteId?: string): Promise<VehicleRecord[]> {
    if (supabaseAdmin) {
      let query = supabaseAdmin.from('vehicles').select('*').order('created_at', { ascending: false });
      if (siteId) query = query.eq('site_id', siteId);
      const { data, error } = await query;
      if (!error && data) {
        return data.map((r: any) => ({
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
    }
    return db.getVehicles(siteId);
  }

  public async createVehicle(veh: VehicleRecord): Promise<VehicleRecord> {
    if (supabaseAdmin) {
      await supabaseAdmin.from('vehicles').insert({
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
      return veh;
    }
    return db.createVehicle(veh);
  }

  public async deleteVehicle(id: string, siteId?: string): Promise<boolean> {
    if (supabaseAdmin) {
      let q = supabaseAdmin.from('vehicles').delete().eq('id', id);
      if (siteId) q = q.eq('site_id', siteId);
      const { error } = await q;
      return !error;
    }
    return db.deleteVehicle(id);
  }

  public async getSuspects(siteId?: string): Promise<SuspectRecord[]> {
    if (supabaseAdmin) {
      let query = supabaseAdmin.from('suspects').select('*').order('created_at', { ascending: false });
      if (siteId) query = query.eq('site_id', siteId);
      const { data, error } = await query;
      if (!error && data) {
        return data.map((r: any) => ({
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
    }
    return db.getSuspects(siteId);
  }

  public async createSuspect(sus: SuspectRecord): Promise<SuspectRecord> {
    if (supabaseAdmin) {
      await supabaseAdmin.from('suspects').insert({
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
      return sus;
    }
    return db.createSuspect(sus);
  }

  public async deleteSuspect(id: string, siteId?: string): Promise<boolean> {
    if (supabaseAdmin) {
      let q = supabaseAdmin.from('suspects').delete().eq('id', id);
      if (siteId) q = q.eq('site_id', siteId);
      const { error } = await q;
      return !error;
    }
    return db.deleteSuspect(id);
  }

  // --- Audit Logs ---
  public async getAuditLogs(siteId?: string): Promise<AuditLog[]> {
    if (supabaseAdmin) {
      let query = supabaseAdmin.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(200);
      if (siteId) query = query.eq('site_id', siteId);
      const { data, error } = await query;
      if (!error && data) {
        return data.map((r: any) => ({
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
    }
    return db.getAuditLogs();
  }

  public async createAuditLog(log: AuditLog, siteId?: string): Promise<AuditLog> {
    if (supabaseAdmin) {
      await supabaseAdmin.from('audit_logs').insert({
        id: log.id,
        site_id: siteId || null,
        actor_email: log.actorEmail,
        actor_role: log.actorRole,
        action: log.action,
        target: log.target,
        ip_address: log.ipAddress,
        details: log.details,
      });
      return log;
    }
    return db.createAuditLog(log);
  }

  // --- Notification Settings ---
  public async getNotifications(siteId: string = 'site-01'): Promise<NotificationSetting> {
    if (supabaseAdmin) {
      const { data } = await supabaseAdmin
        .from('notification_settings')
        .select('*')
        .eq('site_id', siteId)
        .maybeSingle();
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
          telegramBotToken: data.telegram_bot_token_enc || '',
          telegramChatId: data.telegram_chat_id || '',
          emergencyContacts: Array.isArray(data.emergency_contacts) ? data.emergency_contacts : [],
        };
      }
    }
    return db.getNotifications();
  }

  public async updateNotifications(updates: Partial<NotificationSetting>, siteId: string = 'site-01'): Promise<NotificationSetting> {
    const current = await this.getNotifications(siteId);
    const merged: NotificationSetting = { ...current, ...updates };
    if (supabaseAdmin) {
      await supabaseAdmin.from('notification_settings').upsert({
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
        telegram_bot_token_enc: merged.telegramBotToken || '',
        telegram_chat_id: merged.telegramChatId || '',
        emergency_contacts: merged.emergencyContacts || [],
        updated_at: new Date().toISOString(),
      });
      return merged;
    }
    return db.updateNotifications(updates);
  }
}

export const store = new UnifiedStore();
