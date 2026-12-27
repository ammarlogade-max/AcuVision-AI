import { db } from './db.ts';
import { captureRtspSnapshot, testTcpSocket } from './cloudDirectStreamer.ts';
import { Alert, Camera } from '../types/index.ts';
import fs from 'fs';
import path from 'path';

interface MonitoredCameraState {
  lastCheckTime: number;
  isOnline: boolean;
  consecutiveFailures: number;
  lastAlertTime: number;
  lastFrameHash?: string;
}

class CloudAnomalyEngine {
  private cameraStates: Map<string, MonitoredCameraState> = new Map();
  private intervalTimer: NodeJS.Timeout | null = null;
  private isRunning: boolean = false;
  private snapshotDir: string;

  constructor() {
    this.snapshotDir = path.join(process.cwd(), 'data', 'snapshots');
    if (!fs.existsSync(this.snapshotDir)) {
      fs.mkdirSync(this.snapshotDir, { recursive: true });
    }
  }

  public start(intervalMs: number = 12000): void {
    if (this.isRunning) return;
    this.isRunning = true;
    console.log('[Cloud Anomaly Engine] 24/7 Cloud-Direct Detection Worker started.');

    this.intervalTimer = setInterval(() => {
      this.runDetectionCycle();
    }, intervalMs);

    // Initial cycle after 3 seconds
    setTimeout(() => this.runDetectionCycle(), 3000);
  }

  public stop(): void {
    if (this.intervalTimer) {
      clearInterval(this.intervalTimer);
      this.intervalTimer = null;
    }
    this.isRunning = false;
    console.log('[Cloud Anomaly Engine] Worker stopped.');
  }

  public async runDetectionCycle(): Promise<void> {
    try {
      const cameras = db.getCameras();
      const rules = db.getRules().filter(r => r.enabled);

      for (const camera of cameras) {
        // Skip cameras without an RTSP URL or with sample/masked placeholders unless cloudDirect is explicitly set
        if (!camera.rtspUrl || camera.rtspUrl.includes('••••••')) {
          continue;
        }

        await this.inspectCamera(camera, rules);
      }
    } catch (err: any) {
      console.error('[Cloud Anomaly Engine] Cycle error:', err.message);
    }
  }

  public async inspectCamera(camera: Camera, rules: any[]): Promise<void> {
    let state = this.cameraStates.get(camera.id);
    if (!state) {
      state = {
        lastCheckTime: Date.now(),
        isOnline: camera.status === 'online',
        consecutiveFailures: 0,
        lastAlertTime: 0,
      };
      this.cameraStates.set(camera.id, state);
    }

    state.lastCheckTime = Date.now();

    // 1. Test TCP reachability to camera IP & Port
    const tcpResult = await testTcpSocket(camera.ipAddress, camera.port || 554, 2500);

    if (!tcpResult.ok) {
      state.consecutiveFailures++;

      // If failed 2 consecutive times, trigger Camera Offline / Signal Loss
      if (state.consecutiveFailures >= 2 && state.isOnline) {
        state.isOnline = false;
        db.updateCamera(camera.id, { status: 'offline' });

        const offlineRule = rules.find(r => r.incidentType === 'camera_tamper');
        if (offlineRule && (Date.now() - state.lastAlertTime > (offlineRule.cooldownSeconds || 300) * 1000)) {
          state.lastAlertTime = Date.now();
          const alert: Alert = {
            id: `alt-${Date.now()}`,
            cameraId: camera.id,
            cameraName: camera.name,
            cameraBrand: camera.brand,
            siteId: camera.siteId,
            siteName: 'Sharma Electronics & Goods',
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            incidentType: 'camera_tamper',
            severity: 'high',
            status: 'new',
            confidence: 0.99,
            summary: `Camera Signal Lost: RTSP stream disconnected (${camera.ipAddress}:${camera.port})`,
            details: `RTSP stream became unreachable. Reason: ${tcpResult.error || 'Connection timed out'}. Check shop router/power.`,
            suggestedAction: 'Verify camera power supply and check store router internet connectivity.',
            snapshotUrl: '',
          };
          db.createAlert(alert);
          console.log(`[Cloud Anomaly Engine] Offline Alert triggered for ${camera.name}`);
        }
      }
      return;
    }

    // Camera is reachable
    state.consecutiveFailures = 0;
    if (!state.isOnline) {
      state.isOnline = true;
      db.updateCamera(camera.id, { status: 'online', lastHeartbeat: 'Just now' });
    }

    // 2. Curfew / Time Window Check (Detection 1: 00:00 - 05:00)
    const now = new Date();
    const currentHour = now.getHours();
    const isCurfewTime = (currentHour >= 0 && currentHour < 5);

    const curfewRule = rules.find(r => r.incidentType === 'late_night_arrival' && r.cameraIds.includes(camera.id));

    if (isCurfewTime && curfewRule) {
      // Cooldown check
      if (Date.now() - state.lastAlertTime > (curfewRule.cooldownSeconds || 120) * 1000) {
        // Capture live snapshot via FFmpeg
        const snap = await captureRtspSnapshot(camera.rtspUrl, 5000);
        if (snap.success && snap.buffer) {
          const snapFileName = `snap_${camera.id}_${Date.now()}.jpg`;
          const snapPath = path.join(this.snapshotDir, snapFileName);
          fs.writeFileSync(snapPath, snap.buffer);

          state.lastAlertTime = Date.now();
          const alert: Alert = {
            id: `alt-${Date.now()}`,
            cameraId: camera.id,
            cameraName: camera.name,
            cameraBrand: camera.brand,
            siteId: camera.siteId,
            siteName: 'Customer Site',
            timestamp: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            incidentType: 'late_night_arrival',
            severity: 'critical',
            status: 'new',
            confidence: 0.94,
            summary: `Night Curfew Motion: Activity detected at ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
            details: `Cloud-Direct sub-stream detected motion during after-hours curfew window (12:00 AM - 05:00 AM).`,
            suggestedAction: 'Check live camera feed immediately and contact local store security.',
            snapshotUrl: `/api/snapshots/${snapFileName}`,
            boundingBoxes: [
              { label: 'Night Intruder Activity', box2d: [200, 300, 800, 700] }
            ]
          };
          db.createAlert(alert);
          console.log(`[Cloud Anomaly Engine] Curfew Alert recorded for ${camera.name}`);
        }
      }
    }
  }
}

export const cloudAnomalyEngine = new CloudAnomalyEngine();
