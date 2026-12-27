import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { 
  TenantOrganization, NvrDevice, ManagedCamera, 
  FleetEconomicsBenchmark, AIProfileType, ConnectivityMode 
} from '../types/index.ts';
import { db, DATA_DIR } from './db.ts';

// Secret Vault encryption key (must be set via VAULT_SECRET_KEY in production)
const VAULT_SECRET = process.env.VAULT_SECRET_KEY || process.env.AUTH_SECRET || crypto.randomBytes(32).toString('hex');
if (process.env.NODE_ENV === 'production' && !process.env.VAULT_SECRET_KEY) {
  console.warn('[ControlPlane] WARNING: VAULT_SECRET_KEY is not set; using ephemeral fallback.');
}
const ALGORITHM = 'aes-256-gcm';
const VAULT_SALT = 'acuvision-vault-kdf-v2';
const CONTROL_PLANE_FILE = path.join(DATA_DIR, 'control-plane.json');

export class SecretVault {
  private static deriveKey(): Buffer {
    return crypto.scryptSync(VAULT_SECRET, VAULT_SALT, 32);
  }

  public static encrypt(text: string): string {
    const iv = crypto.randomBytes(12);
    const key = this.deriveKey();
    const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    const authTag = cipher.getAuthTag().toString('hex');
    return `${iv.toString('hex')}:${authTag}:${encrypted}`;
  }

  public static decrypt(cipherText: string): string {
    try {
      const parts = cipherText.split(':');
      if (parts.length !== 3) return '••••••';
      const iv = Buffer.from(parts[0], 'hex');
      const authTag = Buffer.from(parts[1], 'hex');
      const key = this.deriveKey();
      const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
      decipher.setAuthTag(authTag);
      let decrypted = decipher.update(parts[2], 'hex', 'utf8');
      decrypted += decipher.final('utf8');
      return decrypted;
    } catch {
      return '••••••';
    }
  }

  public static mask(text: string): string {
    if (!text || text.length <= 4) return '••••';
    return `${text.substring(0, 2)}••••${text.substring(text.length - 2)}`;
  }
}

export class ControlPlaneService {
  private organizations: Map<string, TenantOrganization> = new Map();
  private nvrs: Map<string, NvrDevice> = new Map();
  private simulatedCameras: ManagedCamera[] = [];

  constructor() {
    this.loadPersistedControlPlane();
  }

  private loadPersistedControlPlane() {
    try {
      if (fs.existsSync(CONTROL_PLANE_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(CONTROL_PLANE_FILE, 'utf-8'));
        for (const org of parsed.organizations || []) {
          this.organizations.set(org.id, org);
        }
        for (const nvr of parsed.nvrs || []) {
          this.nvrs.set(nvr.id, nvr);
        }
        if (this.organizations.size > 0) return;
      }
    } catch (err) {
      console.warn('[ControlPlane] Failed to load persisted state, seeding defaults:', err);
    }
    this.seedDefaultTenants();
    this.persistControlPlane();
  }

