import express, { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import net from 'net';
import dotenv from 'dotenv';
import { DATA_DIR, db } from './src/server/db.ts';
import { store } from './src/server/store.ts';
import { analyzeSecurityFrame } from './src/server/incidentDetector.ts';
import { Alert, Camera, UserRole } from './src/types/index.ts';
import {
  streamRtspMjpeg,
  captureRtspSnapshot,
  testTcpSocket,
  isFfmpegAvailable,
  shutdownAllStreams,
} from './src/server/cloudDirectStreamer.ts';
import { cloudAnomalyEngine } from './src/server/cloudAnomalyEngine.ts';
import { connectorService } from './src/server/connectorService.ts';
import { streamRelayHub } from './src/server/streamRelayHub.ts';
import { getIncidentDetectorMetrics } from './src/server/incidentDetector.ts';
import { notificationDispatcher } from './src/server/notifications.ts';
import {
  assertSecuritySecretsConfigured,
  assertValidRtspUrl,
  isPrivateOrReservedHost,
  maskRtspUrl,
  sanitizeSnapshotInput,
  signSessionToken,
  verifySessionToken,
} from './src/server/security.ts';

dotenv.config();
assertSecuritySecretsConfigured();

interface AuthenticatedRequest extends Request {
  authUser?: {
    id: string;
    email: string;
    name: string;
    role: UserRole;
    siteId?: string;
  };
}

interface AgentAuthenticatedRequest extends Request {
  agentAuth?: {
    siteId: string;
    keyId: string;
    fingerprint: string;
    siteName: string;
  };
}

const app = express();
const PORT = process.env.PORT || 3000;
const isProduction = process.env.NODE_ENV === 'production';

app.set('trust proxy', 1);

const allowedOrigins = new Set(
  [
    ...(process.env.CORS_ORIGINS || '').split(','),
    process.env.APP_URL || '',
    'https://acu-vision-ai.vercel.app',
    ...(!isProduction ? ['http://localhost:3000', 'http://127.0.0.1:3000', 'http://localhost:5173'] : []),
  ]
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean)
);

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=()');

  const origin = req.headers.origin;
  if (origin) {
    const normalized = origin.replace(/\/+$/, '');
    if (allowedOrigins.has('*') || allowedOrigins.has(normalized)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, X-Requested-With, X-Agent-Key, X-Agent-Fingerprint'
      );
    }
  }
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  next();
});

