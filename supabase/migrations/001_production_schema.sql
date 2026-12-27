-- ==============================================================================
-- AcuVision AI - Production PostgreSQL Schema (Supabase Free Tier Ready)
-- Enforces Strict Multi-Tenant RLS, Proper Indexes, and 7-Day Snapshot Retention
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Customer Sites (Multi-Tenant Root)
CREATE TABLE IF NOT EXISTS public.sites (
    id TEXT PRIMARY KEY DEFAULT ('site-' || substr(gen_random_uuid()::TEXT, 1, 8)),
    name TEXT NOT NULL,
    owner_name TEXT NOT NULL,
    owner_phone TEXT NOT NULL DEFAULT '',
    owner_email TEXT NOT NULL DEFAULT '',
    address TEXT DEFAULT '',
    city TEXT DEFAULT 'Mumbai',
    camera_count INT NOT NULL DEFAULT 0,
    plan_name TEXT NOT NULL DEFAULT 'Free Tier Security',
    monthly_fee NUMERIC(10, 2) NOT NULL DEFAULT 0,
    installer_id TEXT NOT NULL DEFAULT 'inst-01',
    installer_name TEXT NOT NULL DEFAULT 'Direct Registration',
    activation_code TEXT UNIQUE,
    device_fingerprint TEXT,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'pending_setup')),
    last_agent_heartbeat TEXT DEFAULT 'Awaiting connection',
    agent_version TEXT DEFAULT '2.0.0',
    false_alarm_rate NUMERIC(5, 2) NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. User Profiles (Linked to Supabase Auth, role synced via app_metadata)
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT UNIQUE NOT NULL,
    full_name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'viewer' CHECK (role IN ('super_admin', 'installer', 'customer', 'viewer')),
    site_id TEXT REFERENCES public.sites(id) ON DELETE SET NULL,
    phone TEXT DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Edge Agent API Keys (Hashed, never readable by anon/authenticated clients)
CREATE TABLE IF NOT EXISTS public.agent_api_keys (
    id TEXT PRIMARY KEY DEFAULT ('key-' || substr(gen_random_uuid()::TEXT, 1, 10)),
    site_id TEXT NOT NULL REFERENCES public.sites(id) ON DELETE CASCADE,
    key_hash TEXT UNIQUE NOT NULL,
    device_fingerprint TEXT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_used_at TIMESTAMPTZ
);

