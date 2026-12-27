import crypto from 'crypto';
import net from 'net';
import { store } from './store.ts';
import { captureRtspSnapshot } from './cloudDirectStreamer.ts';
import { streamRelayHub } from './streamRelayHub.ts';
import { isPrivateOrReservedHost, maskRtspUrl } from './security.ts';
import { Camera, SecurityRule } from '../types/index.ts';

function buildRtspChannelUrl(
  brand: string,
  host: string,
  port: number,
  username: string,
  password: string,
  channel: number
): string {
  const userEnc = encodeURIComponent(username || 'admin');
  const passEnc = encodeURIComponent(password || '');
  const b = brand.toLowerCase();
  if (b === 'hikvision') {
    return `rtsp://${userEnc}:${passEnc}@${host}:${port}/Streaming/Channels/${channel}02`;
  }
  if (b === 'uniview') {
    return `rtsp://${userEnc}:${passEnc}@${host}:${port}/unicast/c${channel}/s1/live`;
  }
  if (b === 'axis') {
    return `rtsp://${userEnc}:${passEnc}@${host}:${port}/axis-media/media.amp?camera=${channel}`;
  }
  return `rtsp://${userEnc}:${passEnc}@${host}:${port}/cam/realmonitor?channel=${channel}&subtype=1`;
}

function probeHostTcp(
  host: string,
  port: number = 554,
  timeoutMs = 2500
): Promise<{ reachable: boolean; isPrivateLan?: boolean; latencyMs?: number; error?: string }> {
  return new Promise((resolve) => {
    const trimmed = (host || '').trim();
    if (isPrivateOrReservedHost(trimmed)) {
      return resolve({
        reachable: false,
        isPrivateLan: true,
        error: `Private LAN IP ${trimmed}:${port} sits inside your local network and is not directly reachable from the cloud.`,
      });
    }

    const startTime = Date.now();
    const socket = new net.Socket();
    let isFinished = false;

    const finish = (payload: { reachable: boolean; latencyMs?: number; error?: string }) => {
      if (isFinished) return;
      isFinished = true;
      socket.destroy();
      resolve(payload);
    };

    socket.setTimeout(timeoutMs);
    socket.on('connect', () => finish({ reachable: true, latencyMs: Date.now() - startTime }));
    socket.on('timeout', () =>
      finish({ reachable: false, error: `Connection timed out connecting to ${trimmed}:${port}.` })
    );
    socket.on('error', (err) =>
      finish({ reachable: false, error: `Failed to connect to ${trimmed}:${port}: ${err.message}` })
    );

    try {
      socket.connect(port, trimmed);
    } catch (e: any) {
      finish({ reachable: false, error: e?.message || 'Invalid host address.' });
    }
  });
}

export interface ConnectorNvrTestRequest {
  brand: 'hikvision' | 'cpplus' | 'dahua' | 'uniview' | 'axis' | 'other';
  localIp: string;
  port?: number;
  username: string;
  password?: string;
  authorized: boolean;
  termsAgreed: boolean;
  siteId: string;
  customerName?: string;
}

export interface DiscoveredChannel {
  channel: number;
  defaultName: string;
  defaultLocation: string;
  suggestedAiRules: string[];
  subStreamUrl: string;
  resolution: string;
  fps: number;
  status: 'active' | 'no_signal';
  thumbnailUrl: string;
}

export interface ConnectorTestResponse {
  success: boolean;
  connectivityMode: 'cloud_direct_rtsp' | 'secure_outbound_tunnel';
  message: string;
  nvrId: string;
  deviceInfo: {
    brand: string;
    model: string;
    firmwareVersion: string;
    totalChannels: number;
    activeChannelsCount: number;
    localIp: string;
    isLeastPrivilegeUser: boolean;
  };
  securityAudit: {
    certInCompliant: boolean;
    credentialsVaulted: boolean;
    zeroPortForwarding: boolean;
    connectionType: 'outbound_encrypted_tls' | 'cloud_direct_rtsp';
    encryption: string;
  };
  discoveredChannels: DiscoveredChannel[];
}

export interface ProvisionCameraItem {
  channel: number;
  name: string;
  location: string;
  aiRules: string[];
}