function createRateLimiter(maxRequests: number, windowMs: number) {
  const buckets = new Map<string, number[]>();
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip || 'unknown'}:${req.path}`;
    const now = Date.now();
    const recent = (buckets.get(key) || []).filter((t) => now - t < windowMs);
    if (recent.length >= maxRequests) {
      return res.status(429).json({ error: 'Too many requests. Please slow down and try again shortly.' });
    }
    recent.push(now);
    buckets.set(key, recent);
    if (buckets.size > 2000) {
      const oldest = buckets.keys().next().value;
      if (oldest) buckets.delete(oldest);
    }
    next();
  };
}

const authRateLimiter = createRateLimiter(20, 15 * 60 * 1000);
const aiRateLimiter = createRateLimiter(30, 60 * 1000);
const agentRateLimiter = createRateLimiter(240, 60 * 1000);

app.use(express.json({ limit: '8mb' }));
app.use(express.urlencoded({ extended: true, limit: '8mb' }));

app.use((req, _res, next) => {
  if (req.url.startsWith('/api')) {
    console.log(`[API ${req.method}] ${req.url}`);
  }
  next();
});

// ==========================================
// AUTHENTICATION & RBAC MIDDLEWARE
// ==========================================
async function resolveAuthUser(req: Request) {
  const headerToken = req.headers.authorization?.replace(/^Bearer\s+/i, '').trim();
  const queryToken = typeof req.query.token === 'string' ? req.query.token.trim() : '';
  const token = headerToken || queryToken;
  if (!token) return null;

  const localSession = verifySessionToken(token);
  if (localSession) {
    return {
      id: localSession.userId,
      email: localSession.email,
      name: localSession.name,
      role: localSession.role,
      siteId: localSession.siteId,
    };
  }

  return await store.verifySupabaseAuthToken(token);
}

async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const user = await resolveAuthUser(req);
  if (!user) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  req.authUser = user;
  next();
}

function requireRole(...roles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.authUser) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (!roles.includes(req.authUser.role)) {
      return res.status(403).json({ error: 'Insufficient permissions for this action' });
    }
    next();
  };
}

function resolveScopedSiteId(req: AuthenticatedRequest, requestedSiteId?: string): string | undefined {
  if (!req.authUser) return undefined;
  if (req.authUser.role === 'super_admin') {
    return requestedSiteId || undefined;
  }
  return req.authUser.siteId;
}

async function resolveRequiredSiteId(
  req: AuthenticatedRequest,
  res: Response,
  requestedSiteId?: string
): Promise<string | null> {
  const scoped = resolveScopedSiteId(req, requestedSiteId);
  if (scoped) return scoped;
  if (req.authUser?.role === 'super_admin') {
    const sites = await store.getSites();
    if (sites[0]?.id) return sites[0].id;
  }
  res.status(403).json({ error: 'Tenant site association missing for this account' });
  return null;
}

async function authenticateAgent(req: AgentAuthenticatedRequest, res: Response, next: NextFunction) {
  const rawKey =
    (typeof req.headers['x-agent-key'] === 'string' ? req.headers['x-agent-key'] : '') ||
    (req.headers.authorization?.startsWith('Bearer acu_') ? req.headers.authorization.slice(7).trim() : '');
  const fingerprint =
    (typeof req.headers['x-agent-fingerprint'] === 'string' ? req.headers['x-agent-fingerprint'] : '') ||
    String(req.body?.fingerprint || '');

  if (!rawKey) {
    return res.status(401).json({ error: 'Missing X-Agent-Key header. Enroll via /api/agent/enroll first.' });
  }

  try {
    const check = await store.verifyAgentApiKey(rawKey, fingerprint);
    if (!check.valid || !check.siteId || !check.keyId) {
      return res.status(403).json({ error: check.error || 'Unauthorized edge agent key' });
    }
    req.agentAuth = {
      siteId: check.siteId,
      keyId: check.keyId,
      fingerprint,
      siteName: check.site?.name || 'Monitored Facility',
    };
    next();
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Agent authentication error' });
  }
}

function sanitizeCameraForClient(cam: Camera): Camera {
  return {
    ...cam,
    rtspUrl: maskRtspUrl(cam.rtspUrl),
  };
}

async function dispatchRealtimeNotifications(alert: Alert, snapshotBuf?: Buffer) {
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
  } catch (err) {
    console.warn('[Notifications] Dispatch error:', err);
  }
}

// ==========================================
// 0. HEALTH & LIVENESS PROBES
// ==========================================
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
    memoryUsageMb: Math.round(process.memoryUsage().rss / (1024 * 1024)),
    environment: isProduction ? 'production' : 'development',
    storageMode: store.getMode(),
    ffmpegAvailable: isFfmpegAvailable(),
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    version: '2.0.0-prod',
  });
});

app.get('/api/ready', async (_req: Request, res: Response) => {
  const cameras = await store.getCameras();
  res.json({
    status: 'ready',
    storageMode: store.getMode(),
    ffmpegAvailable: isFfmpegAvailable(),
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    camerasCount: cameras.length,
  });
});

// ==========================================
// 1. AUTHENTICATION & SESSION MANAGEMENT
// ==========================================
app.post('/api/auth/login', authRateLimiter, async (req: Request, res: Response) => {
  const { email, password } = req.body || {};
  if (!email || !password || typeof password !== 'string') {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  const user = await store.authenticateUser(String(email), password);
  if (!user) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }

  const sessionToken = signSessionToken({
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    siteId: user.siteId,
  });

  await store.createAuditLog(
    {
      id: `log-${Date.now()}`,
      timestamp: new Date().toLocaleString(),
      actorEmail: user.email,
      actorRole: user.role,
      action: 'USER_LOGIN',
      target: user.email,
      details: `Authenticated login as ${user.role}`,
      ipAddress: req.ip || '127.0.0.1',
    },
    user.siteId
  );

  res.json({
    token: sessionToken,
    user,
  });
});

app.post('/api/auth/register', authRateLimiter, async (req: Request, res: Response) => {
  const { email, password, name } = req.body || {};
  if (!email || !password || typeof password !== 'string' || password.length < 8) {
    return res.status(400).json({ error: 'Valid email and password (min 8 chars) are required' });
  }

  try {
    const created = await store.registerUser(String(name || ''), String(email), password);
    const sessionToken = signSessionToken({
      id: created.id,
      email: created.email,
      name: created.name,
      role: created.role,
      siteId: created.siteId,
    });

    res.status(201).json({
      token: sessionToken,
      user: created,
    });
  } catch (err: any) {
    const status = err?.statusCode === 409 ? 409 : 400;
    res.status(status).json({ error: err?.message || 'Registration failed' });
  }
});

app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  res.json({ user: req.authUser });
});

// ==========================================
// 2. INCIDENTS & ALERTS
// ==========================================
app.get('/api/alerts', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const siteId = resolveScopedSiteId(req, req.query.siteId as string | undefined);
  const alerts = await store.getAlerts(siteId);
  res.json(alerts);
});

app.post('/api/alerts', requireAuth, requireRole('super_admin', 'installer', 'customer'), async (req: AuthenticatedRequest, res: Response) => {
  const body = req.body || {};
  const siteId = await resolveRequiredSiteId(req, res, body.siteId);
  if (!siteId) return; // checked
  const alertId = typeof body.id === 'string' && body.id ? body.id : `alt-${Date.now()}`;

  const alertData: Alert = {
    id: alertId,
    cameraId: String(body.cameraId || 'cam-live'),
    cameraName: String(body.cameraName || 'Live Camera'),
    cameraBrand: body.cameraBrand || 'hikvision',
    siteId,
    siteName: String(body.siteName || 'Monitored Facility'),
    timestamp: String(body.timestamp || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })),
    incidentType: body.incidentType || 'perimeter_intrusion',
    severity: body.severity || 'high',
    status: 'new',
    confidence: Number(body.confidence || 0.9),
    summary: String(body.summary || 'Security alert detected'),
    details: String(body.details || ''),
    suggestedAction: String(body.suggestedAction || 'Review snapshot and verify.'),
    snapshotUrl: sanitizeSnapshotInput(body.snapshotUrl),
    boundingBoxes: Array.isArray(body.boundingBoxes) ? body.boundingBoxes : [],
  };

  const created = await store.createAlert(alertData);
  await store.createAuditLog(
    {
      id: `log-${Date.now()}`,
      timestamp: new Date().toLocaleString(),
      actorEmail: req.authUser!.email,
      actorRole: req.authUser!.role,
      action: 'ALERT_CREATED',
      target: created.incidentType,
      details: `${created.severity.toUpperCase()} Alert at ${created.cameraName}: ${created.summary}`,
      ipAddress: req.ip || '127.0.0.1',
    },
    siteId
  );

  void dispatchRealtimeNotifications(created);
  res.status(201).json(created);
});

app.patch('/api/alerts/:id/triage', requireAuth, requireRole('super_admin', 'customer'), async (req: AuthenticatedRequest, res: Response) => {
  const { status, notes, reviewerName } = req.body || {};
  if (!status || !['new', 'real', 'false_alarm', 'resolved'].includes(status)) {
    return res.status(400).json({ error: 'Valid status is required' });
  }

  try {
    const siteId = resolveScopedSiteId(req);
    const result = await store.triageAlert(
      req.params.id,
      status,
      notes,
      reviewerName || req.authUser!.name,
      siteId
    );

    await store.createAuditLog(
      {
        id: `log-${Date.now()}`,
        timestamp: new Date().toLocaleString(),
        actorEmail: req.authUser!.email,
        actorRole: req.authUser!.role,
        action: 'ALERT_TRIAGED',
        target: result.alert.id,
        details: `Marked as ${status.toUpperCase()}${result.tunedRule ? `. Tuned rule '${result.tunedRule.name}' sensitivity to ${result.tunedRule.sensitivity}%` : ''}`,
        ipAddress: req.ip || '127.0.0.1',
      },
      result.alert.siteId
    );

    res.json(result);
  } catch (err: any) {
    res.status(404).json({ error: err.message });
  }
});

app.get('/api/alerts/:id/evidence', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const siteId = resolveScopedSiteId(req);
  const alerts = await store.getAlerts(siteId);
  const alert = alerts.find((a) => a.id === req.params.id);
  if (!alert) return res.status(404).json({ error: 'Alert not found' });

  const hash = crypto.createHash('sha256');
  hash.update(`${alert.id}|${alert.cameraId}|${alert.timestamp}|${alert.incidentType}|${alert.summary}|${alert.snapshotUrl}`);

  if (alert.snapshotUrl?.startsWith('/api/snapshots/')) {
    const fileName = path.basename(alert.snapshotUrl);
    const fullPath = path.join(DATA_DIR, 'snapshots', fileName);
    if (fs.existsSync(fullPath)) {
      hash.update(fs.readFileSync(fullPath));
    }
  }

  const sha256Checksum = hash.digest('hex');
  res.json({
    alert,
    sha256Checksum,
    evidenceChecksum: `ACUVISION-HASH-${sha256Checksum.slice(0, 16).toUpperCase()}`,
    generatedAt: new Date().toISOString(),
    verificationMethod: 'Cryptographic SHA-256 Frame & Metadata Integrity Hash',
  });
});

// ==========================================
// 3. CAMERAS & STREAMS
// ==========================================
app.get('/api/cameras', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const siteId = resolveScopedSiteId(req, req.query.siteId as string | undefined);
  const cams = await store.getCameras(siteId);
  res.json(cams.map(sanitizeCameraForClient));
});

app.post('/api/cameras', requireAuth, requireRole('super_admin', 'installer', 'customer'), async (req: AuthenticatedRequest, res: Response) => {
  const body = req.body || {};
  const siteId = await resolveRequiredSiteId(req, res, body.siteId);
  if (!siteId) return; // checked
  let validatedRtsp = '';
  if (body.rtspUrl) {
    try {
      validatedRtsp = assertValidRtspUrl(String(body.rtspUrl));
    } catch (err: any) {
      return res.status(400).json({ error: err.message });
    }
  }

  const cam: Camera = {
    id: body.id ? String(body.id) : `cam-${Date.now()}`,
    name: String(body.name || 'Security Camera').slice(0, 100),
    brand: body.brand || 'hikvision',
    ipAddress: String(body.ipAddress || '0.0.0.0'),
    port: Number(body.port || 554),
    channel: Number(body.channel || 1),
    streamType: body.streamType === 'main' ? 'main' : 'sub',
    rtspUrl: validatedRtsp,
    location: String(body.location || 'Facility'),
    status: body.status || 'online',
    resolution: String(body.resolution || '640x360 (sub)'),
    fps: Number(body.fps || 4),
    lastHeartbeat: 'Just now',
    siteId,
    zonePoints: Array.isArray(body.zonePoints) ? body.zonePoints : [],
  };

  const created = await store.createCamera(cam);
  await store.createAuditLog(
    {
      id: `log-${Date.now()}`,
      timestamp: new Date().toLocaleString(),
      actorEmail: req.authUser!.email,
      actorRole: req.authUser!.role,
      action: 'CAMERA_ADDED',
      target: created.name,
      details: `Added ${created.brand.toUpperCase()} camera`,
      ipAddress: req.ip || '127.0.0.1',
    },
    siteId
  );

  res.status(201).json(sanitizeCameraForClient(created));
});

app.put('/api/cameras/:id', requireAuth, requireRole('super_admin', 'installer', 'customer'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const siteId = resolveScopedSiteId(req);
    const updates = { ...(req.body || {}) };
    if (updates.rtspUrl) {
      updates.rtspUrl = assertValidRtspUrl(String(updates.rtspUrl));
    }
    delete updates.siteId;
    const updated = await store.updateCamera(req.params.id, updates, siteId);
    res.json(sanitizeCameraForClient(updated));
  } catch (err: any) {
    res.status(404).json({ error: err.message });
  }
});

app.delete('/api/cameras/:id', requireAuth, requireRole('super_admin', 'installer', 'customer'), async (req: AuthenticatedRequest, res: Response) => {
  const siteId = resolveScopedSiteId(req);
  const success = await store.deleteCamera(req.params.id, siteId);
  if (success) {
    res.json({ message: 'Camera deleted successfully' });
  } else {
    res.status(404).json({ error: 'Camera not found' });
  }
});

function parseRtspHostPort(rtspUrl: string): { host: string; port: number; brand: string } {
  const isHikvision = rtspUrl.includes('/Streaming/Channels/');
  const isCpPlus = rtspUrl.includes('/cam/realmonitor');
  const brand = isHikvision ? 'Hikvision' : isCpPlus ? 'CP Plus / Dahua' : 'ONVIF Profile S';

  const match = rtspUrl.match(/^rtsps?:\/\/(?:[^@]+@)?([a-zA-Z0-9.-]+)(?::([0-9]+))?/i);
  if (!match) return { host: '', port: 554, brand };
  return { host: match[1], port: match[2] ? parseInt(match[2], 10) : 554, brand };
}

function testRtspTcpConnection(rtspUrl: string): Promise<{
  connected: boolean;
  host: string;
  port: number;
  brand: string;
  latencyMs: number | null;
  error?: string;
  message: string;
}> {
  return new Promise((resolve) => {
    try {
      assertValidRtspUrl(rtspUrl);
    } catch (err: any) {
      return resolve({
        connected: false,
        host: '',
        port: 554,
        brand: 'Unknown',
        latencyMs: null,
        error: err.message,
        message: 'Invalid RTSP URL.',
      });
    }

    const { host, port, brand } = parseRtspHostPort(rtspUrl);
    if (!host) {
      return resolve({
        connected: false,
        host: '',
        port,
        brand,
        latencyMs: null,
        error: 'Could not parse hostname or IP from RTSP URL.',
        message: 'Invalid RTSP host.',
      });
    }

    if (isPrivateOrReservedHost(host)) {
      return resolve({
        connected: false,
        host,
        port,
        brand,
        latencyMs: null,
        error: `Private LAN IP ${host}:${port} is not reachable from the cloud backend. Run the AcuVision Edge Agent on your shop PC or configure a public DDNS/port forward.`,
        message: 'Private LAN Host',
      });
    }

    const startTime = Date.now();
    const socket = net.createConnection({ host, port, timeout: 2200 });
    socket.on('connect', () => {
      const latencyMs = Date.now() - startTime;
      socket.destroy();
      resolve({
        connected: true,
        host,
        port,
        brand,
        latencyMs,
        message: `RTSP port ${port} is open and responding on ${host} (${latencyMs}ms latency).`,
      });
    });
    socket.on('timeout', () => {
      socket.destroy();
      resolve({
        connected: false,
        host,
        port,
        brand,
        latencyMs: null,
        error: `Network timeout connecting to ${host}:${port}.`,
        message: 'TCP Connection Timeout',
      });
    });
    socket.on('error', (err: any) => {
      socket.destroy();
      resolve({
        connected: false,
        host,
        port,
        brand,
        latencyMs: null,
        error: `Could not reach ${host}:${port} (${err.code || err.message}).`,
        message: 'Connection Failed',
      });
    });
  });
}

app.post('/api/cameras/:id/test-rtsp', requireAuth, requireRole('super_admin', 'installer', 'customer'), async (req: AuthenticatedRequest, res: Response) => {
  const siteId = resolveScopedSiteId(req);
  const cam = (await store.getCameras(siteId)).find((c) => c.id === req.params.id);
  if (!cam) return res.status(404).json({ error: 'Camera not found' });

  const rtspUrl = req.body?.rtspUrl || cam.rtspUrl;
  const testResult = await testRtspTcpConnection(rtspUrl);
  res.json({ ...testResult, cameraName: cam.name, streamType: cam.streamType || 'sub' });
});

app.post('/api/test-rtsp-connection', requireAuth, requireRole('super_admin', 'installer', 'customer'), async (req: AuthenticatedRequest, res: Response) => {
  const { rtspUrl } = req.body || {};
  if (!rtspUrl) return res.status(400).json({ connected: false, error: 'rtspUrl is required' });
  const testResult = await testRtspTcpConnection(String(rtspUrl));
  res.json(testResult);
});

app.put('/api/cameras/:id/zone', requireAuth, requireRole('super_admin', 'installer', 'customer'), async (req: AuthenticatedRequest, res: Response) => {
  const { zone_points } = req.body || {};
  if (!Array.isArray(zone_points)) {
    return res.status(400).json({ error: 'zone_points array is required' });
  }
  try {
    const siteId = resolveScopedSiteId(req);
    const updated = await store.updateCamera(req.params.id, { zonePoints: zone_points }, siteId);
    res.json({ success: true, camera: sanitizeCameraForClient(updated), zonePoints: zone_points });
  } catch (err: any) {
    res.status(404).json({ error: err.message });
  }
});

// Tenant-scoped disk snapshots serving (prevents cross-tenant filename reads)
app.get('/api/snapshots/:fileName', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const fileName = path.basename(req.params.fileName || '');
  if (!fileName || fileName.includes('..')) {
    return res.status(400).json({ error: 'Invalid snapshot path' });
  }
  if (req.authUser!.role !== 'super_admin') {
    const expectedPrefix = `snap_${(req.authUser!.siteId || '').replace(/[^a-zA-Z0-9_-]/g, '')}__`;
    if (!expectedPrefix || !fileName.startsWith(expectedPrefix)) {
      return res.status(403).json({ error: 'Forbidden snapshot access' });
    }
  }
  const fullPath = path.join(DATA_DIR, 'snapshots', fileName);
  if (!fs.existsSync(fullPath)) {
    return res.status(404).json({ error: 'Snapshot not found' });
  }
  res.sendFile(fullPath);
});

const handleLiveStream = async (req: AuthenticatedRequest, res: Response) => {
  const siteId = resolveScopedSiteId(req);
  const camera = (await store.getCameras(siteId)).find((c) => c.id === req.params.id);
  if (!camera) return res.status(404).send('Camera not found');

  // 1. Prefer live Edge-Agent-relayed stream for private LAN cameras (zero inbound ports)
  if (streamRelayHub.streamRelayedMjpeg(camera.siteId, camera.id, req, res)) {
    return;
  }

  // 2. Fallback to Cloud Direct RTSP transcode for public IP/DDNS cameras
  if (camera.rtspUrl && !camera.rtspUrl.includes('••••••') && !isPrivateOrReservedHost(camera.ipAddress)) {
    streamRtspMjpeg(camera.rtspUrl, req, res, camera.name, false);
    return;
  }

  return res.status(503).json({
    error: 'Camera stream is offline. Start the on-site Edge Agent to relay private LAN cameras, or configure public RTSP.',
  });
};

app.get('/api/cameras/:id/live-stream', requireAuth, handleLiveStream);
app.get('/api/cameras/:id/stream', requireAuth, handleLiveStream);

app.get('/api/cameras/:id/snapshot', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const siteId = resolveScopedSiteId(req);
  const camera = (await store.getCameras(siteId)).find((c) => c.id === req.params.id);
  if (!camera) return res.status(404).json({ error: 'Camera not found' });

  const relayed = streamRelayHub.getLatestFrame(camera.siteId, camera.id, 20000);
  if (relayed) {
    res.setHeader('Content-Type', 'image/jpeg');
    return res.send(relayed);
  }

  if (camera.rtspUrl && !camera.rtspUrl.includes('••••••')) {
    const snap = await captureRtspSnapshot(camera.rtspUrl, 5000);
    if (snap.success && snap.buffer) {
      res.setHeader('Content-Type', 'image/jpeg');
      return res.send(snap.buffer);
    }
  }

  const standbySvg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360">
    <rect width="640" height="360" fill="#090D16"/>
    <text x="320" y="165" fill="#60A5FA" font-family="monospace" font-size="15" text-anchor="middle" font-weight="bold">ACUVISION SURVEILLANCE FEED</text>
    <text x="320" y="195" fill="#64748B" font-family="monospace" font-size="12" text-anchor="middle">Awaiting RTSP Signal / On-Site Edge Agent</text>
  </svg>`;
  res.setHeader('Content-Type', 'image/svg+xml');
  return res.send(standbySvg);
});

