-- ==============================================================================
-- AcuVision AI - Migration 002: Complete Multi-Tenant RLS, Vault & Accuracy Telemetry
-- Run this in Supabase SQL Editor after 001_production_schema.sql
-- ==============================================================================

-- 1. Schema extensions for real connector vaulting & AI telemetry
ALTER TABLE public.cameras
  ADD COLUMN IF NOT EXISTS nvr_id TEXT,
  ADD COLUMN IF NOT EXISTS connectivity_mode TEXT NOT NULL DEFAULT 'cloud_direct_rtsp';

ALTER TABLE public.alerts
  ADD COLUMN IF NOT EXISTS model_used TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS inference_ms INT DEFAULT 0,
  ADD COLUMN IF NOT EXISTS temporal_verified BOOLEAN NOT NULL DEFAULT TRUE;

-- 2. Performance & tenant-scoped indexes
CREATE INDEX IF NOT EXISTS idx_nvrs_site ON public.nvrs (site_id);
CREATE INDEX IF NOT EXISTS idx_agent_api_keys_site ON public.agent_api_keys (site_id, is_active);
CREATE INDEX IF NOT EXISTS idx_alerts_site_status ON public.alerts (site_id, status);
CREATE INDEX IF NOT EXISTS idx_push_subs_site ON public.push_subscriptions (site_id);

-- 3. Complete RLS policies (strict app_metadata isolation, zero auth.role()/user_metadata)

-- Sites: allow owner to update own site info, super_admin manages all
DROP POLICY IF EXISTS sites_update ON public.sites;
CREATE POLICY sites_update ON public.sites FOR UPDATE TO authenticated
  USING (id = public.jwt_site_id() OR public.jwt_role() = 'super_admin')
  WITH CHECK (id = public.jwt_site_id() OR public.jwt_role() = 'super_admin');

-- Profiles: allow user to update own non-privileged profile fields
DROP POLICY IF EXISTS profiles_update ON public.profiles;
CREATE POLICY profiles_update ON public.profiles FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid()) OR public.jwt_role() = 'super_admin')
  WITH CHECK (id = (SELECT auth.uid()) OR public.jwt_role() = 'super_admin');

-- NVRs: strict site isolation (secret_vault_cipher remains backend-encrypted AES-256-GCM)
DROP POLICY IF EXISTS nvrs_select ON public.nvrs;
CREATE POLICY nvrs_select ON public.nvrs FOR SELECT TO authenticated
  USING (site_id = public.jwt_site_id() OR public.jwt_role() = 'super_admin');

DROP POLICY IF EXISTS nvrs_write ON public.nvrs;
CREATE POLICY nvrs_write ON public.nvrs FOR ALL TO authenticated
  USING (
    (site_id = public.jwt_site_id() AND public.jwt_role() IN ('customer', 'installer'))
    OR public.jwt_role() = 'super_admin'
  )
  WITH CHECK (
    (site_id = public.jwt_site_id() AND public.jwt_role() IN ('customer', 'installer'))
    OR public.jwt_role() = 'super_admin'
  );

-- Notification Settings: strict site isolation
DROP POLICY IF EXISTS notif_site ON public.notification_settings;
CREATE POLICY notif_site ON public.notification_settings FOR ALL TO authenticated
  USING (site_id = public.jwt_site_id() OR public.jwt_role() = 'super_admin')
  WITH CHECK (
    (site_id = public.jwt_site_id() AND public.jwt_role() IN ('customer', 'super_admin'))
    OR public.jwt_role() = 'super_admin'
  );

-- Push Subscriptions: strict site isolation
DROP POLICY IF EXISTS push_site ON public.push_subscriptions;
CREATE POLICY push_site ON public.push_subscriptions FOR ALL TO authenticated
  USING (site_id = public.jwt_site_id() OR public.jwt_role() = 'super_admin')
  WITH CHECK (site_id = public.jwt_site_id() OR public.jwt_role() = 'super_admin');

-- Audit Logs: read-only scoped per site (inserts performed by backend service_role)
DROP POLICY IF EXISTS audit_select ON public.audit_logs;
CREATE POLICY audit_select ON public.audit_logs FOR SELECT TO authenticated
  USING (site_id = public.jwt_site_id() OR public.jwt_role() = 'super_admin');

-- Installer Leads: own leads or super_admin
DROP POLICY IF EXISTS leads_select ON public.installer_leads;
CREATE POLICY leads_select ON public.installer_leads FOR SELECT TO authenticated
  USING (installer_id = (SELECT auth.uid())::TEXT OR public.jwt_role() = 'super_admin');

DROP POLICY IF EXISTS leads_insert ON public.installer_leads;
CREATE POLICY leads_insert ON public.installer_leads FOR INSERT TO authenticated
  WITH CHECK (
    (installer_id = (SELECT auth.uid())::TEXT AND public.jwt_role() = 'installer')
    OR public.jwt_role() = 'super_admin'
  );

-- Activation Codes: super_admin only
DROP POLICY IF EXISTS codes_admin ON public.activation_codes;
CREATE POLICY codes_admin ON public.activation_codes FOR ALL TO authenticated
  USING (public.jwt_role() = 'super_admin')
  WITH CHECK (public.jwt_role() = 'super_admin');

-- Agent Heartbeats: read-only per site
DROP POLICY IF EXISTS heartbeats_select ON public.agent_heartbeats;
CREATE POLICY heartbeats_select ON public.agent_heartbeats FOR SELECT TO authenticated
  USING (site_id = public.jwt_site_id() OR public.jwt_role() = 'super_admin');

-- Agent API Keys: strictly service_role only (revoke direct PostgREST client access)
REVOKE ALL ON TABLE public.agent_api_keys FROM anon, authenticated;

-- 4. Site-scoped AI Accuracy Telemetry View (security_invoker preserves RLS!)
CREATE OR REPLACE VIEW public.site_accuracy_metrics
WITH (security_invoker = true) AS
SELECT
  site_id,
  COUNT(*)::INT AS total_alerts,
  COUNT(*) FILTER (WHERE status = 'real')::INT AS verified_true_positives,
  COUNT(*) FILTER (WHERE status = 'false_alarm')::INT AS false_positives,
  COUNT(*) FILTER (WHERE status = 'resolved')::INT AS resolved_count,
  COUNT(*) FILTER (WHERE status = 'new')::INT AS unreviewed_count,
  ROUND(AVG(confidence)::NUMERIC * 100, 1) AS avg_confidence_pct,
  CASE
    WHEN COUNT(*) FILTER (WHERE status IN ('real', 'false_alarm')) = 0 THEN NULL
    ELSE ROUND(
      (COUNT(*) FILTER (WHERE status = 'real')::NUMERIC /
       NULLIF(COUNT(*) FILTER (WHERE status IN ('real', 'false_alarm')), 0)) * 100,
      1
    )
  END AS measured_precision_pct
FROM public.alerts
GROUP BY site_id;
