import { spawn, spawnSync, ChildProcess } from 'child_process';
import { Request, Response } from 'express';
import net from 'net';
import { assertValidRtspUrl, isPrivateOrReservedHost } from './security.ts';

export const FFMPEG_BIN = process.env.FFMPEG_PATH || 'ffmpeg';

let cachedFfmpegAvailable: boolean | null = null;
const activeFfmpegChildren = new Set<ChildProcess>();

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

function killProcessCleanly(proc: ChildProcess): void {
  try {
    proc.kill('SIGTERM');
    setTimeout(() => {
      try {
        if (!proc.killed) proc.kill('SIGKILL');
      } catch {
        // ignore
      }
    }, 1500);
  } catch {
    // ignore
  }
}

export function shutdownAllStreams(): void {
  for (const proc of activeFfmpegChildren) {
    killProcessCleanly(proc);
  }
  activeFfmpegChildren.clear();
}

/**
 * Tests network TCP socket reachability to a public RTSP port (blocks internal/VPC/metadata SSRF).
 */
export function testTcpSocket(
  host: string,
  port: number = 554,
  timeoutMs: number = 2500
): Promise<{ ok: boolean; latencyMs?: number; error?: string }> {
  return new Promise((resolve) => {
    const trimmedHost = (host || '').trim();
    if (!trimmedHost) {
      return resolve({ ok: false, error: 'Host is required.' });
    }

    if (isPrivateOrReservedHost(trimmedHost)) {
      return resolve({
        ok: false,
        error: `Private or internal IP (${trimmedHost}:${port}) cannot be reached from a cloud server. Use the on-site AcuVision Edge Agent or configure a public DDNS/port forward.`,
      });
    }

    const startTime = Date.now();
    const socket = new net.Socket();
    let done = false;

    const finish = (resObj: { ok: boolean; latencyMs?: number; error?: string }) => {
      if (done) return;
      done = true;
      socket.destroy();
      resolve(resObj);
    };

    socket.setTimeout(timeoutMs);
    socket.connect(port, trimmedHost, () => {
      finish({ ok: true, latencyMs: Date.now() - startTime });
    });
    socket.on('error', (err) => finish({ ok: false, error: err.message }));
    socket.on('timeout', () =>
      finish({ ok: false, error: `Connection timed out after ${timeoutMs}ms. Verify port forwarding on router.` })
    );
  });
}

/**
 * Captures a single JPEG snapshot from an RTSP stream using FFmpeg.
 */
export function captureRtspSnapshot(
  rtspUrl: string,
  timeoutMs: number = 6000
): Promise<{ success: boolean; buffer?: Buffer; error?: string }> {
  return new Promise((resolve) => {
    let validUrl: string;
    try {
      validUrl = assertValidRtspUrl(rtspUrl);
      const parsed = new URL(validUrl);
      if (isPrivateOrReservedHost(parsed.hostname)) {
        return resolve({ success: false, error: 'Private LAN RTSP host requires on-site Edge Agent.' });
      }
    } catch (err: any) {
      return resolve({ success: false, error: err?.message || 'Invalid RTSP URL' });
    }

    const args = [
      '-rtsp_transport', 'tcp',
      '-analyzeduration', '1500000',
      '-probesize', '1500000',
      '-i', validUrl,
      '-vframes', '1',
      '-f', 'image2',
      '-q:v', '3',
      'pipe:1',
    ];

    const ffmpeg = spawn(FFMPEG_BIN, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    activeFfmpegChildren.add(ffmpeg);
    const chunks: Buffer[] = [];
    let errOutput = '';
    let isDone = false;

    const timer = setTimeout(() => {
      if (!isDone) {
        isDone = true;
        activeFfmpegChildren.delete(ffmpeg);
        killProcessCleanly(ffmpeg);
        resolve({ success: false, error: 'Snapshot capture timed out.' });
      }
    }, timeoutMs);

    ffmpeg.stdout.on('data', (chunk) => chunks.push(chunk));
    ffmpeg.stderr.on('data', (data) => {
      if (errOutput.length < 4096) errOutput += data.toString();
    });

    ffmpeg.on('close', (code) => {
      clearTimeout(timer);
      activeFfmpegChildren.delete(ffmpeg);
      if (isDone) return;
      isDone = true;
      if (code === 0 && chunks.length > 0) {
        resolve({ success: true, buffer: Buffer.concat(chunks) });
      } else {
        const cleanErr =
          errOutput
            .split('\n')
            .filter((l) => l.includes('Error') || l.includes('failed') || l.includes('Connection refused'))
            .join('; ') || `FFmpeg exited with code ${code}`;
        resolve({ success: false, error: cleanErr });
      }
    });

    ffmpeg.on('error', (err) => {
      clearTimeout(timer);
      activeFfmpegChildren.delete(ffmpeg);
      if (isDone) return;
      isDone = true;
      resolve({ success: false, error: err.message });
    });
  });
}

/**
 * Streams live MJPEG directly to the HTTP response for standard web browser viewing.
 */
export function streamRtspMjpeg(
  rtspUrl: string,
  req: Request,
  res: Response,
  cameraName: string = 'CCTV Camera',
  allowSyntheticTestPattern = false
): void {
  let inputArgs: string[];
  if (allowSyntheticTestPattern && rtspUrl === 'testsrc=size=640x360:rate=4') {
    inputArgs = ['-f', 'lavfi', '-i', rtspUrl];
  } else {
    try {
      const validUrl = assertValidRtspUrl(rtspUrl);
      const parsed = new URL(validUrl);
      if (isPrivateOrReservedHost(parsed.hostname)) {
        res.status(400).send('Private LAN RTSP streams require the on-site Edge Agent.');
        return;
      }
      inputArgs = ['-rtsp_transport', 'tcp', '-analyzeduration', '1000000', '-probesize', '1000000', '-i', validUrl];
    } catch (err: any) {
      res.status(400).send(err?.message || 'Invalid RTSP stream URL');
      return;
    }
  }

  res.writeHead(200, {
    'Content-Type': 'multipart/x-mixed-replace; boundary=--ffmpeg_boundary',
    'Cache-Control': 'no-cache, no-store, must-revalidate',
    'Pragma': 'no-cache',
    'Connection': 'close',
    'Expires': '0',
  });

  const args = [
    ...inputArgs,
    '-r', '4',
    '-vf', 'scale=640:360',
    '-q:v', '5',
    '-f', 'mpjpeg',
    '-boundary_tag', 'ffmpeg_boundary',
    'pipe:1',
  ];

  let ffmpeg: ChildProcess | null = spawn(FFMPEG_BIN, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  activeFfmpegChildren.add(ffmpeg);

  ffmpeg.stdout?.pipe(res);

  const cleanup = () => {
    if (ffmpeg) {
      activeFfmpegChildren.delete(ffmpeg);
      killProcessCleanly(ffmpeg);
      ffmpeg = null;
    }
  };

  req.on('close', cleanup);
  res.on('close', cleanup);
  res.on('finish', cleanup);

  ffmpeg.on('close', () => {
    cleanup();
    if (!res.writableEnded) res.end();
  });

  ffmpeg.on('error', (err) => {
    console.error(`[Cloud Stream] FFmpeg error for ${cameraName}:`, err.message);
    cleanup();
    if (!res.writableEnded) res.end();
  });
}