app.post('/api/cameras/cloud-direct-setup', requireAuth, requireRole('super_admin', 'installer', 'customer'), async (req: AuthenticatedRequest, res: Response) => {
  const { brand = 'hikvision', publicIp, port = 554, username = 'admin', password, channel = 1, name, location } = req.body || {};
  const siteId = await resolveRequiredSiteId(req, res, req.body?.siteId);
  if (!siteId) return; // checked

  if (!publicIp || !password) {
    return res.status(400).json({ success: false, error: 'Public IP / DDNS and DVR password are required.' });
  }

  let rtspUrl = '';
  if (String(brand).toLowerCase() === 'hikvision') {
    rtspUrl = `rtsp://${encodeURIComponent(username)}:${encodeURIComponent(password)}@${publicIp}:${port}/Streaming/Channels/${channel}02`;
  } else {
    rtspUrl = `rtsp://${encodeURIComponent(username)}:${encodeURIComponent(password)}@${publicIp}:${port}/cam/realmonitor?channel=${channel}&subtype=1`;
  }

  const tcpTest = await testTcpSocket(String(publicIp), Number(port), 3500);
  if (!tcpTest.ok) {
    return res.status(400).json({
      success: false,
      connected: false,
      error: tcpTest.error || `Port ${port} is unreachable on ${publicIp}.`,
    });
  }

  const snap = await captureRtspSnapshot(rtspUrl, 6000);
  const newCamera: Camera = {
    id: `cam-cd-${Date.now()}`,
    name: name || `${String(brand).toUpperCase()} Ch-${channel} (${location || 'Shop Front'})`,
    brand: brand as any,
    ipAddress: String(publicIp),
    port: Number(port),
    channel: Number(channel),
    streamType: 'sub',
    rtspUrl,
    location: location || 'Customer Premises',
    status: 'online',
    resolution: '640x360 (sub)',
    fps: 4,
    lastHeartbeat: 'Just now',
    siteId,
    zonePoints: [{ x: 15, y: 25 }, { x: 85, y: 25 }, { x: 85, y: 85 }, { x: 15, y: 85 }],
  };

  const created = await store.createCamera(newCamera);
  res.json({
    success: true,
    connected: true,
    latencyMs: tcpTest.latencyMs,
    camera: sanitizeCameraForClient(created),
    snapshotCaptured: snap.success,
    snapshotBase64: snap.buffer ? `data:image/jpeg;base64,${snap.buffer.toString('base64')}` : undefined,
    message: `Connected to ${String(brand).toUpperCase()} camera.`,
  });
});