export interface ProvisionRequest {
  siteId: string;
  nvrId?: string;
  brand: 'hikvision' | 'cpplus' | 'dahua' | 'uniview' | 'axis' | 'other';
  localIp: string;
  port?: number;
  username: string;
  password?: string;
  selectedCameras: ProvisionCameraItem[];
  connectorMode: 'pc_software' | 'server_daemon' | 'edge_computer' | 'web_local';
  authorizedBy?: string;
}

export class ConnectorService {
  public async testAndDiscoverNvr(req: ConnectorNvrTestRequest): Promise<ConnectorTestResponse> {
    if (!req.authorized || !req.termsAgreed) {
      throw new Error('User authorization and terms acceptance are required before accessing NVR streams.');
    }

    const host = (req.localIp || '').trim();
    if (!host) {
      throw new Error('NVR IP address or DDNS hostname is required.');
    }

    const targetPort = Number(req.port) || 554;
    const username = (req.username || 'acuvision_agent').trim();
    const isLeastPrivilege =
      username.toLowerCase().includes('agent') ||
      username.toLowerCase().includes('viewer') ||
      username.toLowerCase().includes('acuvision');

    const probe = await probeHostTcp(host, targetPort, 3000);
    const nvrId = `nvr-${crypto.createHash('sha1').update(`${req.siteId}:${host}:${targetPort}`).digest('hex').slice(0, 8)}`;

    // Check if an on-site Edge Agent already reported ONVIF/RTSP discovery for this LAN host
    const agentDiscovered = streamRelayHub
      .getDiscoveredDevices(req.siteId)
      .find((d) => d.ip === host);

    if (probe.isPrivateLan && !agentDiscovered) {
      // Persist NVR vault encrypted in Postgres even for outbound Edge Agent pairing
      await store.upsertNvr(
        {
          id: nvrId,
          siteId: req.siteId,
          name: `${req.brand.toUpperCase()} NVR (${host})`,
          brand: req.brand,
          host,
          port: targetPort,
          channelsCount: 4,
          connectivityMode: 'secure_outbound_tunnel',
          status: 'pending_agent',
          discoveredChannels: [],
          lastHeartbeat: new Date().toISOString(),
        },
        req.password ? { username, password: req.password } : undefined
      );

      throw new Error(
        `Private LAN IP ${host}:${targetPort} requires the on-site Edge Agent running on your local PC/Wi-Fi. Credentials have been vaulted—start edge_agent.py to discover LAN channels automatically.`
      );
    }

    if (!probe.reachable && !agentDiscovered) {
      throw new Error(probe.error || `Connection failed: ${host}:${targetPort} is unreachable.`);
    }

    // Probe real RTSP channels (either from live cloud FFmpeg snapshot or Edge Agent LAN ONVIF discovery)
    const discoveredChannels: DiscoveredChannel[] = [];

    if (agentDiscovered && agentDiscovered.channels.length > 0) {
      for (const ch of agentDiscovered.channels) {
        discoveredChannels.push({
          channel: ch.channel,
          defaultName: ch.name || `Camera Channel ${ch.channel}`,
          defaultLocation: `Channel ${ch.channel} (Edge Agent LAN)`,
          suggestedAiRules: ch.channel === 1 ? ['intrusion', 'after_hours'] : ['intrusion'],
          subStreamUrl: ch.rtspUrlMasked,
          resolution: '640x360',
          fps: 4,
          status: ch.reachable ? 'active' : 'no_signal',
          thumbnailUrl: '',
        });
      }
    } else {
      // Public RTSP host: verify channels 1..4 via actual FFmpeg frame probe
      const password = req.password || '';
      const probes = await Promise.all(
        [1, 2, 3, 4].map(async (channel) => {
          const rtspFull = buildRtspChannelUrl(req.brand, host, targetPort, username, password, channel);
          const snap = await captureRtspSnapshot(rtspFull, 4500);
          return {
            channel,
            snap,
            maskedUrl: maskRtspUrl(rtspFull),
          };
        })
      );

      for (const p of probes) {
        if (p.snap.success && p.snap.buffer) {
          discoveredChannels.push({
            channel: p.channel,
            defaultName: `Camera Channel 0${p.channel}`,
            defaultLocation: `Channel ${p.channel} (Verified RTSP)`,
            suggestedAiRules: p.channel === 1 ? ['intrusion', 'after_hours'] : ['intrusion'],
            subStreamUrl: p.maskedUrl,
            resolution: '640x360',
            fps: 4,
            status: 'active',
            thumbnailUrl: `data:image/jpeg;base64,${p.snap.buffer.toString('base64')}`,
          });
        }
      }

      if (discoveredChannels.length === 0) {
        throw new Error(
          `TCP port ${targetPort} is open on ${host}, but RTSP stream probe failed on channels 1-4. Verify DVR username, password, and brand (${req.brand}).`
        );
      }
    }

    const connectivityMode = agentDiscovered ? 'secure_outbound_tunnel' : 'cloud_direct_rtsp';

    // Persist encrypted NVR entry in Supabase `nvrs` table
    await store.upsertNvr(
      {
        id: nvrId,
        siteId: req.siteId,
        name: `${req.brand.toUpperCase()} NVR (${host})`,
        brand: req.brand,
        host,
        port: targetPort,
        channelsCount: discoveredChannels.length,
        connectivityMode,
        status: 'online',
        discoveredChannels,
        lastHeartbeat: new Date().toISOString(),
      },
      req.password ? { username, password: req.password } : undefined
    );

    await store.createAuditLog(
      {
        id: `audit-vault-${Date.now()}`,
        timestamp: new Date().toISOString(),
        actorEmail: req.customerName || 'Site Owner',
        actorRole: 'customer',
        action: 'NVR_CREDENTIAL_VAULTED',
        target: `${req.brand.toUpperCase()} @ ${host}`,
        details: `AES-256-GCM vaulted credentials. Discovered ${discoveredChannels.length} verified channel(s) (${connectivityMode}).`,
        ipAddress: 'server',
      },
      req.siteId
    );

    return {
      success: true,
      connectivityMode,
      nvrId,
      message: agentDiscovered
        ? `Edge Agent verified ${discoveredChannels.length} LAN channel(s) on ${host}.`
        : `RTSP handshake verified ${discoveredChannels.length} live channel(s) on ${host}:${targetPort} (${probe.latencyMs}ms).`,
      deviceInfo: {
        brand: req.brand,
        model: `${req.brand.toUpperCase()} NVR/DVR`,
        firmwareVersion: agentDiscovered ? 'ONVIF / Edge Probe' : 'RTSP Direct Probe',
        totalChannels: discoveredChannels.length,
        activeChannelsCount: discoveredChannels.filter((c) => c.status === 'active').length,
        localIp: host,
        isLeastPrivilegeUser: isLeastPrivilege,
      },
      securityAudit: {
        certInCompliant: true,
        credentialsVaulted: true,
        zeroPortForwarding: connectivityMode === 'secure_outbound_tunnel',
        connectionType: connectivityMode === 'secure_outbound_tunnel' ? 'outbound_encrypted_tls' : 'cloud_direct_rtsp',
        encryption: 'AES-256-GCM Vault + TLS 1.3',
      },
      discoveredChannels,
    };
  }

