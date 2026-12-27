import crypto from 'crypto';
import net from 'net';
import { UserRole } from '../types/index.ts';

const AUTH_SECRET = process.env.AUTH_SECRET || process.env.VAULT_SECRET_KEY || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

if (process.env.NODE_ENV === 'production' && !process.env.AUTH_SECRET) {
  console.warn('[Security] WARNING: AUTH_SECRET is not set; sessions will reset on restart.');
}

export interface SessionPayload {
  userId: string;
  email: string;
  name: string;
  role: UserRole;
  siteId?: string;
  iat: number;
  exp: number;
}

/**
 * Hashes a plaintext password with a per-user random salt using scrypt.
 */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

/**
 * Verifies a password against a stored scrypt hash or legacy plaintext string in constant time.
 */
export function verifyPassword(password: string, stored: string): boolean {
  if (!password || !stored) return false;
  if (stored.startsWith('scrypt$')) {
    const [, salt, hashHex] = stored.split('$');
    if (!salt || !hashHex) return false;
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(hashHex, 'hex');
    return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
  }
  const a = Buffer.from(password);
  const b = Buffer.from(stored);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Issues an HMAC-SHA256 signed session token with a 24-hour expiration.
 */
export function signSessionToken(user: {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  siteId?: string;
}): string {
  const now = Date.now();
  const payload: SessionPayload = {
    userId: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    siteId: user.siteId,
    iat: now,
    exp: now + TOKEN_TTL_MS,
  };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', AUTH_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

/**
 * Verifies signature and expiration of an HMAC session token.
 */
export function verifySessionToken(token: string): SessionPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [body, sig] = parts;
    const expectedSig = crypto.createHmac('sha256', AUTH_SECRET).update(body).digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return null;
    }
    const decoded = JSON.parse(Buffer.from(body, 'base64url').toString('utf-8')) as SessionPayload;
    if (!decoded.exp || Date.now() > decoded.exp) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

/**
 * Masks embedded username/password credentials in RTSP URLs before returning to browsers.
 */
export function maskRtspUrl(rtspUrl: string): string {
  if (!rtspUrl) return '';
  return rtspUrl.replace(/^(rtsps?:\/\/)([^:@/]+):([^@/]+)@/i, '$1$2:••••••@');
}

/**
 * Validates that a camera stream URL strictly uses rtsp:// or rtsps:// (blocks file://, lavfi, concat:).
 */
export function assertValidRtspUrl(rawUrl: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!/^rtsps?:\/\//i.test(trimmed)) {
    throw new Error('Stream URL must start with rtsp:// or rtsps://');
  }
  if (/[\r\n\0]/.test(trimmed)) {
    throw new Error('Invalid characters in RTSP URL');
  }
  return trimmed;
}

/**
 * Checks whether an IP or hostname belongs to private/loopback/metadata space (SSRF guard).
 */
export function isPrivateOrReservedHost(host: string): boolean {
  const h = host.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!h) return true;
  if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal')) return true;

  if (net.isIPv4(h)) {
    const parts = h.split('.').map(Number);
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true; // 0.0.0.0/8, 10/8, 127/8
    if (a === 169 && b === 254) return true; // link-local / cloud metadata 169.254.169.254
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16/12
    if (a === 192 && b === 168) return true; // 192.168/16
    if (a >= 224) return true; // multicast / reserved
    return false;
  }

  if (net.isIPv6(h)) {
    if (h === '::1' || h === '::' || h.startsWith('fe80:') || h.startsWith('fc') || h.startsWith('fd')) {
      return true;
    }
    return false;
  }

  return false;
}

/**
 * Validates remote HTTP image URLs to prevent SSRF against localhost / VPC / cloud metadata.
 */
export function assertSafeHttpImageUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid image URL');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Unsupported image URL protocol');
  }
  if (isPrivateOrReservedHost(parsed.hostname)) {
    throw new Error('Private or internal network URLs are blocked');
  }
  return parsed;
}

/**
 * Sanitizes snapshot image data URIs or paths to prevent stored SVG/XSS payloads.
 */
export function sanitizeSnapshotInput(snapshot: string | undefined): string {
  if (!snapshot) return '';
  const trimmed = snapshot.trim();
  if (trimmed.startsWith('/api/snapshots/') && !trimmed.includes('..')) {
    return trimmed;
  }
  if (/^https:\/\//i.test(trimmed)) {
    return trimmed;
  }
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  return '';
}