// ==========================================
// CONNECTOR ENDPOINTS
// ==========================================
app.get('/api/connector/status', requireAuth, (_req: Request, res: Response) => {
  res.json(connectorService.getConnectorStatus());
});

app.get('/api/connector/discovered', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const siteId = await resolveRequiredSiteId(req, res, req.query.siteId as string | undefined);
  if (!siteId) return;
  res.json({ devices: streamRelayHub.getDiscoveredDevices(siteId) });
});

app.get('/api/connector/nvrs', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const siteId = resolveScopedSiteId(req, req.query.siteId as string | undefined);
  res.json(await store.getNvrs(siteId));
});

app.post('/api/connector/test-nvr', requireAuth, requireRole('super_admin', 'installer', 'customer'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const siteId = await resolveRequiredSiteId(req, res, req.body?.siteId);
  if (!siteId) return; // checked
    const result = await connectorService.testAndDiscoverNvr({
      ...req.body,
      siteId,
      customerName: req.authUser!.email,
    });
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message || 'Failed to connect to NVR.' });
  }
});

app.post('/api/connector/provision-cameras', requireAuth, requireRole('super_admin', 'installer', 'customer'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const siteId = await resolveRequiredSiteId(req, res, req.body?.siteId);
  if (!siteId) return; // checked
    const result = await connectorService.provisionSelectedCameras({
      ...req.body,
      siteId,
      authorizedBy: req.authUser!.email,
    });
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message || 'Failed to provision cameras.' });
  }
});