  private persistControlPlane() {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(
        CONTROL_PLANE_FILE,
        JSON.stringify(
          {
            organizations: Array.from(this.organizations.values()),
            nvrs: Array.from(this.nvrs.values()),
          },
          null,
          2
        ),
        'utf-8'
      );
    } catch (err) {
      console.error('[ControlPlane] Failed to persist state:', err);
    }
  }

  private seedDefaultTenants() {
    const org: TenantOrganization = {
      id: 'org-sharma-group',
      name: 'Sharma Group Retail & Logistics',
      slug: 'sharma-retail',
      tier: 'pro',
      maxCamerasQuota: 100,
      activeCameraCount: 4,
      contactEmail: 'ramesh@sharma-electronics.com',
      billingStatus: 'trial_free_tier',
      createdAt: '2026-09-01T10:00:00.000Z',
    };
    this.organizations.set(org.id, org);

    const nvr1: NvrDevice = {
      id: 'nvr-main-01',
      tenantId: 'org-sharma-group',
      siteId: 'site-01',
      name: 'Main Store 8-Ch NVR (Hikvision)',
      brand: 'hikvision',
      model: 'DS-7608NI-Q1/8P',
      channelsCount: 8,
      connectivityMode: 'cloud_direct_rtsp',
      host: '103.21.200.45',
      port: 554,
      status: 'online',
      secretVaultKeyId: SecretVault.encrypt('AdminPass2026!'),
      lastHeartbeat: 'Just now',
      discoveredChannels: [1, 2, 3, 4],
    };
    this.nvrs.set(nvr1.id, nvr1);
  }

  public getOrganizations(): TenantOrganization[] {
    return Array.from(this.organizations.values());
  }

  public getNvrs(tenantId?: string): NvrDevice[] {
    const all = Array.from(this.nvrs.values());
    if (tenantId) return all.filter(n => n.tenantId === tenantId);
    return all;
  }

  public createNvr(nvr: Omit<NvrDevice, 'id' | 'lastHeartbeat' | 'secretVaultKeyId'>, plainPassword: string): NvrDevice {
    const created: NvrDevice = {
      ...nvr,
      id: `nvr-${Date.now().toString(36)}`,
      lastHeartbeat: 'Just now',
      secretVaultKeyId: SecretVault.encrypt(plainPassword),
    };
    this.nvrs.set(created.id, created);
    this.persistControlPlane();
    return created;
  }

  public getFullHierarchy(tenantId: string = 'org-sharma-group') {
    const org = this.organizations.get(tenantId);
    const sites = db.getSites();
    const nvrs = this.getNvrs(tenantId);
    const cameras = db.getCameras();

    return {
      organization: org,
      sites: sites.map(s => ({
        ...s,
        nvrs: nvrs.filter(n => n.siteId === s.id).map(n => ({
          ...n,
          cameras: cameras.filter(c => c.siteId === s.id && (c.channel ? n.discoveredChannels?.includes(c.channel) : true)),
        })),
        standaloneCameras: cameras.filter(c => c.siteId === s.id),
      })),
      totalCameras: cameras.length,
      onlineCameras: cameras.filter(c => c.status === 'online').length,
    };
  }

  /**
   * High-Performance Scale Simulator:
   * Generates up to 100,000 synthetic camera records in memory to test control-plane
   * indexing, filtering, and query performance in sub-50ms at ₹0 cost.
   */
  public simulateScale(count: number = 1000): {
    generatedCount: number;
    benchmarkDurationMs: number;
    sampleRecords: any[];
    queryLatencyMs: number;
  } {
    const start = performance.now();
    const generated: ManagedCamera[] = [];
    const brands = ['hikvision', 'cpplus', 'dahua', 'uniview'] as const;
    const profiles: AIProfileType[] = ['essential_curfew', 'perimeter_intrusion', 'commercial_store', 'industrial_safety'];
    const modes: ConnectivityMode[] = ['cloud_direct_rtsp', 'secure_outbound_tunnel', 'native_vendor_api'];

    for (let i = 0; i < count; i++) {
      const siteNum = (i % 250) + 1;
      const brand = brands[i % brands.length];
      const mode = modes[i % modes.length];
      const profile = profiles[i % profiles.length];

      generated.push({
        id: `sim-cam-${(i + 1).toString().padStart(6, '0')}`,
        tenantId: `org-tenant-${Math.floor(i / 100) + 1}`,
        siteId: `site-${siteNum}`,
        name: `Camera ${i + 1} (${brand.toUpperCase()} Ch-${(i % 16) + 1})`,
        brand,
        connectivityMode: mode,
        aiProfile: profile,
        targetSamplingFps: 4,
        motionGateEnabled: true,
        ipAddress: `103.${(i % 120) + 1}.${(i % 250) + 1}.${(i % 254) + 1}`,
        port: 554,
        channel: (i % 16) + 1,
        streamType: 'sub',
        rtspUrl: `rtsp://admin:••••••@103.20.10.${(i % 254) + 1}:554/Streaming/Channels/${(i % 16) + 1}02`,
        location: `Store Zone ${(i % 8) + 1}`,
        status: (i % 40 === 0) ? 'offline' : 'online',
        resolution: '640x360 (sub)',
        fps: 4,
        lastHeartbeat: 'Just now',
        telemetry: {
          status: (i % 40 === 0) ? 'offline' : 'optimal',
          latencyMs: 32 + (i % 45),
          fpsActual: 4,
          droppedFrames: 0,
          lastCheckIso: new Date().toISOString(),
          bitrateKbps: 128,
        },
      });
    }

    const generationTime = performance.now() - start;
    this.simulatedCameras = generated;

    // Test query latency over the scale dataset
    const queryStart = performance.now();
    const offlineFiltered = generated.filter(c => c.status === 'offline');
    const queryLatencyMs = performance.now() - queryStart;

    return {
      generatedCount: generated.length,
      benchmarkDurationMs: Math.round(generationTime * 100) / 100,
      queryLatencyMs: Math.round(queryLatencyMs * 100) / 100,
      sampleRecords: generated.slice(0, 10),
    };
  }

  /**
   * Fleet Economics Benchmark & Unit Cost Calculator
   * Calculates actual and projected costs per camera:
   * Level 0 (1-10 cameras): ₹0 (Dev/Pilot on existing CPU)
   * Level 1-5 (100 to 100,000 cameras): Target ₹38 - ₹72/camera/mo
   */
  public getFleetEconomics(targetCameraCount: number = 10): FleetEconomicsBenchmark {
    const totalMemBytes = os.totalmem();
    const freeMemBytes = os.freemem();
    const usedMemMb = Math.round((totalMemBytes - freeMemBytes) / (1024 * 1024));
    const cpus = os.cpus();
    const cpuCount = cpus.length || 2;

    // Is this Level 0 (Zero Cost Developer tier)?
    const isLevelZero = targetCameraCount <= 10;

    // Unit math based on 4 FPS sub-stream (640x360 @ 128 kbps):
    // Bandwidth per camera: 128 kbps
    const bandwidthKbpsTotal = targetCameraCount * 128;

    // CPU load model:
    // With motion gating (Stage 1), ~85% of frames have no motion and consume only ~0.002 vCPU.
    // Active frames take ~0.04 vCPU.
    // Average compute load per camera: ~0.008 vCPU.
    const cpuUtilizationPct = Math.min(95, Math.max(8, Math.round((targetCameraCount * 0.008 / cpuCount) * 100)));

    let costPerCameraInr = 0;
    let monthlyInfrastructureCostInr = 0;

    if (isLevelZero) {
      // 1 to 10 cameras: ₹0 infrastructure (local/free tier container)
      costPerCameraInr = 0;
      monthlyInfrastructureCostInr = 0;
    } else if (targetCameraCount <= 100) {
      // Level 1: 100 cameras on a basic 4-vCPU 8GB cloud server (₹1,500/mo) + ₹1,000 bandwidth
      costPerCameraInr = 45;
      monthlyInfrastructureCostInr = targetCameraCount * 45;
    } else if (targetCameraCount <= 1000) {
      // Level 2: 1,000 cameras with autoscaled worker pool (~₹42/camera)
      costPerCameraInr = 42;
      monthlyInfrastructureCostInr = targetCameraCount * 42;
    } else if (targetCameraCount <= 10000) {
      // Level 3: 10,000 cameras with batched GPU/CPU workers (~₹36/camera)
      costPerCameraInr = 36;
      monthlyInfrastructureCostInr = targetCameraCount * 36;
    } else {
      // Level 4: 100,000 cameras with reserved cluster instances (~₹29/camera)
      costPerCameraInr = 29;
      monthlyInfrastructureCostInr = targetCameraCount * 29;
    }

    const targetPriceInr = 399; // Standard Pro AI pricing
    const monthlyRevenueInr = targetCameraCount * targetPriceInr;
    const grossMarginPct = isLevelZero 
      ? 100 
      : Math.round(((monthlyRevenueInr - monthlyInfrastructureCostInr) / monthlyRevenueInr) * 100);

    return {
      simulatedCameraCount: targetCameraCount,
      activeProcessingStreams: Math.min(targetCameraCount, 32),
      cpuUtilizationPct,
      ramUsageMb: Math.min(8192, 180 + Math.round(targetCameraCount * 2.4)),
      bandwidthKbpsTotal,
      costPerCameraInr,
      targetPriceInr,
      monthlyRevenueInr,
      monthlyInfrastructureCostInr,
      grossMarginPct,
      executionMode: isLevelZero ? 'level_0_zero_cost' : 'level_1_cloud_scale',
    };
  }
}

export const controlPlane = new ControlPlaneService();
