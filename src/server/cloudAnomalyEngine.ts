import { store } from './store.ts';
import { captureRtspSnapshot, testTcpSocket } from './cloudDirectStreamer.ts';
import { analyzeSecurityFrame } from './incidentDetector.ts';
import { notificationDispatcher } from './notifications.ts';
import { DATA_DIR, db } from './db.ts';
import { Alert, Camera } from '../types/index.ts';
import crypto from 'crypto';

interface MonitoredCameraState {
  lastCheckTime: number;
  isOnline: boolean;
  consecutiveFailures: number;
  lastAlertTime: number;
  lastFrameSample?: Buffer;
}

/**
 * Computes normalized byte-difference score between two downsampled snapshot buffers.
 * Avoids firing unconditional curfew false alarms on completely static rooms.
 */
function computeFrameChangeScore(prev: Buffer | undefined, curr: Buffer): number {
  if (!prev || prev.length === 0 || curr.length === 0) return 100;
  const lenRatioDiff = Math.abs(prev.length - curr.length) / Math.max(prev.length, curr.length);
  const sampleCount = 128;
  let byteDiffSum = 0;
  const minLen = Math.min(prev.length, curr.length);
  const step = Math.max(1, Math.floor(minLen / sampleCount));
  let compared = 0;
  for (let i = 64; i < minLen; i += step) {
    byteDiffSum += Math.abs(prev[i] - curr[i]);
    compared++;
  }
  const avgDiff = compared > 0 ? byteDiffSum / compared : 0;
  return lenRatioDiff * 100 + avgDiff * 0.5;
}

class CloudAnomalyEngine {
  private cameraStates: Map<string, MonitoredCameraState> = new Map();
  private intervalTimer: NodeJS.Timeout | null = null;
  private isRunning = false;
  private isCycling = false;

  public start(intervalMs: number = 15000): void {
    if (this.isRunning) return;
    this.isRunning = true;
    console.log('[Cloud Anomaly Engine] 24/7 Cloud-Direct Detection Worker started.');

    this.intervalTimer = setInterval(() => {
      void this.runDetectionCycle();
    }, intervalMs);

    setTimeout(() => {
      void this.runDetectionCycle();
    }, 3000);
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
    if (this.isCycling) return;
    this.isCycling = true;
    try {
      db.pruneOldSnapshots(7);
      const cameras = await store.getCameras();
      const rules = (await store.getRules()).filter((r) => r.enabled);

      for (const camera of cameras) {
        if (!camera.rtspUrl || camera.rtspUrl.includes('••••••')) {
          continue;
        }
        await this.inspectCamera(camera, rules);
      }
    } catch (err: any) {
      console.error('[Cloud Anomaly Engine] Cycle error:', err?.message);
    } finally {
      this.isCycling = false;
    }
  }

  private async dispatchAlertNotifications(alert: Alert, snapshotBuf?: Buffer): Promise<void> {
    try {
      const settings = await store.getNotifications(alert.siteId);
      if (settings.telegramEnabled || process.env.TELEGRAM_BOT_TOKEN) {
        await notificationDispatcher.sendTelegramAlert(
          {
            enabled: Boolean(settings.telegramEnabled),
            botToken: settings.telegramBotToken || '',
            chatId: settings.telegramChatId || '',
          },
          alert,
          snapshotBuf
        );
      }
      if (settings.webPushEnabled) {
        const subs = await store.getPushSubscriptions(alert.siteId);
        if (subs.length > 0) {
          await notificationDispatcher.sendWebPushToAll(
            DATA_DIR,
            subs,
            {
              title: `🚨 ${alert.incidentType.replace(/_/g, ' ').toUpperCase()}`,
              body: `${alert.cameraName}: ${alert.summary}`,
              url: '/',
            },
            (ep) => store.deletePushSubscription(ep)
          );
        }
      }
    } catch {
      // ignore notification delivery errors inside background loop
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
    const tcpResult = await testTcpSocket(camera.ipAddress, camera.port || 554, 2500);

    if (!tcpResult.ok) {
      state.consecutiveFailures++;
      if (state.consecutiveFailures >= 2 && state.isOnline) {
        state.isOnline = false;
        await store.updateCamera(camera.id, { status: 'offline' }, camera.siteId).catch(() => {});

        const offlineRule = rules.find((r) => r.incidentType === 'camera_tamper');
        if (offlineRule && Date.now() - state.lastAlertTime > (offlineRule.cooldownSeconds || 300) * 1000) {
          state.lastAlertTime = Date.now();
          const alert: Alert = {
            id: `alt-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
            cameraId: camera.id,
            cameraName: camera.name,
            cameraBrand: camera.brand,
            siteId: camera.siteId,
            siteName: 'Monitored Facility',
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            incidentType: 'camera_tamper',
            severity: 'high',
            status: 'new',
            confidence: 0.99,
            summary: `Camera Signal Lost: RTSP stream unreachable (${camera.ipAddress}:${camera.port})`,
            details: tcpResult.error || 'RTSP connection timed out.',
            suggestedAction: 'Verify camera power supply and internet connection.',
            snapshotUrl: '',
          };
          const created = await store.createAlert(alert);
          await this.dispatchAlertNotifications(created);
        }
      }
      return;
    }

    state.consecutiveFailures = 0;
    if (!state.isOnline) {
      state.isOnline = true;
      await store.updateCamera(camera.id, { status: 'online', lastHeartbeat: 'Just now' }, camera.siteId).catch(() => {});
    }

    const now = new Date();
    const currentHour = now.getHours();
    const isCurfewTime = currentHour >= 0 && currentHour < 5;
    const curfewRule = rules.find(
      (r) =>
        r.incidentType === 'late_night_arrival' &&
        (r.cameraIds.length === 0 || r.cameraIds.includes(camera.id))
    );

    if (!isCurfewTime || !curfewRule) return;
    if (Date.now() - state.lastAlertTime <= (curfewRule.cooldownSeconds || 120) * 1000) return;

    const snap = await captureRtspSnapshot(camera.rtspUrl, 5000);
    if (!snap.success || !snap.buffer) return;

    // Gate AI verification on actual frame change to avoid empty-room false alarms
    const motionScore = computeFrameChangeScore(state.lastFrameSample, snap.buffer);
    state.lastFrameSample = snap.buffer;
    if (motionScore < 8) return;

    const b64 = `data:image/jpeg;base64,${snap.buffer.toString('base64')}`;
    const aiResult = await analyzeSecurityFrame(b64, 'late_night_arrival');
    if (!aiResult.incidentDetected || aiResult.incidentType === 'none') return;

    state.lastAlertTime = Date.now();
    const alert: Alert = {
      id: `alt-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      cameraId: camera.id,
      cameraName: camera.name,
      cameraBrand: camera.brand,
      siteId: camera.siteId,
      siteName: 'Monitored Facility',
      timestamp: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      incidentType: aiResult.incidentType,
      severity: aiResult.severity || 'critical',
      status: 'new',
      confidence: aiResult.confidence || 0.9,
      summary: aiResult.summary,
      details: aiResult.details,
      suggestedAction: aiResult.suggestedAction,
      snapshotUrl: '',
      boundingBoxes: aiResult.boundingBoxes || [],
    };
    const created = await store.createAlert(alert, snap.buffer);
    await this.dispatchAlertNotifications(created, snap.buffer);
  }
}

export const cloudAnomalyEngine = new CloudAnomalyEngine();