// ==========================================
// 4. SECURITY RULES
// ==========================================
app.get('/api/rules', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const siteId = resolveScopedSiteId(req);
  res.json(await store.getRules(siteId));
});

app.put('/api/rules/:id', requireAuth, requireRole('super_admin', 'customer'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const siteId = resolveScopedSiteId(req);
    const updated = await store.updateRule(req.params.id, req.body || {}, siteId);
    res.json(updated);
  } catch (err: any) {
    res.status(404).json({ error: err.message });
  }
});

// ==========================================
// 5. EDGE AGENT INGESTION, ENROLLMENT, KEYS & STREAM RELAY
// ==========================================
app.get('/api/agent/keys', requireAuth, requireRole('super_admin', 'installer', 'customer'), async (req: AuthenticatedRequest, res: Response) => {
  const siteId = await resolveRequiredSiteId(req, res, req.query.siteId as string | undefined);
  if (!siteId) return; // checked
  res.json(await store.listAgentApiKeys(siteId));
});

app.post('/api/agent/keys', requireAuth, requireRole('super_admin', 'installer', 'customer'), async (req: AuthenticatedRequest, res: Response) => {
  const siteId = await resolveRequiredSiteId(req, res, req.body?.siteId);
  if (!siteId) return; // checked
  const fingerprint = typeof req.body?.deviceFingerprint === 'string' ? req.body.deviceFingerprint.trim() : '';
  const created = await store.createAgentApiKey(siteId, fingerprint);
  await store.createAuditLog(
    {
      id: `log-${Date.now()}`,
      timestamp: new Date().toLocaleString(),
      actorEmail: req.authUser!.email,
      actorRole: req.authUser!.role,
      action: 'AGENT_API_KEY_CREATED',
      target: created.id,
      details: `Issued new hashed Edge Agent API key for site ${siteId}`,
      ipAddress: req.ip || '127.0.0.1',
    },
    siteId
  );
  res.status(201).json(created);
});

app.delete('/api/agent/keys/:id', requireAuth, requireRole('super_admin', 'customer'), async (req: AuthenticatedRequest, res: Response) => {
  const siteId = resolveScopedSiteId(req);
  res.json({ success: await store.revokeAgentApiKey(req.params.id, siteId) });
});

app.post('/api/agent/enroll', agentRateLimiter, async (req: Request, res: Response) => {
  const { activationCode, fingerprint } = req.body || {};
  if (!activationCode || !fingerprint) {
    return res.status(400).json({ error: 'activationCode and hardware fingerprint are required' });
  }
  const verify = await store.verifyActivationCode(String(activationCode), String(fingerprint));
  if (!verify.valid || !verify.site) {
    return res.status(403).json({ error: verify.error || 'Unauthorized enrollment attempt' });
  }
  const issued = await store.createAgentApiKey(verify.site.id, String(fingerprint));
  res.status(201).json({
    siteId: verify.site.id,
    siteName: verify.site.name,
    agentApiKey: issued.rawKey,
    keyId: issued.id,
  });
});

