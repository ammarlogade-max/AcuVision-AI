import { apiFetch } from './api.ts';

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    return null;
  }
  try {
    const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    await navigator.serviceWorker.ready;
    return reg;
  } catch (err) {
    console.error('[WebPush] Service Worker registration failed:', err);
    return null;
  }
}

export async function subscribeToWebPush(siteId: string = 'site-01'): Promise<{ success: boolean; error?: string }> {
  try {
    if (!('Notification' in window)) {
      return { success: false, error: 'Browser notifications are not supported here' };
    }

    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      return { success: false, error: 'Notification permission denied by user' };
    }

    const reg = await registerServiceWorker();
    if (!reg) {
      return { success: false, error: 'Service Worker / PushManager not supported in this browser' };
    }

    const keyRes = await apiFetch('/api/push/vapid-public-key');
    if (!keyRes.ok) {
      return { success: false, error: 'Could not retrieve push server key' };
    }
    const { publicKey } = await keyRes.json();
    if (!publicKey) {
      return { success: false, error: 'Missing VAPID public key on server' };
    }

    let subscription = await reg.pushManager.getSubscription();
    if (!subscription) {
      subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlB64ToUint8Array(publicKey) as unknown as BufferSource,
      });
    }

    const subRes = await apiFetch('/api/push/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        siteId,
        subscription: subscription.toJSON(),
      }),
    });

    if (!subRes.ok) {
      return { success: false, error: 'Failed to persist push subscription on server' };
    }

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Push subscription failed' };
  }
}

function urlB64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}