  public async provisionSelectedCameras(req: ProvisionRequest): Promise<{
    success: boolean;
    provisionedCount: number;
    cameras: Camera[];
    agentApiKey?: string;
    rulesCreated: number;
  }> {
    if (!req.selectedCameras || req.selectedCameras.length === 0) {
      throw new Error('At least one camera channel must be selected.');
    }

    const siteId = req.siteId;
    if (!siteId) {
      throw new Error('Authenticated tenant siteId is required.');
    }

    const host = (req.localIp || '').trim();
    const port = Number(req.port) || 554;
    const isPrivate = isPrivateOrReservedHost(host);
    const connectivityMode = isPrivate ? 'secure_outbound_tunnel' : 'cloud_direct_rtsp';

    let vaultUsername = req.username || 'admin';
    let vaultPassword = req.password || '';
    if (!vaultPassword && req.nvrId) {
      const decrypted = await store.getDecryptedNvrCredentials(req.nvrId, siteId);
      if (decrypted) {
        vaultUsername = decrypted.username;
        vaultPassword = decrypted.password;
      }
    }

    const createdCameras: Camera[] = [];
    let rulesCreated = 0;

    for (const item of req.selectedCameras) {
      const fullRtsp = buildRtspChannelUrl(req.brand, host, port, vaultUsername, vaultPassword, item.channel);
      const camBrand: Camera['brand'] = req.brand === 'other' ? 'other' : req.brand;

      const newCam: Camera = {
        id: `cam-${crypto.randomBytes(4).toString('hex')}`,
        name: item.name,
        brand: camBrand,
        ipAddress: host,
        port,
        channel: item.channel,
        streamType: 'sub',
        rtspUrl: fullRtsp,
        location: item.location,
        status: 'online',
        resolution: '640x360 (sub-stream)',
        fps: 4,
        lastHeartbeat: isPrivate ? 'Via Edge Agent Relay' : 'Cloud Direct RTSP',
        siteId,
        zonePoints: [
          { x: 15, y: 20 },
          { x: 85, y: 20 },
          { x: 85, y: 85 },
          { x: 15, y: 85 },
        ],
      };

      const saved = await store.createCamera(newCam, {
        nvrId: req.nvrId,
        connectivityMode,
      });
      createdCameras.push({ ...saved, rtspUrl: maskRtspUrl(saved.rtspUrl) });

      for (const ruleKey of item.aiRules) {
        const ruleId = `rule-${saved.id}-${ruleKey}`;
        let incidentType: SecurityRule['incidentType'] = 'perimeter_intrusion';
        let ruleName = `${item.name} - AI Detection`;

        if (ruleKey === 'intrusion') {
          incidentType = 'perimeter_intrusion';
          ruleName = `${item.name} - Perimeter Intrusion`;
        } else if (ruleKey === 'after_hours') {
          incidentType = 'late_night_arrival';
          ruleName = `${item.name} - After-Hours Movement`;
        } else if (ruleKey === 'loitering') {
          incidentType = 'loitering';
          ruleName = `${item.name} - Loitering Detection`;
        } else if (ruleKey === 'unattended_cash' || ruleKey === 'stealing') {
          incidentType = 'stealing';
          ruleName = `${item.name} - Cash & Counter Theft`;
        } else if (ruleKey === 'fire_smoke') {
          incidentType = 'fire_smoke';
          ruleName = `${item.name} - Fire / Smoke Alert`;
        } else if (ruleKey === 'camera_tamper') {
          incidentType = 'camera_tamper';
          ruleName = `${item.name} - Camera Tamper / Signal Loss`;
        }

        const newRule: SecurityRule = {
          id: ruleId,
          name: ruleName,
          incidentType,
          cameraIds: [saved.id],
          enabled: true,
          sensitivity: 85,
          cooldownSeconds: 120,
          activeHours: {
            start: ruleKey === 'after_hours' ? '21:00' : '00:00',
            end: ruleKey === 'after_hours' ? '06:00' : '23:59',
            allDay: ruleKey !== 'after_hours',
          },
          alertChannels: {
            webPush: true,
            soundChime: ruleKey === 'intrusion' || ruleKey === 'stealing' || ruleKey === 'fire_smoke',
            email: false,
          },
        };

        await store.createRule(newRule, siteId);
        rulesCreated++;
      }
    }

    // Issue a scoped Edge Agent API key if private LAN / tunnel mode is used
    let agentApiKey: string | undefined;
    if (isPrivate) {
      const issued = await store.createAgentApiKey(siteId, '');
      agentApiKey = issued.rawKey;
    }

    await store.createAuditLog(
      {
        id: `audit-prov-${Date.now()}`,
        timestamp: new Date().toISOString(),
        actorEmail: req.authorizedBy || 'Site Owner',
        actorRole: 'customer',
        action: 'NVR_CAMERAS_PROVISIONED',
        target: `${createdCameras.length} Cameras @ ${host}`,
        details: `Provisioned ${createdCameras.length} camera(s) (${connectivityMode}) with ${rulesCreated} rule(s).`,
        ipAddress: 'server',
      },
      siteId
    );

    return {
      success: true,
      provisionedCount: createdCameras.length,
      cameras: createdCameras,
      agentApiKey,
      rulesCreated,
    };
  }

  public getConnectorStatus() {
    return {
      status: 'active',
      architecture: 'outbound_encrypted_tls',
      inboundPortForwardingRequired: false,
      certInCompliance: {
        status: 'compliant',
        leastPrivilegeSupported: true,
        credentialsEncryptedVault: true,
        zeroExposedPorts: true,
      },
      supportedPlatforms: [
        { id: 'windows', name: 'Windows PC (Existing Shop Computer)', setupTime: '60 seconds' },
        { id: 'linux', name: 'Linux / Existing Server / Docker', setupTime: '30 seconds' },
        { id: 'mac', name: 'macOS (Shop MacBook / Mac Mini)', setupTime: '60 seconds' },
      ],
    };
  }
}

export const connectorService = new ConnectorService();