app.post('/api/agent/heartbeat', agentRateLimiter, authenticateAgent, async (req: AgentAuthenticatedRequest, res: Response) => {
  const { cpuUsage, fps } = req.body || {};
  const targetSiteId = req.agentAuth!.siteId;
  await store.recordAgentHeartbeat(targetSiteId, req.agentAuth!.fingerprint, Number(cpuUsage || 0), Number(fps || 4));

  const rules = (await store.getRules(targetSiteId)).filter((r) => r.enabled);
  const cameras = (await store.getCameras(targetSiteId)).map(sanitizeCameraForClient);

  res.json({
    status: 'authorized',
    siteId: targetSiteId,
    heartbeatIntervalSec: 60,
    activeRulesCount: rules.length,
    cameras,
    rules,
  });
});

app.post('/api/agent/discovered-devices', agentRateLimiter, authenticateAgent, (req: AgentAuthenticatedRequest, res: Response) => {
  const devices = Array.isArray(req.body?.devices) ? req.body.devices : [];
  streamRelayHub.setDiscoveredDevices(req.agentAuth!.siteId, devices);
  res.json({ success: true, count: devices.length });
});

app.post('/api/agent/stream-frame', agentRateLimiter, authenticateAgent, (req: AgentAuthenticatedRequest, res: Response) => {
  const { cameraId, frameBase64 } = req.body || {};
  if (!cameraId || typeof frameBase64 !== 'string' || frameBase64.length < 100) {
    return res.status(400).json({ error: 'cameraId and valid frameBase64 are required' });
  }
  const cleanB64 = frameBase64.replace(/^data:image\/\w+;base64,/i, '');
  streamRelayHub.pushFrame(req.agentAuth!.siteId, String(cameraId), Buffer.from(cleanB64, 'base64'));
  res.json({ success: true });
});

app.post('/api/agent/alert', agentRateLimiter, authenticateAgent, async (req: AgentAuthenticatedRequest, res: Response) => {
  const { cameraId, cameraName, incidentType, confidence, snapshotBase64, boundingBoxes, summary, details, temporalVerified } = req.body || {};
  const targetSiteId = req.agentAuth!.siteId;
  const cams = await store.getCameras(targetSiteId);
  const cam = cams.find((c) => c.id === cameraId);

  let snapBuffer: Buffer | undefined;
  let safeSnapshot = '';
  if (typeof snapshotBase64 === 'string' && snapshotBase64.length > 50) {
    const cleanB64 = snapshotBase64.replace(/^data:image\/\w+;base64,/i, '');
    snapBuffer = Buffer.from(cleanB64, 'base64');
    safeSnapshot = `data:image/jpeg;base64,${cleanB64}`;
  }

  const alert: Alert = {
    id: `alt-agent-${Date.now()}`,
    cameraId: cam?.id || String(cameraId || 'edge-cam'),
    cameraName: cam?.name || String(cameraName || 'Edge Camera'),
    cameraBrand: cam?.brand || 'hikvision',
    siteId: targetSiteId,
    siteName: req.agentAuth!.siteName,
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    incidentType: incidentType || 'late_night_arrival',
    severity: incidentType === 'weapon' || incidentType === 'fighting' || incidentType === 'fire_smoke' ? 'critical' : 'high',
    status: 'new',
    confidence: Number(confidence || 0.92),
    summary: String(summary || `Edge Agent Detected ${incidentType}`),
    details: String(details || 'Edge analyzer flagged rule trigger.'),
    suggestedAction: 'Review live feed and dispatch security.',
    snapshotUrl: safeSnapshot,
    boundingBoxes: Array.isArray(boundingBoxes) ? boundingBoxes : [],
  };

  const created = await store.createAlert(alert, snapBuffer, {
    modelUsed: 'edge-cv-temporal',
    temporalVerified: temporalVerified !== false,
  });
  void dispatchRealtimeNotifications(created, snapBuffer);
  res.status(201).json({ success: true, alert: created });
});

// ==========================================
// 6. AI VISION DETECTOR & MEASURED ACCURACY METRICS
// ==========================================
app.post('/api/detect-incident', aiRateLimiter, requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const { image, incidentHint, frameTimestamps, cameraId } = req.body || {};
  try {
    const result = await analyzeSecurityFrame(
      image || '',
      incidentHint,
      frameTimestamps,
      typeof cameraId === 'string' && cameraId ? cameraId : req.authUser!.siteId || 'cam-live'
    );
    res.setHeader('Content-Type', 'application/json');
    res.json(result);
  } catch (err: any) {
    res.setHeader('Content-Type', 'application/json');
    res.status(200).json({
      incidentDetected: false,
      incidentType: 'none',
      confidence: 0,
      severity: 'low',
      analysisError: true,
      summary: 'Analysis temporarily deferred by server.',
      details: err.message || 'Detection failed gracefully',
      suggestedAction: 'Edge motion monitoring continues.',
    });
  }
});

app.get('/api/metrics/accuracy', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const siteId = resolveScopedSiteId(req, req.query.siteId as string | undefined);
  const siteMetrics = await store.getMeasuredAccuracyMetrics(siteId);
  const engineMetrics = getIncidentDetectorMetrics();
  res.json({ ...siteMetrics, engine: engineMetrics });
});

// ==========================================
// 7. SITES, LEADS & ACTIVATION CODES
// ==========================================
app.get('/api/sites', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const siteId = resolveScopedSiteId(req);
  res.json(await store.getSites(siteId));
});

app.put('/api/sites/:id', requireAuth, requireRole('super_admin'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const updated = await store.updateSite(req.params.id, req.body || {});
    res.json(updated);
  } catch (err: any) {
    res.status(404).json({ error: err.message });
  }
});

app.get('/api/leads', requireAuth, requireRole('super_admin', 'installer'), async (req: AuthenticatedRequest, res: Response) => {
  const installerFilter = req.authUser!.role === 'installer' ? req.authUser!.id : undefined;
  res.json(await store.getLeads(installerFilter));
});

