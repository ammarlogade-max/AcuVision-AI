import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { Alert } from '../types/index.ts';

const require = createRequire(import.meta.url);
const webpush = require('web-push') as typeof import('web-push');

export interface PushSubscriptionRecord {
  id: string;
  siteId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface TelegramConfig {
  enabled: boolean;
  botToken: string;
  chatId: string;
}

class NotificationDispatcher {
  private vapidPublicKey = '';
  private vapidPrivateKey = '';
  private vapidInitialized = false;

  public initVapid(dataDir: string): void {
    if (this.vapidInitialized) return;
    let pub = process.env.VAPID_PUBLIC_KEY || '';
    let priv = process.env.VAPID_PRIVATE_KEY || '';

    if (!pub || !priv) {
      const vapidFile = path.join(dataDir, 'vapid-keys.json');
      try {
        if (fs.existsSync(vapidFile)) {
          const parsed = JSON.parse(fs.readFileSync(vapidFile, 'utf-8'));
          pub = parsed.publicKey || '';
          priv = parsed.privateKey || '';
        }
        if (!pub || !priv) {
          const generated = webpush.generateVAPIDKeys();
          pub = generated.publicKey;
          priv = generated.privateKey;
          if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
          fs.writeFileSync(vapidFile, JSON.stringify({ publicKey: pub, privateKey: priv }, null, 2), 'utf-8');
        }
      } catch (err) {
        const generated = webpush.generateVAPIDKeys();
        pub = generated.publicKey;
        priv = generated.privateKey;
      }
    }

    this.vapidPublicKey = pub;
    this.vapidPrivateKey = priv;
    const subject = process.env.VAPID_SUBJECT || 'mailto:alerts@acuvision.ai';
    webpush.setVapidDetails(subject, pub, priv);
    this.vapidInitialized = true;
  }

  public getVapidPublicKey(dataDir: string): string {
    this.initVapid(dataDir);
    return this.vapidPublicKey;
  }

  public async sendWebPushToAll(
    dataDir: string,
    subscriptions: PushSubscriptionRecord[],
    payload: { title: string; body: string; url?: string },
    onExpired?: (endpoint: string) => Promise<void>
  ): Promise<{ sent: number; failed: number }> {
    this.initVapid(dataDir);
    let sent = 0;
    let failed = 0;

    for (const sub of subscriptions) {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          JSON.stringify({
            title: payload.title,
            body: payload.body,
            data: { url: payload.url || '/' },
          })
        );
        sent++;
      } catch (err: any) {
        failed++;
        if ((err?.statusCode === 404 || err?.statusCode === 410) && onExpired) {
          await onExpired(sub.endpoint).catch(() => {});
        }
      }
    }
    return { sent, failed };
  }

  public async sendTelegramAlert(
    config: TelegramConfig,
    alert: Pick<Alert, 'incidentType' | 'severity' | 'cameraName' | 'siteName' | 'summary' | 'timestamp' | 'confidence' | 'snapshotUrl'>,
    snapshotBuffer?: Buffer
  ): Promise<{ ok: boolean; error?: string }> {
    const botToken = (config.botToken || process.env.TELEGRAM_BOT_TOKEN || '').trim();
    const chatId = (config.chatId || process.env.TELEGRAM_CHAT_ID || '').trim();

    if (!config.enabled && !process.env.TELEGRAM_BOT_TOKEN) {
      return { ok: false, error: 'Telegram alerts are disabled' };
    }
    if (!botToken || !chatId) {
      return { ok: false, error: 'Telegram Bot Token and Chat ID are required' };
    }

    const caption = [
      `🚨 *AcuVision AI ${alert.severity.toUpperCase()} ALERT*`,
      `• *Type:* ${alert.incidentType.replace(/_/g, ' ')}`,
      `• *Camera:* ${alert.cameraName}`,
      `• *Site:* ${alert.siteName}`,
      `• *Time:* ${alert.timestamp} (${Math.round((alert.confidence || 0.9) * 100)}% conf)`,
      `• *Details:* ${alert.summary}`,
    ].join('\n');

    try {
      let imgBuffer = snapshotBuffer;
      if (!imgBuffer && alert.snapshotUrl?.startsWith('data:image/')) {
        const b64 = alert.snapshotUrl.split(',')[1];
        if (b64) imgBuffer = Buffer.from(b64, 'base64');
      }

      if (imgBuffer && imgBuffer.length > 100) {
        const form = new FormData();
        form.append('chat_id', chatId);
        form.append('caption', caption);
        form.append('parse_mode', 'Markdown');
        form.append('photo', new Blob([new Uint8Array(imgBuffer)], { type: 'image/jpeg' }), 'snapshot.jpg');
        const res = await fetch(`https://api.telegram.org/bot${botToken}/sendPhoto`, {
          method: 'POST',
          body: form,
        });
        const data: any = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) {
          return { ok: false, error: data.description || `Telegram HTTP ${res.status}` };
        }
        return { ok: true };
      }

      const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: caption,
          parse_mode: 'Markdown',
        }),
      });
      const data: any = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        return { ok: false, error: data.description || `Telegram HTTP ${res.status}` };
      }
      return { ok: true };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Telegram request failed' };
    }
  }
}

export const notificationDispatcher = new NotificationDispatcher();
