import JSZip from 'jszip';
import { PYTHON_EDGE_AGENT_CODE } from '../assets/pythonAgent.ts';
import { SUPABASE_SQL_SCHEMA } from '../assets/supabaseSql.ts';
import requirementsTxt from '../../requirements.txt?raw';
import agentConfigExample from '../../agent_config.example.json?raw';
import { API_ORIGIN } from './api.ts';

const EDGE_README = `# AcuVision AI — On-Site Edge Agent Package

Run this agent on a Windows or Linux PC inside the same Wi-Fi/LAN as your Hikvision, CP Plus, or Dahua DVR/NVR.
No router port forwarding is required—all traffic flows outbound over HTTPS.

## Quick Setup
1. Install Python 3.10+ and install dependencies:
   pip install -r requirements.txt

2. Review agent_config.json (pre-configured if downloaded from your dashboard) and add your local RTSP camera sub-streams.

3. Start monitoring & live cloud stream relay:
   python edge_agent.py

   Or test immediately with your laptop webcam:
   python edge_agent.py --test-webcam

   Or scan LAN ONVIF devices:
   python edge_agent.py --discover-only
`;

export interface EdgeZipConfigOptions {
  serverUrl?: string;
  siteId?: string;
  activationCode?: string;
  agentApiKey?: string;
  cameras?: Array<{ id: string; name: string; rtsp_url?: string }>;
}

export async function downloadPhase1Zip(options?: EdgeZipConfigOptions) {
  const zip = new JSZip();

  zip.file('edge_agent.py', PYTHON_EDGE_AGENT_CODE);
  zip.file('requirements.txt', requirementsTxt);
  zip.file('agent_config.example.json', agentConfigExample);
  zip.file('supabase_schema.sql', SUPABASE_SQL_SCHEMA);
  zip.file('README.md', EDGE_README);

  if (options?.siteId || options?.agentApiKey) {
    const serverUrl = (options.serverUrl || API_ORIGIN || window.location.origin).replace(/\/+$/, '');
    const liveConfig = {
      server_url: serverUrl,
      site_id: options.siteId || '',
      activation_code: options.activationCode || '',
      agent_api_key: options.agentApiKey || '',
      cameras: (options.cameras || []).map((c) => ({
        id: c.id,
        name: c.name,
        rtsp_url: c.rtsp_url || 'rtsp://admin:PASSWORD@192.168.1.64:554/Streaming/Channels/102',
        fps_target: 4,
        stream_relay: true,
        zone_polygon: [
          [15, 20],
          [85, 20],
          [85, 85],
          [15, 85],
        ],
      })),
    };
    zip.file('agent_config.json', JSON.stringify(liveConfig, null, 2));
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'acuvision-edge-agent.zip';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