app.post('/api/leads', requireAuth, requireRole('super_admin', 'installer'), async (req: AuthenticatedRequest, res: Response) => {
  const body = req.body || {};
  const lead = {
    id: `lead-${Date.now()}`,
    installerId: req.authUser!.id,
    installerName: req.authUser!.name,
    customerName: String(body.customerName || ''),
    phone: String(body.phone || ''),
    siteType: body.siteType || 'retail_shop',
    cameraCount: Number(body.cameraCount || 4),
    brand: body.brand || 'hikvision',
    status: 'pending' as const,
    monthlyCommission: Number(body.cameraCount || 4) * 75,
    notes: String(body.notes || ''),
    createdAt: new Date().toISOString().slice(0, 10),
  };
  res.status(201).json(await store.createLead(lead));
});

app.patch('/api/leads/:id', requireAuth, requireRole('super_admin'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    res.json(await store.updateLead(req.params.id, req.body || {}));
  } catch (err: any) {
    res.status(404).json({ error: err.message });
  }
});

app.get('/api/activation-codes', requireAuth, requireRole('super_admin'), async (_req: AuthenticatedRequest, res: Response) => {
  res.json(await store.getActivationCodes());
});

app.post('/api/activation-codes', requireAuth, requireRole('super_admin'), async (req: AuthenticatedRequest, res: Response) => {
  const { siteId } = req.body || {};
  const sites = await store.getSites();
  const site = sites.find((s) => s.id === siteId) || sites[0];
  const randomSuffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  const codeStr = `ACU-${site.id.replace('site-', 'SIT').toUpperCase()}-${Date.now().toString().slice(-4)}-${randomSuffix}`;

  const newCode = {
    id: `code-${Date.now()}`,
    code: codeStr,
    siteId: site.id,
    siteName: site.name,
    installerId: req.authUser!.id,
    createdAt: new Date().toISOString().slice(0, 10),
    expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    status: 'available' as const,
  };

  res.status(201).json(await store.createActivationCode(newCode));
});

app.delete('/api/activation-codes/:id', requireAuth, requireRole('super_admin'), async (req: AuthenticatedRequest, res: Response) => {
  res.json({ success: await store.revokeActivationCode(req.params.id) });
});

// ==========================================
// 8. AUDIT LOGS, NOTIFICATIONS, TELEGRAM, PUSH, VEHICLES, SUSPECTS, SOS
// ==========================================
app.get('/api/audit-logs', requireAuth, requireRole('super_admin', 'customer'), async (req: AuthenticatedRequest, res: Response) => {
  const siteId = resolveScopedSiteId(req);
  res.json(await store.getAuditLogs(siteId));
});

app.get('/api/notifications', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const siteId = await resolveRequiredSiteId(req, res, req.query.siteId as string | undefined);
  if (!siteId) return; // checked
  const settings = await store.getNotifications(siteId);
  res.json({
    ...settings,
    telegramBotToken: settings.telegramBotToken ? `••••${settings.telegramBotToken.slice(-6)}` : '',
  });
});

app.put('/api/notifications', requireAuth, requireRole('super_admin', 'customer'), async (req: AuthenticatedRequest, res: Response) => {
  const siteId = await resolveRequiredSiteId(req, res, req.body?.siteId);
  if (!siteId) return; // checked
  const updates = { ...(req.body || {}) };
  if (typeof updates.telegramBotToken === 'string' && updates.telegramBotToken.startsWith('••••')) {
    delete updates.telegramBotToken;
  }
  const updated = await store.updateNotifications(updates, siteId);
  res.json({
    ...updated,
    telegramBotToken: updated.telegramBotToken ? `••••${updated.telegramBotToken.slice(-6)}` : '',
  });
});

app.post('/api/notifications/test-telegram', requireAuth, requireRole('super_admin', 'customer'), async (req: AuthenticatedRequest, res: Response) => {
  const siteId = await resolveRequiredSiteId(req, res, req.body?.siteId);
  if (!siteId) return; // checked
  const settings = await store.getNotifications(siteId);
  const botToken = req.body?.botToken && !String(req.body.botToken).startsWith('••••') ? String(req.body.botToken) : settings.telegramBotToken || '';
  const chatId = req.body?.chatId ? String(req.body.chatId) : settings.telegramChatId || '';

  const result = await notificationDispatcher.sendTelegramAlert(
    { enabled: true, botToken, chatId },
    {
      incidentType: 'perimeter_intrusion',
      severity: 'high',
      cameraName: 'Test Verification',
      siteName: 'AcuVision AI',
      summary: 'Telegram instant alert channel is connected and working.',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      confidence: 1,
      snapshotUrl: '',
    }
  );
  if (!result.ok) {
    return res.status(400).json({ success: false, error: result.error });
  }
  res.json({ success: true, message: 'Test alert sent to Telegram!' });
});

app.get('/api/push/vapid-public-key', requireAuth, (_req: Request, res: Response) => {
  res.json({ publicKey: notificationDispatcher.getVapidPublicKey(DATA_DIR) });
});

app.post('/api/push/subscribe', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const { subscription } = req.body || {};
  const siteId = await resolveRequiredSiteId(req, res, req.body?.siteId);
  if (!siteId) return; // checked
  if (!subscription?.endpoint || !subscription?.keys?.p256dh || !subscription?.keys?.auth) {
    return res.status(400).json({ error: 'Valid PushSubscription object is required' });
  }
  await store.upsertPushSubscription({
    id: `push-${Date.now()}`,
    siteId,
    endpoint: subscription.endpoint,
    p256dh: subscription.keys.p256dh,
    auth: subscription.keys.auth,
  });
  res.json({ success: true, message: 'Web Push subscription saved' });
});

app.post('/api/push/test', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const siteId = await resolveRequiredSiteId(req, res, req.body?.siteId);
  if (!siteId) return; // checked
  const subs = await store.getPushSubscriptions(siteId);
  const result = await notificationDispatcher.sendWebPushToAll(
    DATA_DIR,
    subs,
    {
      title: '🚨 AcuVision AI Test Alert',
      body: 'Browser push notifications are configured and working.',
      url: '/',
    },
    (ep) => store.deletePushSubscription(ep)
  );
  res.json({ success: true, ...result });
});

app.get('/api/vehicles', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const siteId = resolveScopedSiteId(req);
  res.json(await store.getVehicles(siteId));
});