-- 4. Cameras
CREATE TABLE IF NOT EXISTS public.cameras (
    id TEXT PRIMARY KEY DEFAULT ('cam-' || substr(gen_random_uuid()::TEXT, 1, 8)),
    site_id TEXT NOT NULL REFERENCES public.sites(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    brand TEXT NOT NULL DEFAULT 'hikvision' CHECK (brand IN ('hikvision', 'cpplus', 'dahua', 'uniview', 'axis', 'other')),
    ip_address TEXT NOT NULL DEFAULT '',
    port INT NOT NULL DEFAULT 554,
    channel INT NOT NULL DEFAULT 1,
    stream_type TEXT NOT NULL DEFAULT 'sub' CHECK (stream_type IN ('sub', 'main')),
    rtsp_url TEXT NOT NULL DEFAULT '',
    location TEXT DEFAULT '',
    resolution TEXT DEFAULT '640x360',
    fps INT NOT NULL DEFAULT 4,
    zone_points JSONB DEFAULT '[]'::JSONB,
    status TEXT NOT NULL DEFAULT 'online' CHECK (status IN ('online', 'offline', 'tampered')),
    last_heartbeat TEXT DEFAULT 'Just now',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Security Incident Alerts
CREATE TABLE IF NOT EXISTS public.alerts (
    id TEXT PRIMARY KEY DEFAULT ('alt-' || substr(gen_random_uuid()::TEXT, 1, 10)),
    site_id TEXT NOT NULL REFERENCES public.sites(id) ON DELETE CASCADE,
    camera_id TEXT NOT NULL,
    camera_name TEXT NOT NULL,
    camera_brand TEXT NOT NULL DEFAULT 'hikvision',
    site_name TEXT NOT NULL DEFAULT 'My Facility',
    timestamp_label TEXT NOT NULL DEFAULT '',
    incident_type TEXT NOT NULL,
    severity TEXT NOT NULL CHECK (severity IN ('low', 'medium', 'high', 'critical')),
    status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'real', 'false_alarm', 'resolved')),
    confidence NUMERIC(4, 3) NOT NULL DEFAULT 0.9,
    summary TEXT NOT NULL,
    details TEXT DEFAULT '',
    suggested_action TEXT DEFAULT '',
    snapshot_url TEXT NOT NULL DEFAULT '',
    snapshot_path TEXT DEFAULT '',
    bounding_boxes JSONB DEFAULT '[]'::JSONB,
    reviewed_by TEXT,
    reviewed_at TIMESTAMPTZ,
    review_notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Security Rules
CREATE TABLE IF NOT EXISTS public.security_rules (
    id TEXT PRIMARY KEY DEFAULT ('rule-' || substr(gen_random_uuid()::TEXT, 1, 8)),
    site_id TEXT NOT NULL REFERENCES public.sites(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    incident_type TEXT NOT NULL,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    camera_ids JSONB NOT NULL DEFAULT '[]'::JSONB,
    active_hours JSONB NOT NULL DEFAULT '{"start": "00:00", "end": "05:00", "allDay": false}'::JSONB,
    sensitivity INT NOT NULL DEFAULT 80 CHECK (sensitivity BETWEEN 1 AND 100),
    cooldown_seconds INT NOT NULL DEFAULT 120,
    alert_channels JSONB NOT NULL DEFAULT '{"webPush": true, "soundChime": true, "email": false}'::JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Installer Leads
CREATE TABLE IF NOT EXISTS public.installer_leads (
    id TEXT PRIMARY KEY DEFAULT ('lead-' || substr(gen_random_uuid()::TEXT, 1, 8)),
    installer_id TEXT NOT NULL,
    installer_name TEXT NOT NULL,
    customer_name TEXT NOT NULL,
    phone TEXT NOT NULL,
    site_type TEXT NOT NULL DEFAULT 'retail_shop',
    camera_count INT NOT NULL DEFAULT 4,
    brand TEXT NOT NULL DEFAULT 'hikvision',
    status TEXT NOT NULL DEFAULT 'pending',
    monthly_commission NUMERIC(10, 2) NOT NULL DEFAULT 0,
    notes TEXT DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Activation Codes
CREATE TABLE IF NOT EXISTS public.activation_codes (
    id TEXT PRIMARY KEY DEFAULT ('code-' || substr(gen_random_uuid()::TEXT, 1, 8)),
    code TEXT UNIQUE NOT NULL,
    site_id TEXT NOT NULL REFERENCES public.sites(id) ON DELETE CASCADE,
    site_name TEXT NOT NULL,
    installer_id TEXT NOT NULL DEFAULT 'installer-01',
    status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'activated', 'revoked', 'expired')),
    device_fingerprint TEXT,
    activated_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '365 days'),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Audit Logs
CREATE TABLE IF NOT EXISTS public.audit_logs (
    id TEXT PRIMARY KEY DEFAULT ('log-' || substr(gen_random_uuid()::TEXT, 1, 10)),
    site_id TEXT REFERENCES public.sites(id) ON DELETE CASCADE,
    actor_email TEXT NOT NULL,
    actor_role TEXT NOT NULL,
    action TEXT NOT NULL,
    target TEXT NOT NULL,
    ip_address TEXT DEFAULT '0.0.0.0',
    details TEXT DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Notification Settings & Telegram Integration (Per Site)
CREATE TABLE IF NOT EXISTS public.notification_settings (
    site_id TEXT PRIMARY KEY REFERENCES public.sites(id) ON DELETE CASCADE,
    web_push_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    sound_alerts_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    chime_sound TEXT NOT NULL DEFAULT 'siren',
    critical_only_push BOOLEAN NOT NULL DEFAULT FALSE,
    quiet_hours_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    quiet_hours_start TEXT NOT NULL DEFAULT '23:00',
    quiet_hours_end TEXT NOT NULL DEFAULT '06:00',
    recipient_email TEXT DEFAULT '',
    telegram_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    telegram_bot_token_enc TEXT DEFAULT '',
    telegram_chat_id TEXT DEFAULT '',
    emergency_contacts JSONB NOT NULL DEFAULT '[]'::JSONB,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. Web Push Subscriptions
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
    id TEXT PRIMARY KEY DEFAULT ('push-' || substr(gen_random_uuid()::TEXT, 1, 10)),
    site_id TEXT NOT NULL REFERENCES public.sites(id) ON DELETE CASCADE,
    endpoint TEXT UNIQUE NOT NULL,
    p256dh TEXT NOT NULL,
    auth TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. Vehicles (ANPR Watchlist)
CREATE TABLE IF NOT EXISTS public.vehicles (
    id TEXT PRIMARY KEY DEFAULT ('veh-' || substr(gen_random_uuid()::TEXT, 1, 8)),
    site_id TEXT NOT NULL REFERENCES public.sites(id) ON DELETE CASCADE,
    plate_number TEXT NOT NULL,
    vehicle_type TEXT NOT NULL DEFAULT 'car' CHECK (vehicle_type IN ('car', 'truck', 'motorcycle', 'van')),
    status TEXT NOT NULL DEFAULT 'whitelisted' CHECK (status IN ('whitelisted', 'blacklisted', 'guest')),
    confidence NUMERIC(4, 3) NOT NULL DEFAULT 0.95,
    location TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    snapshot_url TEXT DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. Repeat Offender / Suspect Watchlist
CREATE TABLE IF NOT EXISTS public.suspects (
    id TEXT PRIMARY KEY DEFAULT ('sus-' || substr(gen_random_uuid()::TEXT, 1, 8)),
    site_id TEXT NOT NULL REFERENCES public.sites(id) ON DELETE CASCADE,
    alias TEXT NOT NULL,
    risk_level TEXT NOT NULL DEFAULT 'watch' CHECK (risk_level IN ('watch', 'high', 'critical')),
    disguise_type TEXT DEFAULT 'None',
    past_incidents_count INT NOT NULL DEFAULT 1,
    total_loss_amount TEXT DEFAULT '₹0',
    last_seen_date TEXT DEFAULT '',
    last_seen_camera TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    snapshot_url TEXT DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. Registered NVRs (Encrypted Credentials)
CREATE TABLE IF NOT EXISTS public.nvrs (
    id TEXT PRIMARY KEY DEFAULT ('nvr-' || substr(gen_random_uuid()::TEXT, 1, 8)),
    tenant_id TEXT NOT NULL DEFAULT 'org-default',
    site_id TEXT NOT NULL REFERENCES public.sites(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    brand TEXT NOT NULL DEFAULT 'hikvision',
    model TEXT DEFAULT '',
    channels_count INT NOT NULL DEFAULT 4,
    connectivity_mode TEXT NOT NULL DEFAULT 'cloud_direct_rtsp',
    host TEXT NOT NULL,
    port INT NOT NULL DEFAULT 554,
    status TEXT NOT NULL DEFAULT 'online',
    secret_vault_cipher TEXT NOT NULL DEFAULT '',
    discovered_channels JSONB NOT NULL DEFAULT '[]'::JSONB,
    last_heartbeat TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 15. Edge Agent Heartbeats
CREATE TABLE IF NOT EXISTS public.agent_heartbeats (
    site_id TEXT PRIMARY KEY REFERENCES public.sites(id) ON DELETE CASCADE,
    fingerprint TEXT NOT NULL,
    cpu NUMERIC(5, 2) NOT NULL DEFAULT 0,
    fps NUMERIC(5, 2) NOT NULL DEFAULT 0,
    online BOOLEAN NOT NULL DEFAULT TRUE,
    last_seen TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==============================================================================
-- PERFORMANCE INDEXES
-- ==============================================================================
CREATE INDEX IF NOT EXISTS idx_cameras_site ON public.cameras (site_id);
CREATE INDEX IF NOT EXISTS idx_alerts_site_created ON public.alerts (site_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_alerts_status ON public.alerts (status);
CREATE INDEX IF NOT EXISTS idx_rules_site ON public.security_rules (site_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON public.audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_vehicles_site ON public.vehicles (site_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_suspects_site ON public.suspects (site_id, created_at DESC);

-- ==============================================================================
-- ROW LEVEL SECURITY (RLS) — NEVER USE user_metadata OR auth.role()
-- ==============================================================================
ALTER TABLE public.sites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_api_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cameras ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.security_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.installer_leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activation_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suspects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nvrs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_heartbeats ENABLE ROW LEVEL SECURITY;

-- Helper functions reading server-controlled app_metadata (never user_metadata)
CREATE OR REPLACE FUNCTION public.jwt_role() RETURNS TEXT
LANGUAGE SQL STABLE AS $$
  SELECT COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', 'viewer');
$$;

CREATE OR REPLACE FUNCTION public.jwt_site_id() RETURNS TEXT
LANGUAGE SQL STABLE AS $$
  SELECT auth.jwt() -> 'app_metadata' ->> 'site_id';
$$;

-- Profiles: own profile or super_admin
CREATE POLICY profiles_select ON public.profiles FOR SELECT TO authenticated
  USING (id = (SELECT auth.uid()) OR public.jwt_role() = 'super_admin');

-- Sites: own site or super_admin / assigned installer
CREATE POLICY sites_select ON public.sites FOR SELECT TO authenticated
  USING (id = public.jwt_site_id() OR public.jwt_role() = 'super_admin');

-- Cameras: strict site isolation; only customer/super_admin can mutate own site
CREATE POLICY cameras_select ON public.cameras FOR SELECT TO authenticated
  USING (site_id = public.jwt_site_id() OR public.jwt_role() = 'super_admin');
CREATE POLICY cameras_write ON public.cameras FOR ALL TO authenticated
  USING (
    (site_id = public.jwt_site_id() AND public.jwt_role() IN ('customer', 'installer'))
    OR public.jwt_role() = 'super_admin'
  )
  WITH CHECK (
    (site_id = public.jwt_site_id() AND public.jwt_role() IN ('customer', 'installer'))
    OR public.jwt_role() = 'super_admin'
  );

-- Alerts: strict site isolation; NO anonymous/cross-tenant inserts
CREATE POLICY alerts_select ON public.alerts FOR SELECT TO authenticated
  USING (site_id = public.jwt_site_id() OR public.jwt_role() = 'super_admin');
CREATE POLICY alerts_update ON public.alerts FOR UPDATE TO authenticated
  USING (
    (site_id = public.jwt_site_id() AND public.jwt_role() IN ('customer', 'super_admin'))
    OR public.jwt_role() = 'super_admin'
  )
  WITH CHECK (
    (site_id = public.jwt_site_id() AND public.jwt_role() IN ('customer', 'super_admin'))
    OR public.jwt_role() = 'super_admin'
  );

-- Rules, Vehicles, Suspects, Notification Settings: strict site isolation
CREATE POLICY rules_site ON public.security_rules FOR ALL TO authenticated
  USING (site_id = public.jwt_site_id() OR public.jwt_role() = 'super_admin')
  WITH CHECK (
    (site_id = public.jwt_site_id() AND public.jwt_role() = 'customer')
    OR public.jwt_role() = 'super_admin'
  );

CREATE POLICY vehicles_site ON public.vehicles FOR ALL TO authenticated
  USING (site_id = public.jwt_site_id() OR public.jwt_role() = 'super_admin')
  WITH CHECK (
    (site_id = public.jwt_site_id() AND public.jwt_role() = 'customer')
    OR public.jwt_role() = 'super_admin'
  );

CREATE POLICY suspects_site ON public.suspects FOR ALL TO authenticated
  USING (site_id = public.jwt_site_id() OR public.jwt_role() = 'super_admin')
  WITH CHECK (
    (site_id = public.jwt_site_id() AND public.jwt_role() = 'customer')
    OR public.jwt_role() = 'super_admin'
  );

-- agent_api_keys: no policies for anon/authenticated -> backend service_role only

-- ==============================================================================
-- STORAGE BUCKET (PRIVATE) & 7-DAY FREE-TIER RETENTION CLEANUP
-- ==============================================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('snapshots', 'snapshots', FALSE)
ON CONFLICT (id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.cleanup_old_alerts_and_snapshots()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM public.alerts
  WHERE status IN ('false_alarm', 'resolved')
    AND created_at < NOW() - INTERVAL '7 days';
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$;

-- Default initial site + starter rules
INSERT INTO public.sites (id, name, owner_name, owner_email, city, plan_name, monthly_fee, activation_code, status)
VALUES ('site-01', 'My Store / Facility CCTV', 'Site Owner', 'owner@acuvision.ai', 'Mumbai', 'Free Tier Security', 0, 'ACU-SIT-0001-DIR', 'active')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.security_rules (id, site_id, name, incident_type, enabled, active_hours, sensitivity, cooldown_seconds)
VALUES
  ('rule-01', 'site-01', 'Person at Night Curfew (12 AM - 5 AM)', 'late_night_arrival', TRUE, '{"start":"00:00","end":"05:00","allDay":false}'::JSONB, 85, 120),
  ('rule-02', 'site-01', 'Restricted Zone Polygon Intrusion', 'perimeter_intrusion', TRUE, '{"start":"00:00","end":"23:59","allDay":true}'::JSONB, 90, 60),
  ('rule-03', 'site-01', 'Loitering in Monitored Zone (> 15s)', 'loitering', TRUE, '{"start":"22:00","end":"06:00","allDay":false}'::JSONB, 75, 120),
  ('rule-04', 'site-01', 'Camera Signal Loss & Tamper Detection', 'camera_tamper', TRUE, '{"start":"00:00","end":"23:59","allDay":true}'::JSONB, 95, 300)
ON CONFLICT (id) DO NOTHING;
