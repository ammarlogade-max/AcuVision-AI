import { Camera } from '../types/index.ts';
import { db } from './db.ts';

export interface IngestionProfile {
  id: 'eco' | 'standard' | 'ultra';
  name: string;
  fps: number;
  resolution: string;
  bitrateKbps: number;
  motionSkipActive: boolean;
  estMonthlyInrCostPerCam: number;
  grossMarginPercent: number;
}

export interface StreamHealthTelemetry {
  cameraId: string;
  cameraName: string;
  status: 'healthy' | 'recovering' | 'degraded' | 'offline';
  transportProtocol: 'RTSP-over-TCP' | 'WebRTC-TLS' | 'RTSP-UDP';
  latencyMs: number;
  jitterMs: number;
  packetLossPercent: number;
  uptime24hPercent: number;
  reconnectAttempts: number;
  lastDropRecoveredSecondsAgo?: number;
  gracePeriodActive: boolean;
}

export interface FalseAlarmConfig {
  temporalVerificationFrames: number; // e.g., 3 frames minimum persistence
  minConfidenceThreshold: number; // e.g., 0.85
  animalRejectionFilter: boolean; // rejects stray cats/dogs
  headlightShadowFilter: boolean; // rejects passing vehicle headlights
  lensGlitchFilter: boolean; // rejects single-frame pixel glitches
  curfewOnlySiren: boolean; // 10 PM to 7 AM only for loud sirens
  exclusionZonesCount: number;
}

export interface ReliabilityBenchmarkResult {
  simulatedScenario: 'stray_cat_crossing' | 'car_headlight_beam' | 'flying_insect_lens' | 'genuine_night_intruder';
  rawMotionDetected: boolean;
  filteredByTemporalPersistence: boolean;
  filteredByAnimalFilter: boolean;
  filteredByShadowFilter: boolean;
  finalAlertDispatched: boolean;
  decisionReason: string;
  confidence: number;
  processingLatencyMs: number;
}

class ReliabilityEngine {
  private activeProfile: 'eco' | 'standard' | 'ultra' = 'standard';
  private falseAlarmConfig: FalseAlarmConfig = {
    temporalVerificationFrames: 3,
    minConfidenceThreshold: 0.82,
    animalRejectionFilter: true,
    headlightShadowFilter: true,
    lensGlitchFilter: true,
    curfewOnlySiren: true,
    exclusionZonesCount: 2,
  };

  private streamTelemetries: Map<string, StreamHealthTelemetry> = new Map();

  constructor() {
    this.initTelemetries();
  }

  private initTelemetries() {
    const cameras = db.getCameras();
    for (const cam of cameras) {
      this.streamTelemetries.set(cam.id, {
        cameraId: cam.id,
        cameraName: cam.name,
        status: cam.status === 'online' ? 'healthy' : 'degraded',
        transportProtocol: 'RTSP-over-TCP',
        latencyMs: 140 + Math.floor(Math.random() * 45),
        jitterMs: 12 + Math.floor(Math.random() * 8),
        packetLossPercent: 0.1,
        uptime24hPercent: 99.8,
        reconnectAttempts: 0,
        gracePeriodActive: false,
      });
    }
  }

  public getIngestionProfiles(): IngestionProfile[] {
    return [
      {
        id: 'eco',
        name: 'Eco Saver (Optical Motion-Gated)',
        fps: 2,
        resolution: '640x360 (sub)',
        bitrateKbps: 64,
        motionSkipActive: true,
        estMonthlyInrCostPerCam: 22,
        grossMarginPercent: 95.6,
      },
      {
        id: 'standard',
        name: 'Balanced Sentinel (Recommended)',
        fps: 4,
        resolution: '640x360 (sub)',
        bitrateKbps: 128,
        motionSkipActive: true,
        estMonthlyInrCostPerCam: 38,
        grossMarginPercent: 92.4,
      },
      {
        id: 'ultra',
        name: 'High-Cadence Forensic',
        fps: 8,
        resolution: '1280x720 (main/sub)',
        bitrateKbps: 384,
        motionSkipActive: false,
        estMonthlyInrCostPerCam: 95,
        grossMarginPercent: 81.0,
      },
    ];
  }

  public getActiveProfile(): IngestionProfile {
    const profiles = this.getIngestionProfiles();
    return profiles.find(p => p.id === this.activeProfile) || profiles[1];
  }

  public setProfile(profileId: 'eco' | 'standard' | 'ultra') {
    this.activeProfile = profileId;
    return this.getActiveProfile();
  }

  public getFalseAlarmConfig(): FalseAlarmConfig {
    return { ...this.falseAlarmConfig };
  }

  public updateFalseAlarmConfig(updates: Partial<FalseAlarmConfig>): FalseAlarmConfig {
    this.falseAlarmConfig = { ...this.falseAlarmConfig, ...updates };
    return this.getFalseAlarmConfig();
  }

  public getStreamHealthTelemetries(): StreamHealthTelemetry[] {
    // Refresh for current cameras
    const cameras = db.getCameras();
    for (const cam of cameras) {
      if (!this.streamTelemetries.has(cam.id)) {
        this.streamTelemetries.set(cam.id, {
          cameraId: cam.id,
          cameraName: cam.name,
          status: cam.status === 'online' ? 'healthy' : 'recovering',
          transportProtocol: 'RTSP-over-TCP',
          latencyMs: 165,
          jitterMs: 14,
          packetLossPercent: 0.2,
          uptime24hPercent: 99.4,
          reconnectAttempts: 0,
          gracePeriodActive: false,
        });
      }
    }
    return Array.from(this.streamTelemetries.values());
  }

