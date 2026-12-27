import { ConnectivityProvider } from './ConnectivityProvider.ts';
import { Camera, HealthTelemetry, ConnectivityMode } from '../../types/index.ts';
import { testTcpSocket, captureRtspSnapshot } from '../cloudDirectStreamer.ts';

export class RtspCloudDirectProvider implements ConnectivityProvider {
  public readonly mode: ConnectivityMode = 'cloud_direct_rtsp';
  public readonly displayName = 'Mode A: Cloud-Direct RTSP (Sub-stream over TCP 554)';

  public async connect(camera: Camera): Promise<{ ok: boolean; streamUrl?: string; error?: string }> {
    if (!camera.ipAddress) {
      return { ok: false, error: 'Camera host or public IP is missing.' };
    }

    const tcpCheck = await testTcpSocket(camera.ipAddress, camera.port || 554, 3000);
    if (!tcpCheck.ok) {
      return {
        ok: false,
        error: `RTSP port ${camera.port || 554} unreachable on ${camera.ipAddress}. Verify port forwarding.`,
      };
    }

    return {
      ok: true,
      streamUrl: camera.rtspUrl,
    };
  }

  public async disconnect(cameraId: string): Promise<void> {
    // In direct RTSP mode, streams are connected per-request or per-worker process
    console.log(`[RtspCloudDirectProvider] Disconnected camera stream: ${cameraId}`);
  }

  public async probeHealth(camera: Camera): Promise<HealthTelemetry> {
    const startTime = Date.now();
    const tcpCheck = await testTcpSocket(camera.ipAddress, camera.port || 554, 2500);
    const latencyMs = tcpCheck.latencyMs ?? (Date.now() - startTime);

    if (!tcpCheck.ok) {
      return {
        status: 'offline',
        latencyMs,
        fpsActual: 0,
        droppedFrames: 100,
        lastCheckIso: new Date().toISOString(),
        bitrateKbps: 0,
      };
    }

    return {
      status: latencyMs > 350 ? 'degraded' : 'optimal',
      latencyMs,
      fpsActual: camera.fps || 4,
      droppedFrames: 0,
      lastCheckIso: new Date().toISOString(),
      bitrateKbps: 128, // Standard 640x360 4fps sub-stream bitrate
    };
  }

  public async captureSnapshot(camera: Camera): Promise<{ success: boolean; buffer?: Buffer; error?: string }> {
    if (!camera.rtspUrl || camera.rtspUrl.includes('••••••')) {
      return { success: false, error: 'Cannot capture frame from placeholder URL.' };
    }
    return captureRtspSnapshot(camera.rtspUrl, 5000);
  }

  public getLiveStreamEndpoint(camera: Camera): string {
    return `/api/cameras/${camera.id}/live-stream`;
  }
}
