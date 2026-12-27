import { EventEmitter } from 'events';
import { Request, Response } from 'express';

export interface RelayedFrameEntry {
  buffer: Buffer;
  updatedAt: number;
  width?: number;
  height?: number;
}

export interface DiscoveredLanDevice {
  ip: string;
  port: number;
  brand: string;
  name: string;
  protocol: 'onvif' | 'rtsp_probe';
  channels: Array<{
    channel: number;
    name: string;
    rtspUrlMasked: string;
    reachable: boolean;
  }>;
  discoveredAt: string;
}

/**
 * Coordinates outbound Edge-Agent-to-Cloud live JPEG frame relay and LAN device discovery,
 * allowing private 192.168.x.x cameras to stream live in the browser with zero inbound ports.
 */
class StreamRelayHub extends EventEmitter {
  private frames: Map<string, RelayedFrameEntry> = new Map();
  private discoveredBySite: Map<string, DiscoveredLanDevice[]> = new Map();

  private key(siteId: string, cameraId: string): string {
    return `${siteId}:${cameraId}`;
  }

  public pushFrame(siteId: string, cameraId: string, buffer: Buffer): void {
    if (!buffer || buffer.length < 100) return;
    const k = this.key(siteId, cameraId);
    this.frames.set(k, { buffer, updatedAt: Date.now() });
    this.emit(`frame:${k}`, buffer);

    // Keep map bounded
    if (this.frames.size > 500) {
      const oldestKey = this.frames.keys().next().value;
      if (oldestKey) this.frames.delete(oldestKey);
    }
  }

  public getLatestFrame(siteId: string, cameraId: string, maxAgeMs = 15000): Buffer | null {
    const entry = this.frames.get(this.key(siteId, cameraId));
    if (!entry) return null;
    if (Date.now() - entry.updatedAt > maxAgeMs) return null;
    return entry.buffer;
  }

  public hasFreshStream(siteId: string, cameraId: string, maxAgeMs = 15000): boolean {
    return this.getLatestFrame(siteId, cameraId, maxAgeMs) !== null;
  }

  public setDiscoveredDevices(siteId: string, devices: DiscoveredLanDevice[]): void {
    this.discoveredBySite.set(siteId, devices.slice(0, 32));
  }

  public getDiscoveredDevices(siteId: string): DiscoveredLanDevice[] {
    return this.discoveredBySite.get(siteId) || [];
  }

  public streamRelayedMjpeg(siteId: string, cameraId: string, req: Request, res: Response): boolean {
    const initial = this.getLatestFrame(siteId, cameraId, 20000);
    if (!initial) return false;

    const boundary = '--acuvision_relay_boundary';
    res.writeHead(200, {
      'Content-Type': `multipart/x-mixed-replace; boundary=${boundary}`,
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      Pragma: 'no-cache',
      Connection: 'close',
      Expires: '0',
    });

    const writeFrame = (buf: Buffer) => {
      if (res.writableEnded) return;
      res.write(`${boundary}\r\nContent-Type: image/jpeg\r\nContent-Length: ${buf.length}\r\n\r\n`);
      res.write(buf);
      res.write('\r\n');
    };

    writeFrame(initial);

    const eventName = `frame:${this.key(siteId, cameraId)}`;
    const onFrame = (buf: Buffer) => writeFrame(buf);
    this.on(eventName, onFrame);

    const heartbeat = setInterval(() => {
      const latest = this.getLatestFrame(siteId, cameraId, 20000);
      if (!latest) {
        cleanup();
        if (!res.writableEnded) res.end();
      }
    }, 10000);

    const cleanup = () => {
      clearInterval(heartbeat);
      this.off(eventName, onFrame);
    };

    req.on('close', cleanup);
    res.on('close', cleanup);
    return true;
  }
}

export const streamRelayHub = new StreamRelayHub();