app.post('/api/vehicles', requireAuth, requireRole('super_admin', 'customer'), async (req: AuthenticatedRequest, res: Response) => {
  const body = req.body || {};
  const siteId = await resolveRequiredSiteId(req, res, body.siteId);
  if (!siteId) return; // checked
  const veh = {
    id: `veh-${Date.now()}`,
    plateNumber: String(body.plateNumber || '').toUpperCase().slice(0, 24),
    vehicleType: body.vehicleType || 'car',
    status: body.status || 'whitelisted',
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    confidence: Number(body.confidence || 0.98),
    location: String(body.location || 'Main Gate'),
    notes: String(body.notes || ''),
    snapshotUrl: sanitizeSnapshotInput(body.snapshotUrl),
    siteId,
  };
  res.status(201).json(await store.createVehicle(veh));
});

app.delete('/api/vehicles/:id', requireAuth, requireRole('super_admin', 'customer'), async (req: AuthenticatedRequest, res: Response) => {
  const siteId = resolveScopedSiteId(req);
  res.json({ success: await store.deleteVehicle(req.params.id, siteId) });
});

app.get('/api/suspects', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const siteId = resolveScopedSiteId(req);
  res.json(await store.getSuspects(siteId));
});

app.post('/api/suspects', requireAuth, requireRole('super_admin', 'customer'), async (req: AuthenticatedRequest, res: Response) => {
  const body = req.body || {};
  const siteId = await resolveRequiredSiteId(req, res, body.siteId);
  if (!siteId) return; // checked
  const sus = {
    id: `sus-${Date.now()}`,
    alias: String(body.alias || 'Unknown Person').slice(0, 80),
    riskLevel: body.riskLevel || 'watch',
    disguiseType: String(body.disguiseType || 'None'),
    pastIncidentsCount: Number(body.pastIncidentsCount || 1),
    totalLossAmount: String(body.totalLossAmount || '₹0'),
    lastSeenDate: String(body.lastSeenDate || new Date().toISOString().slice(0, 10)),
    lastSeenCamera: String(body.lastSeenCamera || 'Store Camera'),
    notes: String(body.notes || ''),
    snapshotUrl: sanitizeSnapshotInput(body.snapshotUrl),
    siteId,
  };
  res.status(201).json(await store.createSuspect(sus));
});

app.delete('/api/suspects/:id', requireAuth, requireRole('super_admin', 'customer'), async (req: AuthenticatedRequest, res: Response) => {
  const siteId = resolveScopedSiteId(req);
  res.json({ success: await store.deleteSuspect(req.params.id, siteId) });
});

app.post('/api/sos/broadcast', requireAuth, requireRole('super_admin', 'customer'), async (req: AuthenticatedRequest, res: Response) => {
  const siteId = await resolveRequiredSiteId(req, res, req.body?.siteId);
  if (!siteId) return; // checked
  const sites = await store.getSites(siteId);
  const site = sites[0] || { id: siteId, name: 'Monitored Facility' };

  const sosAlert: Alert = {
    id: `alt-sos-${Date.now()}`,
    cameraId: 'all-channels',
    cameraName: 'All Channels',
    cameraBrand: 'hikvision',
    siteId: site.id,
    siteName: site.name,
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    incidentType: 'perimeter_intrusion',
    severity: 'critical',
    status: 'new',
    confidence: 1.0,
    summary: `🚨 EMERGENCY SOS TRIGGERED at ${site.name}`,
    details: 'Manual panic SOS activated by operator. Dispatched to configured Telegram & Web Push channels.',
    suggestedAction: 'Contact local authorities (112) and verify live camera feeds immediately.',
    snapshotUrl: '',
  };

  const created = await store.createAlert(sosAlert);
  await store.createAuditLog(
    {
      id: `log-${Date.now()}`,
      timestamp: new Date().toLocaleString(),
      actorEmail: req.authUser!.email,
      actorRole: req.authUser!.role,
      action: 'EMERGENCY_SOS_BROADCAST',
      target: site.name,
      details: 'Triggered SOS alert and dispatched Telegram / Web Push notifications',
      ipAddress: req.ip || '127.0.0.1',
    },
    site.id
  );

  await dispatchRealtimeNotifications(created);
  res.json({ success: true, alert: created });
});

// ==========================================
// 9. ERROR BOUNDARY & SERVER STARTUP
// ==========================================
app.use((err: any, req: Request, res: Response, _next: NextFunction) => {
  console.error(`[Unhandled Server Error] ${req.method} ${req.url}:`, err);
  if (!res.headersSent) {
    res.status(500).json({
      error: 'Internal Server Error',
      message: isProduction ? 'An unexpected server error occurred' : err.message,
    });
  }
});

async function startServer() {
  const distPath = path.resolve(process.cwd(), 'dist');
  const backendOnly = process.env.BACKEND_ONLY === 'true';
  const hasFrontendDist = !backendOnly && fs.existsSync(path.join(distPath, 'index.html'));

  if (!isProduction && !backendOnly) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
    console.log('[Server] Mounted Vite development middleware');
  } else if (hasFrontendDist) {
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
    console.log(`[Server] Serving production static files from ${distPath}`);
  } else {
    app.get('/', (_req: Request, res: Response) => {
      res.json({
        service: 'AcuVision AI Backend API & RTSP Stream Engine',
        status: 'running',
        storageMode: store.getMode(),
        health: '/api/health',
        ready: '/api/ready',
      });
    });
    console.log('[Server] Running in BACKEND_ONLY API + RTSP Streaming mode');
  }

  const server = app.listen(Number(PORT), '0.0.0.0', () => {
    console.log(`=======================================================`);
    console.log(` AcuVision AI Production Server Running`);
    console.log(` URL: http://0.0.0.0:${PORT}`);
    console.log(` Storage: ${store.getMode().toUpperCase()} (${DATA_DIR})`);
    console.log(` FFmpeg: ${isFfmpegAvailable() ? 'READY' : 'NOT FOUND'}`);
    console.log(` Gemini Vision: ${process.env.GEMINI_API_KEY ? 'CONFIGURED' : 'NOT SET'}`);
    console.log(`=======================================================`);

    cloudAnomalyEngine.start();
  });

  const gracefulShutdown = (signal: string) => {
    console.log(`[Server] Received ${signal}. Gracefully stopping streams and closing server...`);
    cloudAnomalyEngine.stop();
    shutdownAllStreams();
    server.close(() => {
      console.log('[Server] HTTP server closed cleanly.');
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('Failed to start AcuVision AI server:', err);
  process.exit(1);
});
