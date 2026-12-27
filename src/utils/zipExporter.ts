import JSZip from 'jszip';
import { PYTHON_EDGE_AGENT_CODE } from '../assets/pythonAgent.ts';
import { SUPABASE_SQL_SCHEMA } from '../assets/supabaseSql.ts';
import requirementsTxt from '../../requirements.txt?raw';
import agentConfigExample from '../../agent_config.example.json?raw';

const EDGE_README = `# AcuVision AI — On-Site Edge Agent Package

Run this agent on a Windows or Linux PC inside the same Wi-Fi/LAN as your Hikvision, CP Plus, or Dahua DVR/NVR.
No router port forwarding is required—all traffic flows outbound over HTTPS.

## Quick Setup
1. Install Python 3.10+ and install dependencies:
   pip install -r requirements.txt

2. Copy agent_config.example.json to agent_config.json and edit:
   - server_url: Your backend HTTPS URL (e.g. https://acuvision-ai-dn2m.onrender.com)
   - site_id: Your site ID (e.g. site-01)
   - activation_code: Your site's activation code
   - cameras: Your DVR RTSP sub-stream URL(s)

3. Start monitoring:
   python edge_agent.py

   Or test immediately with your laptop webcam:
   python edge_agent.py --test-webcam
`;

export async function downloadPhase1Zip() {
  const zip = new JSZip();

  zip.file('edge_agent.py', PYTHON_EDGE_AGENT_CODE);
  zip.file('requirements.txt', requirementsTxt);
  zip.file('agent_config.example.json', agentConfigExample);
  zip.file('supabase_schema.sql', SUPABASE_SQL_SCHEMA);
  zip.file('README.md', EDGE_README);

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
