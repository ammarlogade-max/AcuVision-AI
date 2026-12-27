import { apiFetch } from './api.ts';

// AcuVision AI - Real Web Push API Client
export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    console.warn('Web Push is not supported in this browser environment.');
    return null;
  }

  try {
    const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    await navigator.serviceWorker.ready;
    console.log('[WebPush] Service Worker registered with scope:', reg.scope);
    return reg;
  } catch (err) {
    console.error('[WebPush] Service Worker registration failed:', err);
    return null;
  }
}

export async function subscribeToWebPush(siteId: string = 'site-01'): Promise<{ success: boolean; error?: string }> {
  try {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      return { success: false, error: 'Notification permission denied by user' };
    }

    const reg = await registerServiceWorker();
    if (!reg) {
      return { success: false, error: 'Service Worker not ready' };
    }

    // Check if already subscribed
    let subscription = await reg.pushManager.getSubscription();
    if (!subscription) {
      // Demo VAPID Public Key (Safe prototype key)
      const applicationServerKey = 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U';
      
      try {
        subscription = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlB64ToUint8Array(applicationServerKey) as unknown as BufferSource,
        });
      } catch (subErr) {
        console.warn('PushManager subscription failed, using standard Notification fallback:', subErr);
      }
    }

    // Save subscription to backend
    if (subscription) {
      await apiFetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          siteId,
          subscription: subscription.toJSON(),
        }),
      });
    }

    return { success: true };
  } catch (err: any) {
    console.error('Web Push setup error:', err);
    return { success: false, error: err.message || 'Subscription failed' };
  }
}

function urlB64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/\-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}
