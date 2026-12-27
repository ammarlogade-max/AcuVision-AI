export type UserRole = 'super_admin' | 'installer' | 'customer' | 'viewer';

export type IncidentType =
  | 'accident'
  | 'late_night_arrival'
  | 'fighting'
  | 'stealing'
  | 'weapon'
  | 'loitering'
  | 'perimeter_intrusion'
  | 'camera_tamper'
  | 'fire_smoke'
  | 'face_concealment'
  | 'suspicious_package';

export type AlertSeverity = 'low' | 'medium' | 'high' | 'critical';

export type AlertStatus = 'new' | 'real' | 'false_alarm' | 'resolved';

export interface Camera {
  id: string;
  name: string;
  brand: 'hikvision' | 'cpplus' | 'dahua' | 'uniview' | 'axis' | 'other';
  ipAddress: string;
  port: number;
  channel: number;
  streamType: 'sub' | 'main';
  rtspUrl: string;
  location: string;
  status: 'online' | 'offline' | 'tampered';
  resolution: string;
  fps: number;
  lastHeartbeat: string;
  siteId: string;
  zonePoints?: Array<{ x: number; y: number }>;
}

export interface Alert {
  id: string;
  cameraId: string;
  cameraName: string;
  cameraBrand: 'hikvision' | 'cpplus' | 'dahua' | 'uniview' | 'axis' | 'other';
  siteId: string;
  siteName: string;
  timestamp: string;
  incidentType: IncidentType;
  severity: AlertSeverity;
  status: AlertStatus;
  confidence: number;
  summary: string;
  details: string;
  suggestedAction: string;
  snapshotUrl: string;
  clipDurationSeconds?: number;
  hasClip?: boolean;
  boundingBoxes?: Array<{
    label: string;
    box2d: [number, number, number, number]; // [ymin, xmin, ymax, xmax]
  }>;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNotes?: string;
}

export interface SecurityRule {
  id: string;
  name: string;
  incidentType: IncidentType;
  enabled: boolean;
  cameraIds: string[];
  activeHours: {
    start: string; // e.g. "00:00"
    end: string;   // e.g. "05:00"
    allDay?: boolean;
  };
  sensitivity: number; // 1-100
  cooldownSeconds: number; // e.g. 120
  alertChannels: {
    webPush: boolean;
    soundChime: boolean;
    email: boolean;
  };
}

export interface CustomerSite {
  id: string;
  name: string;
  ownerName: string;
  ownerPhone: string;
  ownerEmail: string;
  address: string;
  city: string;
  cameraCount: number;
  planName: string;
  monthlyFee: number;
  installerId: string;
  installerName: string;
  activationCode: string;
  deviceFingerprint?: string;
  status: 'active' | 'suspended' | 'pending_setup';
  createdAt: string;
  lastAgentHeartbeat: string;
  agentVersion: string;
  falseAlarmRate: number; // percentage
}

export interface InstallerLead {
  id: string;
  installerId: string;
  installerName: string;
  customerName: string;
  phone: string;
  siteType: 'retail_shop' | 'warehouse' | 'residence' | 'office' | 'factory';
  cameraCount: number;
  brand: 'hikvision' | 'cpplus' | 'mixed';
  status: 'pending' | 'approved' | 'rejected' | 'installed';
  monthlyCommission: number;
  notes: string;
  createdAt: string;
}

export interface ActivationCode {
  id: string;
  code: string; // e.g. "ACU-SIT-8492-X9"
  siteId: string;
  siteName: string;
  installerId: string;
  status: 'available' | 'activated' | 'revoked' | 'expired';
  deviceFingerprint?: string;
  createdAt: string;
  activatedAt?: string;
  expiresAt: string;
}

export interface AuditLog {
  id: string;
  timestamp: string;
  actorEmail: string;
  actorRole: UserRole;
  action: string;
  target: string;
  ipAddress: string;
  details: string;
}

export interface EmergencyContact {
  id: string;
  name: string;
  role: string;
  phone: string;
}

export interface NotificationSetting {
  webPushEnabled: boolean;
  soundAlertsEnabled: boolean;
  chimeSound: 'siren' | 'loud_siren' | 'strobe_klaxon' | 'bank_vault' | 'custom' | 'radar' | 'gentle' | 'chime' | string;
  criticalOnlyPush: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  recipientEmail: string;
  telegramEnabled?: boolean;
  telegramBotToken?: string;
  telegramChatId?: string;
  emergencyContacts?: EmergencyContact[];
}

// ==========================================
// PHASE Z21 & Z22: 100K SCALE CONTROL PLANE & CONNECTIVITY
// ==========================================

export type ConnectivityMode = 'cloud_direct_rtsp' | 'secure_outbound_tunnel' | 'native_vendor_api';

export type AIProfileType = 'essential_curfew' | 'perimeter_intrusion' | 'commercial_store' | 'industrial_safety';

export interface TenantOrganization {
  id: string;
  name: string;
  slug: string;
  tier: 'essential' | 'pro' | 'enterprise';
  maxCamerasQuota: number;
  activeCameraCount: number;
  contactEmail: string;
  billingStatus: 'trial_free_tier' | 'active' | 'past_due';
  createdAt: string;
}

export interface NvrDevice {
  id: string;
  tenantId: string;
  siteId: string;
  name: string;
  brand: 'hikvision' | 'cpplus' | 'dahua' | 'uniview' | 'axis' | 'generic_onvif';
  model?: string;
  channelsCount: number;
  connectivityMode: ConnectivityMode;
  host: string;
  port: number;
  status: 'online' | 'offline' | 'degraded';
  secretVaultKeyId: string;
  lastHeartbeat: string;
  discoveredChannels?: number[];
}

export interface HealthTelemetry {
  status: 'optimal' | 'degraded' | 'offline';
  latencyMs: number;
  fpsActual: number;
  droppedFrames: number;
  lastCheckIso: string;
  bitrateKbps: number;
}

export interface ManagedCamera extends Camera {
  tenantId: string;
  nvrId?: string;
  connectivityMode: ConnectivityMode;
  aiProfile: AIProfileType;
  targetSamplingFps: number;
  motionGateEnabled: boolean;
  telemetry: HealthTelemetry;
}

export interface FleetEconomicsBenchmark {
  simulatedCameraCount: number;
  activeProcessingStreams: number;
  cpuUtilizationPct: number;
  ramUsageMb: number;
  bandwidthKbpsTotal: number;
  costPerCameraInr: number;
  targetPriceInr: number;
  monthlyRevenueInr: number;
  monthlyInfrastructureCostInr: number;
  grossMarginPct: number;
  executionMode: 'level_0_zero_cost' | 'level_1_cloud_scale';
}

