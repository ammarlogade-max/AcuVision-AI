import { Camera, HealthTelemetry, ConnectivityMode } from '../../types/index.ts';

export interface StreamHandle {
  cameraId: string;
  provider: ConnectivityMode;
  targetFps: number;
  subStreamResolved: boolean;
  activeConsumers: number;
}

export interface ConnectivityProvider {
  readonly mode: ConnectivityMode;
  readonly displayName: string;

  /**
   * Validates and establishes connectivity to the camera/NVR stream
   */
  connect(camera: Camera): Promise<{ ok: boolean; streamUrl?: string; error?: string }>;

  /**
   * Releases and closes the connection
   */
  disconnect(cameraId: string): Promise<void>;

  /**
   * Probes camera health, measuring latency, packet loss, and connection status
   */
  probeHealth(camera: Camera): Promise<HealthTelemetry>;

  /**
   * Captures a single JPEG frame for AI inference or incident snapshot
   */
  captureSnapshot(camera: Camera): Promise<{ success: boolean; buffer?: Buffer; error?: string }>;

  /**
   * Returns a browser-compatible live viewing stream URL (e.g. MJPEG HTTP proxy or WebRTC)
   */
  getLiveStreamEndpoint(camera: Camera): string;
}
