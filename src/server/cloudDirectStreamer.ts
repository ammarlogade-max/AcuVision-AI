import { spawn, spawnSync, ChildProcess } from 'child_process';
import { Request, Response } from 'express';
import net from 'net';

export const FFMPEG_BIN = process.env.FFMPEG_PATH || 'ffmpeg';

let cachedFfmpegAvailable: boolean | null = null;

export function isFfmpegAvailable(): boolean {
  if (cachedFfmpegAvailable !== null) return cachedFfmpegAvailable;
  try {
    const check = spawnSync(FFMPEG_BIN, ['-version'], { stdio: 'ignore', timeout: 3000 });
    cachedFfmpegAvailable = check.status === 0;
  } catch {
    cachedFfmpegAvailable = false;
  }
  return cachedFfmpegAvailable;
}

export interface RtspCheckResult {
  reachable: boolean;
  handshakeOk: boolean;
  latencyMs?: number;
  frameCaptured: boolean;
  snapshotBase64?: string;
  error?: string;
}

/**
 * Tests network TCP socket reachability to RTSP port
 */
export function testTcpSocket(host: string, port: number = 554, timeoutMs: number = 2500): Promise<{ ok: boolean; latencyMs?: number; error?: string }> {
  return new Promise((resolve) => {
    const startTime = Date.now();
    const socket = new net.Socket();

    socket.setTimeout(timeoutMs);

    socket.connect(port, host, () => {
      const latencyMs = Date.now() - startTime;
      socket.destroy();
      resolve({ ok: true, latencyMs });
    });

    socket.on('error', (err) => {
      socket.destroy();
      resolve({ ok: false, error: err.message });
    });

    socket.on('timeout', () => {
      socket.destroy();
      resolve({ ok: false, error: `Connection timed out after ${timeoutMs}ms. Verify port forwarding on router.` });
    });
  });
}

/**
 * Captures a single JPEG snapshot from an RTSP stream using FFmpeg
 */
export function captureRtspSnapshot(rtspUrl: string, timeoutMs: number = 6000): Promise<{ success: boolean; buffer?: Buffer; error?: string }> {
  return new Promise((resolve) => {
    const args = [
      '-rtsp_transport', 'tcp',
      '-analyzeduration', '1500000',
      '-probesize', '1500000',
      '-i', rtspUrl,
      '-vframes', '1',
      '-f', 'image2',
      '-q:v', '3',
      'pipe:1'
    ];

    const ffmpeg = spawn(FFMPEG_BIN, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    const chunks: Buffer[] = [];
    let errOutput = '';
    let isDone = false;

    const timer = setTimeout(() => {
      if (!isDone) {
        isDone = true;
        ffmpeg.kill('SIGKILL');
        resolve({ success: false, error: 'Snapshot capture timed out. Stream may be slow or firewall blocking video data.' });
      }
    }, timeoutMs);

    ffmpeg.stdout.on('data', (chunk) => {
      chunks.push(chunk);
    });

    ffmpeg.stderr.on('data', (data) => {
      errOutput += data.toString();
    });

    ffmpeg.on('close', (code) => {
      clearTimeout(timer);
      if (isDone) return;
      isDone = true;

      if (code === 0 && chunks.length > 0) {
        resolve({ success: true, buffer: Buffer.concat(chunks) });
      } else {
        const cleanErr = errOutput.split('\n').filter(l => l.includes('Error') || l.includes('failed') || l.includes('Connection refused')).join('; ') || `FFmpeg exited with code ${code}`;
        resolve({ success: false, error: cleanErr });
      }
    });

    ffmpeg.on('error', (err) => {
      clearTimeout(timer);
      if (isDone) return;
      isDone = true;
      resolve({ success: false, error: err.message });
    });
  });
}

/**
 * Streams live MJPEG directly to the HTTP response for standard web browser viewing
 */
export function streamRtspMjpeg(rtspUrl: string, req: Request, res: Response, cameraName: string = 'CCTV Camera'): void {
  res.writeHead(200, {
    'Content-Type': 'multipart/x-mixed-replace; boundary=--ffmpeg_boundary',
    'Cache-Control': 'no-cache, no-store, must-revalidate',
    'Pragma': 'no-cache',
    'Connection': 'close',
    'Expires': '0',
  });

  const isLavfi = rtspUrl.startsWith('testsrc') || rtspUrl.startsWith('lavfi');
  const inputArgs = isLavfi
    ? ['-f', 'lavfi', '-i', rtspUrl]
    : ['-rtsp_transport', 'tcp', '-analyzeduration', '1000000', '-probesize', '1000000', '-i', rtspUrl];

  const args = [
    ...inputArgs,
    '-r', '4',                      // 4 FPS sub-stream throttling
    '-vf', 'scale=640:360',         // Sub-stream resolution
    '-q:v', '5',                    // High quality JPEG
    '-f', 'mpjpeg',
    '-boundary_tag', 'ffmpeg_boundary',
    'pipe:1'
  ];

  let ffmpeg: ChildProcess | null = spawn(FFMPEG_BIN, args, { stdio: ['ignore', 'pipe', 'pipe'] });

  ffmpeg.stdout?.pipe(res);

  ffmpeg.stderr?.on('data', (data) => {
    // Keep internal stream health logging quiet unless debugging
  });

  const cleanup = () => {
    if (ffmpeg) {
      try {
        ffmpeg.kill('SIGTERM');
      } catch (e) {
        // ignore
      }
      ffmpeg = null;
    }
  };

  req.on('close', cleanup);
  res.on('close', cleanup);
  res.on('finish', cleanup);

  ffmpeg.on('close', () => {
    cleanup();
    if (!res.writableEnded) {
      res.end();
    }
  });

  ffmpeg.on('error', (err) => {
    console.error(`[Cloud Stream] FFmpeg error for ${cameraName}:`, err.message);
    cleanup();
    if (!res.writableEnded) {
      res.end();
    }
  });
}