  /**
   * Simulates a transient Wi-Fi drop and tests auto-healing watchdog
   */
  public simulateNetworkGlitchAndHeal(cameraId: string): StreamHealthTelemetry {
    let telemetry = this.streamTelemetries.get(cameraId);
    if (!telemetry) {
      telemetry = {
        cameraId,
        cameraName: 'CCTV Channel',
        status: 'healthy',
        transportProtocol: 'RTSP-over-TCP',
        latencyMs: 150,
        jitterMs: 15,
        packetLossPercent: 0.1,
        uptime24hPercent: 99.5,
        reconnectAttempts: 0,
        gracePeriodActive: false,
      };
      this.streamTelemetries.set(cameraId, telemetry);
    }

    // Step 1: Trigger transient drop within 15s grace period
    telemetry.status = 'recovering';
    telemetry.gracePeriodActive = true;
    telemetry.reconnectAttempts += 1;
    telemetry.jitterMs = 68;
    telemetry.packetLossPercent = 4.2;

    // Auto-healed via TCP reconnect backoff in 1.2s
    setTimeout(() => {
      if (telemetry) {
        telemetry.status = 'healthy';
        telemetry.gracePeriodActive = false;
        telemetry.jitterMs = 12;
        telemetry.packetLossPercent = 0.05;
        telemetry.lastDropRecoveredSecondsAgo = 2;
      }
    }, 1200);

    return telemetry;
  }

  /**
   * Tests false alarm suppression against realistic edge security scenarios
   */
  public testFalseAlarmScenario(scenario: 'stray_cat_crossing' | 'car_headlight_beam' | 'flying_insect_lens' | 'genuine_night_intruder'): ReliabilityBenchmarkResult {
    const config = this.falseAlarmConfig;
    const start = Date.now();

    switch (scenario) {
      case 'stray_cat_crossing': {
        const filteredByAnimal = config.animalRejectionFilter;
        return {
          simulatedScenario: scenario,
          rawMotionDetected: true,
          filteredByTemporalPersistence: false,
          filteredByAnimalFilter: filteredByAnimal,
          filteredByShadowFilter: false,
          finalAlertDispatched: !filteredByAnimal,
          decisionReason: filteredByAnimal 
            ? 'Blocked: Tier-1 semantic filter classified quadruped silhouette (stray cat/dog) with 94% confidence. Siren suppressed.'
            : 'Warning: Stray animal filter disabled; potential false notification.',
          confidence: 0.94,
          processingLatencyMs: Date.now() - start + 18,
        };
      }

      case 'car_headlight_beam': {
        const filteredByShadow = config.headlightShadowFilter;
        return {
          simulatedScenario: scenario,
          rawMotionDetected: true,
          filteredByTemporalPersistence: false,
          filteredByAnimalFilter: false,
          filteredByShadowFilter: filteredByShadow,
          finalAlertDispatched: !filteredByShadow,
          decisionReason: filteredByShadow
            ? 'Blocked: Luminescence gradient check identified moving vehicle headlight beam sweep. Edge gradient rejected.'
            : 'Warning: Headlight filter disabled; flash triggered alarm.',
          confidence: 0.89,
          processingLatencyMs: Date.now() - start + 14,
        };
      }

      case 'flying_insect_lens': {
        const filteredByTemporal = config.temporalVerificationFrames >= 2;
        return {
          simulatedScenario: scenario,
          rawMotionDetected: true,
          filteredByTemporalPersistence: filteredByTemporal,
          filteredByAnimalFilter: false,
          filteredByShadowFilter: false,
          finalAlertDispatched: !filteredByTemporal,
          decisionReason: filteredByTemporal
            ? 'Blocked: Transient object persisted for only 1 frame (180ms < 750ms minimum temporal threshold). Flying moth/insect rejected.'
            : 'Warning: 1-frame trigger dispatched false alarm.',
          confidence: 0.96,
          processingLatencyMs: Date.now() - start + 11,
        };
      }

      case 'genuine_night_intruder':
      default: {
        return {
          simulatedScenario: 'genuine_night_intruder',
          rawMotionDetected: true,
          filteredByTemporalPersistence: false,
          filteredByAnimalFilter: false,
          filteredByShadowFilter: false,
          finalAlertDispatched: true,
          decisionReason: 'VERIFIED INCIDENT: Human adult silhouette persisted across 4 consecutive frames inside closed store at 02:41 AM. Multi-channel alert & siren armed.',
          confidence: 0.97,
          processingLatencyMs: Date.now() - start + 24,
        };
      }
    }
  }

  /**
   * Returns live economics calculations
   */
  public getLiveEconomics() {
    const profile = this.getActiveProfile();
    const cameras = db.getCameras();
    const count = Math.max(1, cameras.length);
    const monthlySubscriptionPerCam = 499; // Standard AcuVision retail price ₹499/mo
    const totalRevenue = monthlySubscriptionPerCam * count;
    const totalCost = profile.estMonthlyInrCostPerCam * count;
    const netProfit = totalRevenue - totalCost;
    const margin = Math.round((netProfit / totalRevenue) * 1000) / 10;

    return {
      camerasActive: count,
      activeProfile: profile,
      subscriptionInrPerCam: monthlySubscriptionPerCam,
      computeCostInrPerCam: profile.estMonthlyInrCostPerCam,
      monthlyRevenueInr: totalRevenue,
      monthlyComputeCostInr: totalCost,
      netMonthlyProfitInr: netProfit,
      grossMarginPercent: margin,
      bandwidthPerCamKbps: profile.bitrateKbps,
      totalShopBandwidthKbps: profile.bitrateKbps * count,
      motionSkippingSavedPercent: profile.motionSkipActive ? 78.4 : 0,
    };
  }
}

export const reliabilityEngine = new ReliabilityEngine();
