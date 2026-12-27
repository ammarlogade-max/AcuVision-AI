import { ConnectivityProvider } from './ConnectivityProvider.ts';
import { RtspCloudDirectProvider } from './RtspCloudDirectProvider.ts';
import { OutboundTunnelProvider } from './OutboundTunnelProvider.ts';
import { NativeVendorApiProvider } from './NativeVendorApiProvider.ts';
import { ConnectivityMode } from '../../types/index.ts';

class ConnectivityRegistry {
  private providers: Map<ConnectivityMode, ConnectivityProvider> = new Map();

  constructor() {
    this.registerProvider(new RtspCloudDirectProvider());
    this.registerProvider(new OutboundTunnelProvider());
    this.registerProvider(new NativeVendorApiProvider());
  }

  public registerProvider(provider: ConnectivityProvider): void {
    this.providers.set(provider.mode, provider);
  }

  public getProvider(mode?: ConnectivityMode): ConnectivityProvider {
    const selectedMode = mode || 'cloud_direct_rtsp';
    const provider = this.providers.get(selectedMode);
    if (!provider) {
      console.warn(`[ConnectivityRegistry] Unknown mode '${selectedMode}', defaulting to Cloud-Direct RTSP.`);
      return this.providers.get('cloud_direct_rtsp')!;
    }
    return provider;
  }

  public getAllModes(): Array<{ mode: ConnectivityMode; displayName: string }> {
    return Array.from(this.providers.values()).map(p => ({
      mode: p.mode,
      displayName: p.displayName,
    }));
  }
}

export const connectivityRegistry = new ConnectivityRegistry();
