-- ============================================================================
-- TALA 2.0 — Unified 3-Tier RBAC, RLS Hardening & Immutable Audit Logs
-- Migration: 20261221000000_unified_3tier_rbac_audit.sql
-- ----------------------------------------------------------------------------
-- Canonical, idempotent security migration enforcing TALA's 3-tier access model
-- at the PostgreSQL Row Level Security (RLS) layer:
--
--   Tier 3 | Resident (anon, zero-login):
--            - SELECT published health_articles, active health_alerts,
--              active emergency_contacts, and triage_config
--            - INSERT-only anonymous analytics into triage_sessions (zero PII)
--
--   Tier 2 | Health Staff (authenticated, role = 'health_staff', is_active = true):
--            - SELECT all + INSERT/UPDATE on health_articles, health_alerts,
--              emergency_contacts (NO DELETE)
--            - SELECT-only on triage_config and triage_sessions (+ INSERT for
--              offline session outbox flushing during staff testing)
--            - SELECT/UPDATE own profile row on bhw_users (cannot alter role/is_active)
--            - NO access to audit_logs
--
--   Tier 1 | Super Admin (authenticated, role = 'super_admin', is_active = true):
--            - Full CRUD on health_articles, health_alerts, emergency_contacts,
--              and triage_config
--            - SELECT on triage_sessions (+ INSERT for outbox flushing)
--            - SELECT/INSERT/UPDATE all rows on bhw_users (cannot self-demote,
--              self-deactivate, or remove the last active super_admin)
--            - SELECT-only access to immutable public.audit_logs
--
--   Locked | Deactivated accounts (is_active = false) or missing bhw_users rows:
--            - Blocked from ALL authenticated reads and writes across every table.
-- ============================================================================

BEGIN;

-- ============================================================================
-- 1) Standardize public.bhw_users columns, role migration & constraints
-- ============================================================================
ALTER TABLE public.bhw_users
  ADD COLUMN IF NOT EXISTS role text,
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

-- Drop legacy role constraint before remapping historical values
ALTER TABLE public.bhw_users
  DROP CONSTRAINT IF EXISTS bhw_users_role_check;

-- Safely migrate legacy roles to canonical 3-tier keys
UPDATE public.bhw_users
SET role = 'super_admin'
WHERE role = 'admin';

UPDATE public.bhw_users
SET role = 'health_staff'
WHERE role IS NULL
   OR role IN ('editor', 'viewer', 'bhw_staff')
   OR role NOT IN ('super_admin', 'health_staff');

UPDATE public.bhw_users
SET is_active = true
WHERE is_active IS NULL;

ALTER TABLE public.bhw_users
  ALTER COLUMN role SET DEFAULT 'health_staff',
  ALTER COLUMN role SET NOT NULL;

ALTER TABLE public.bhw_users
  ADD CONSTRAINT bhw_users_role_check
  CHECK (role IN ('super_admin', 'health_staff'));

CREATE INDEX IF NOT EXISTS bhw_users_role_active_idx
  ON public.bhw_users (role, is_active);

-- ============================================================================
-- 2) SECURITY DEFINER RBAC helper functions (RLS recursion guard)
--    Strictly verify BOTH auth.uid() AND is_active = true.
--    Callable ONLY by `authenticated`; explicitly revoked from PUBLIC & anon.
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_current_staff_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT u.role
  FROM public.bhw_users AS u
  WHERE u.id = (SELECT auth.uid())
    AND u.is_active = true
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_active_staff()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.get_current_staff_role() IN ('super_admin', 'health_staff');
$$;

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.get_current_staff_role() = 'super_admin';
$$;

REVOKE ALL ON FUNCTION public.get_current_staff_role() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_active_staff() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_super_admin() FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.get_current_staff_role() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_active_staff() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_super_admin() TO authenticated;

-- ============================================================================
-- 3) Privilege-escalation & last-super-admin protection trigger on bhw_users
-- ============================================================================
CREATE OR REPLACE FUNCTION public.prevent_privilege_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  caller_id uuid := (SELECT auth.uid());
  remaining_super_admins integer;
BEGIN
  NEW.updated_at := now();

  -- Allow direct SQL Editor / migration / service_role maintenance when no user JWT is present
  IF caller_id IS NULL AND current_user IN ('postgres', 'supabase_admin', 'service_role') THEN
    RETURN NEW;
  END IF;

  -- Block non-super-admins from changing role or activation status
  IF (NEW.role IS DISTINCT FROM OLD.role OR NEW.is_active IS DISTINCT FROM OLD.is_active) THEN
    IF NOT public.is_super_admin() THEN
      RAISE EXCEPTION 'Only an active Super Admin can modify staff roles or activation status.'
        USING ERRCODE = '42501';
    END IF;

    -- Prevent self-demotion or self-deactivation
    IF OLD.id = caller_id THEN
      RAISE EXCEPTION 'Super Admins cannot demote or deactivate their own account.'
        USING ERRCODE = '42501';
    END IF;

    -- Prevent removing the last active Super Admin
    IF OLD.role = 'super_admin'
       AND OLD.is_active = true
       AND (NEW.role <> 'super_admin' OR NEW.is_active = false) THEN
      SELECT count(*) INTO remaining_super_admins
      FROM public.bhw_users
      WHERE role = 'super_admin'
        AND is_active = true
        AND id <> OLD.id;

      IF remaining_super_admins = 0 THEN
        RAISE EXCEPTION 'Cannot demote or deactivate the last active Super Admin.'
          USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.prevent_privilege_escalation() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_prevent_priv_escalation ON public.bhw_users;
CREATE TRIGGER trg_prevent_priv_escalation
  BEFORE UPDATE ON public.bhw_users
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_privilege_escalation();

-- ============================================================================
-- 4) Enable RLS and reconcile all policies across the 6 existing tables
-- ============================================================================
ALTER TABLE public.health_articles    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.health_alerts      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.emergency_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.triage_config      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.triage_sessions    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bhw_users          ENABLE ROW LEVEL SECURITY;

-- ── 4a. health_articles ─────────────────────────────────────────────────────
DROP POLICY IF EXISTS "BHW Admins can do everything"        ON public.health_articles;
DROP POLICY IF EXISTS "Public can view articles"            ON public.health_articles;
DROP POLICY IF EXISTS "Public can view published articles"  ON public.health_articles;
DROP POLICY IF EXISTS "Staff can view all articles"         ON public.health_articles;
DROP POLICY IF EXISTS "Editors can insert articles"         ON public.health_articles;
DROP POLICY IF EXISTS "Editors can update articles"         ON public.health_articles;
DROP POLICY IF EXISTS "Editors can delete articles"         ON public.health_articles;
DROP POLICY IF EXISTS "Active staff can view all articles"  ON public.health_articles;
DROP POLICY IF EXISTS "Active staff can insert articles"    ON public.health_articles;
DROP POLICY IF EXISTS "Active staff can update articles"    ON public.health_articles;
DROP POLICY IF EXISTS "Super admins can delete articles"    ON public.health_articles;

CREATE POLICY "Public can view published articles"
  ON public.health_articles FOR SELECT
  TO anon
  USING (status = 'Published');

CREATE POLICY "Active staff can view all articles"
  ON public.health_articles FOR SELECT
  TO authenticated
  USING ((SELECT public.is_active_staff()));

CREATE POLICY "Active staff can insert articles"
  ON public.health_articles FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT public.is_active_staff()));

CREATE POLICY "Active staff can update articles"
  ON public.health_articles FOR UPDATE
  TO authenticated
  USING ((SELECT public.is_active_staff()))
  WITH CHECK ((SELECT public.is_active_staff()));

CREATE POLICY "Super admins can delete articles"
  ON public.health_articles FOR DELETE
  TO authenticated
  USING ((SELECT public.is_super_admin()));

-- ── 4b. health_alerts ───────────────────────────────────────────────────────
DROP POLICY IF EXISTS "BHW Admins can do everything"      ON public.health_alerts;
DROP POLICY IF EXISTS "Public can view alerts"            ON public.health_alerts;
DROP POLICY IF EXISTS "Public can view active alerts"     ON public.health_alerts;
DROP POLICY IF EXISTS "Staff can view all alerts"         ON public.health_alerts;
DROP POLICY IF EXISTS "Editors can insert alerts"         ON public.health_alerts;
DROP POLICY IF EXISTS "Editors can update alerts"         ON public.health_alerts;
DROP POLICY IF EXISTS "Editors can delete alerts"         ON public.health_alerts;
DROP POLICY IF EXISTS "Active staff can view all alerts"  ON public.health_alerts;
DROP POLICY IF EXISTS "Active staff can insert alerts"    ON public.health_alerts;
DROP POLICY IF EXISTS "Active staff can update alerts"    ON public.health_alerts;
DROP POLICY IF EXISTS "Super admins can delete alerts"    ON public.health_alerts;

CREATE POLICY "Public can view active alerts"
  ON public.health_alerts FOR SELECT
  TO anon
  USING (status = 'Active');

CREATE POLICY "Active staff can view all alerts"
  ON public.health_alerts FOR SELECT
  TO authenticated
  USING ((SELECT public.is_active_staff()));

CREATE POLICY "Active staff can insert alerts"
  ON public.health_alerts FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT public.is_active_staff()));

CREATE POLICY "Active staff can update alerts"
  ON public.health_alerts FOR UPDATE
  TO authenticated
  USING ((SELECT public.is_active_staff()))
  WITH CHECK ((SELECT public.is_active_staff()));

CREATE POLICY "Super admins can delete alerts"
  ON public.health_alerts FOR DELETE
  TO authenticated
  USING ((SELECT public.is_super_admin()));

-- ── 4c. emergency_contacts ──────────────────────────────────────────────────
DROP POLICY IF EXISTS "BHW Admins can do everything"        ON public.emergency_contacts;
DROP POLICY IF EXISTS "Public can view contacts"            ON public.emergency_contacts;
DROP POLICY IF EXISTS "Public can view active contacts"     ON public.emergency_contacts;
DROP POLICY IF EXISTS "Staff can view all contacts"         ON public.emergency_contacts;
DROP POLICY IF EXISTS "Editors can insert contacts"         ON public.emergency_contacts;
DROP POLICY IF EXISTS "Editors can update contacts"         ON public.emergency_contacts;
DROP POLICY IF EXISTS "Editors can delete contacts"         ON public.emergency_contacts;
DROP POLICY IF EXISTS "Active staff can view all contacts"  ON public.emergency_contacts;
DROP POLICY IF EXISTS "Active staff can insert contacts"    ON public.emergency_contacts;
DROP POLICY IF EXISTS "Active staff can update contacts"    ON public.emergency_contacts;
DROP POLICY IF EXISTS "Super admins can delete contacts"    ON public.emergency_contacts;

CREATE POLICY "Public can view active contacts"
  ON public.emergency_contacts FOR SELECT
  TO anon
  USING (status = 'Active');

CREATE POLICY "Active staff can view all contacts"
  ON public.emergency_contacts FOR SELECT
  TO authenticated
  USING ((SELECT public.is_active_staff()));

CREATE POLICY "Active staff can insert contacts"
  ON public.emergency_contacts FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT public.is_active_staff()));

CREATE POLICY "Active staff can update contacts"
  ON public.emergency_contacts FOR UPDATE
  TO authenticated
  USING ((SELECT public.is_active_staff()))
  WITH CHECK ((SELECT public.is_active_staff()));

CREATE POLICY "Super admins can delete contacts"
  ON public.emergency_contacts FOR DELETE
  TO authenticated
  USING ((SELECT public.is_super_admin()));

-- ── 4d. triage_config (Clinical rules: Super Admin write only) ──────────────
DROP POLICY IF EXISTS "BHW Admins can do everything"           ON public.triage_config;
DROP POLICY IF EXISTS "Public can view triage config"          ON public.triage_config;
DROP POLICY IF EXISTS "Staff can view triage config"           ON public.triage_config;
DROP POLICY IF EXISTS "Editors can insert triage config"       ON public.triage_config;
DROP POLICY IF EXISTS "Editors can update triage config"       ON public.triage_config;
DROP POLICY IF EXISTS "Editors can delete triage config"       ON public.triage_config;
DROP POLICY IF EXISTS "Active staff can view triage config"    ON public.triage_config;
DROP POLICY IF EXISTS "Super admins can insert triage config"  ON public.triage_config;
DROP POLICY IF EXISTS "Super admins can update triage config"  ON public.triage_config;
DROP POLICY IF EXISTS "Super admins can delete triage config"  ON public.triage_config;

CREATE POLICY "Public can view triage config"
  ON public.triage_config FOR SELECT
  TO anon
  USING (true);

CREATE POLICY "Active staff can view triage config"
  ON public.triage_config FOR SELECT
  TO authenticated
  USING ((SELECT public.is_active_staff()));

CREATE POLICY "Super admins can insert triage config"
  ON public.triage_config FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT public.is_super_admin()));

CREATE POLICY "Super admins can update triage config"
  ON public.triage_config FOR UPDATE
  TO authenticated
  USING ((SELECT public.is_super_admin()))
  WITH CHECK ((SELECT public.is_super_admin()));

CREATE POLICY "Super admins can delete triage config"
  ON public.triage_config FOR DELETE
  TO authenticated
  USING ((SELECT public.is_super_admin()));

-- ── 4e. triage_sessions (Zero-PII analytics: append-only, read by active staff)
DROP POLICY IF EXISTS "BHW Admins can do everything"      ON public.triage_sessions;
DROP POLICY IF EXISTS "Anyone can log a triage session"   ON public.triage_sessions;
DROP POLICY IF EXISTS "Staff can view sessions"           ON public.triage_sessions;
DROP POLICY IF EXISTS "Staff can insert sessions"         ON public.triage_sessions;
DROP POLICY IF EXISTS "Editors can update sessions"       ON public.triage_sessions;
DROP POLICY IF EXISTS "Editors can delete sessions"       ON public.triage_sessions;
DROP POLICY IF EXISTS "Active staff can view sessions"    ON public.triage_sessions;
DROP POLICY IF EXISTS "Active staff can insert sessions"  ON public.triage_sessions;

CREATE POLICY "Anyone can log a triage session"
  ON public.triage_sessions FOR INSERT
  TO anon
  WITH CHECK (true);

CREATE POLICY "Active staff can view sessions"
  ON public.triage_sessions FOR SELECT
  TO authenticated
  USING ((SELECT public.is_active_staff()));

CREATE POLICY "Active staff can insert sessions"
  ON public.triage_sessions FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT public.is_active_staff()));

-- ── 4f. bhw_users (Own active row for staff; full management for super_admin)
DROP POLICY IF EXISTS "BHW Admins can do everything"      ON public.bhw_users;
DROP POLICY IF EXISTS "Admin can view own profile"        ON public.bhw_users;
DROP POLICY IF EXISTS "Admin can update own profile"      ON public.bhw_users;
DROP POLICY IF EXISTS "Users can view own profile"        ON public.bhw_users;
DROP POLICY IF EXISTS "Users can update own profile"      ON public.bhw_users;
DROP POLICY IF EXISTS "Admins can manage all profiles"    ON public.bhw_users;
DROP POLICY IF EXISTS "Active staff can view own profile" ON public.bhw_users;
DROP POLICY IF EXISTS "Active staff can update own profile" ON public.bhw_users;
DROP POLICY IF EXISTS "Super admins can view all profiles"  ON public.bhw_users;
DROP POLICY IF EXISTS "Super admins can insert profiles"    ON public.bhw_users;
DROP POLICY IF EXISTS "Super admins can update all profiles" ON public.bhw_users;

CREATE POLICY "Active staff can view own profile"
  ON public.bhw_users FOR SELECT
  TO authenticated
  USING (id = (SELECT auth.uid()) AND is_active = true);

CREATE POLICY "Active staff can update own profile"
  ON public.bhw_users FOR UPDATE
  TO authenticated
  USING (id = (SELECT auth.uid()) AND is_active = true)
  WITH CHECK (id = (SELECT auth.uid()) AND is_active = true);

CREATE POLICY "Super admins can view all profiles"
  ON public.bhw_users FOR SELECT
  TO authenticated
  USING ((SELECT public.is_super_admin()));

CREATE POLICY "Super admins can insert profiles"
  ON public.bhw_users FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT public.is_super_admin()));

CREATE POLICY "Super admins can update all profiles"
  ON public.bhw_users FOR UPDATE
  TO authenticated
  USING ((SELECT public.is_super_admin()))
  WITH CHECK ((SELECT public.is_super_admin()));

-- Drop deprecated legacy helper functions now that no policies reference them
DROP FUNCTION IF EXISTS public.is_admin();
DROP FUNCTION IF EXISTS public.is_content_editor();

-- ============================================================================
-- 5) 7th Table: Immutable public.audit_logs + automatic trigger logging
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid,
  actor_email text,
  actor_role text,
  action text NOT NULL CHECK (action IN ('INSERT', 'UPDATE', 'DELETE')),
  target_table text NOT NULL,
  target_id text,
  summary text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS audit_logs_created_at_idx
  ON public.audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS audit_logs_table_created_idx
  ON public.audit_logs (target_table, created_at DESC);
CREATE INDEX IF NOT EXISTS audit_logs_action_created_idx
  ON public.audit_logs (action, created_at DESC);

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Enforce immutability via both table privileges and RLS (SELECT for super_admin only)
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.audit_logs FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.audit_logs TO authenticated;

DROP POLICY IF EXISTS "Super admins can view audit logs" ON public.audit_logs;
CREATE POLICY "Super admins can view audit logs"
  ON public.audit_logs FOR SELECT
  TO authenticated
  USING ((SELECT public.is_super_admin()));

-- Automatic SECURITY DEFINER audit trigger function
CREATE OR REPLACE FUNCTION public.log_audit_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid := (SELECT auth.uid());
  v_actor_email text;
  v_actor_role text;
  v_new jsonb := CASE WHEN TG_OP IN ('INSERT', 'UPDATE') THEN to_jsonb(NEW) ELSE NULL END;
  v_old jsonb := CASE WHEN TG_OP IN ('UPDATE', 'DELETE') THEN to_jsonb(OLD) ELSE NULL END;
  v_row jsonb := COALESCE(v_new, v_old);
  v_target_id text := v_row ->> 'id';
  v_label text;
  v_summary text;
  v_meta jsonb := '{}'::jsonb;
BEGIN
  IF v_actor_id IS NOT NULL THEN
    SELECT u.email, u.role INTO v_actor_email, v_actor_role
    FROM public.bhw_users AS u
    WHERE u.id = v_actor_id
    LIMIT 1;
  END IF;

  v_actor_email := COALESCE(v_actor_email, (SELECT auth.jwt()) ->> 'email', 'system');
  v_actor_role := COALESCE(v_actor_role, 'system');

  IF TG_TABLE_NAME = 'health_articles' THEN
    v_label := COALESCE(v_row ->> 'title', 'Untitled article');
    v_summary := format('%s article "%s" (%s)', TG_OP, v_label, COALESCE(v_row ->> 'status', 'unknown'));
    v_meta := jsonb_build_object(
      'title', v_label,
      'category', v_row ->> 'category',
      'status', v_row ->> 'status'
    );
  ELSIF TG_TABLE_NAME = 'health_alerts' THEN
    v_label := COALESCE(v_row ->> 'title', 'Untitled alert');
    v_summary := format('%s alert "%s" [%s / %s]', TG_OP, v_label, COALESCE(v_row ->> 'priority', '-'), COALESCE(v_row ->> 'status', '-'));
    v_meta := jsonb_build_object(
      'title', v_label,
      'priority', v_row ->> 'priority',
      'status', v_row ->> 'status',
      'area', v_row ->> 'area'
    );
  ELSIF TG_TABLE_NAME = 'emergency_contacts' THEN
    v_label := COALESCE(v_row ->> 'name', 'Unnamed contact');
    v_summary := format('%s contact "%s" (%s)', TG_OP, v_label, COALESCE(v_row ->> 'status', 'unknown'));
    v_meta := jsonb_build_object(
      'name', v_label,
      'type', v_row ->> 'type',
      'status', v_row ->> 'status'
    );
  ELSIF TG_TABLE_NAME = 'triage_config' THEN
    v_summary := format('%s clinical triage protocol configuration', TG_OP);
    v_meta := jsonb_build_object(
      'schemaVersion', v_row #>> '{data,schemaVersion}',
      'clusterCount', COALESCE(jsonb_array_length(v_row #> '{data,symptomClusters}'), 0),
      'redFlagCount', COALESCE(jsonb_array_length(v_row #> '{data,redFlags}'), 0)
    );
  ELSIF TG_TABLE_NAME = 'bhw_users' THEN
    v_label := COALESCE(v_row ->> 'email', v_row ->> 'full_name', v_target_id);
    IF TG_OP = 'UPDATE' AND (v_old ->> 'role' IS DISTINCT FROM v_new ->> 'role') THEN
      v_summary := format('Changed role for %s from %s to %s', v_label, v_old ->> 'role', v_new ->> 'role');
    ELSIF TG_OP = 'UPDATE' AND (v_old ->> 'is_active' IS DISTINCT FROM v_new ->> 'is_active') THEN
      v_summary := format('%s staff account %s', CASE WHEN (v_new ->> 'is_active')::boolean THEN 'Reactivated' ELSE 'Deactivated' END, v_label);
    ELSE
      v_summary := format('%s staff profile %s', TG_OP, v_label);
    END IF;
    v_meta := jsonb_build_object(
      'email', v_row ->> 'email',
      'old_role', CASE WHEN v_old IS NOT NULL THEN v_old ->> 'role' ELSE NULL END,
      'new_role', CASE WHEN v_new IS NOT NULL THEN v_new ->> 'role' ELSE NULL END,
      'old_is_active', CASE WHEN v_old IS NOT NULL THEN (v_old ->> 'is_active')::boolean ELSE NULL END,
      'new_is_active', CASE WHEN v_new IS NOT NULL THEN (v_new ->> 'is_active')::boolean ELSE NULL END
    );
  ELSE
    v_summary := format('%s on %s (%s)', TG_OP, TG_TABLE_NAME, COALESCE(v_target_id, 'n/a'));
  END IF;

  INSERT INTO public.audit_logs (
    actor_id,
    actor_email,
    actor_role,
    action,
    target_table,
    target_id,
    summary,
    metadata
  ) VALUES (
    v_actor_id,
    v_actor_email,
    v_actor_role,
    TG_OP,
    TG_TABLE_NAME,
    v_target_id,
    v_summary,
    v_meta
  );

  RETURN COALESCE(NEW, OLD);
END;
$$;

REVOKE ALL ON FUNCTION public.log_audit_event() FROM PUBLIC, anon, authenticated;

-- Attach automatic audit triggers to all 5 governed tables
DROP TRIGGER IF EXISTS trg_audit_health_articles ON public.health_articles;
CREATE TRIGGER trg_audit_health_articles
  AFTER INSERT OR UPDATE OR DELETE ON public.health_articles
  FOR EACH ROW EXECUTE FUNCTION public.log_audit_event();

DROP TRIGGER IF EXISTS trg_audit_health_alerts ON public.health_alerts;
CREATE TRIGGER trg_audit_health_alerts
  AFTER INSERT OR UPDATE OR DELETE ON public.health_alerts
  FOR EACH ROW EXECUTE FUNCTION public.log_audit_event();

DROP TRIGGER IF EXISTS trg_audit_emergency_contacts ON public.emergency_contacts;
CREATE TRIGGER trg_audit_emergency_contacts
  AFTER INSERT OR UPDATE OR DELETE ON public.emergency_contacts
  FOR EACH ROW EXECUTE FUNCTION public.log_audit_event();

DROP TRIGGER IF EXISTS trg_audit_triage_config ON public.triage_config;
CREATE TRIGGER trg_audit_triage_config
  AFTER INSERT OR UPDATE OR DELETE ON public.triage_config
  FOR EACH ROW EXECUTE FUNCTION public.log_audit_event();

DROP TRIGGER IF EXISTS trg_audit_bhw_users ON public.bhw_users;
CREATE TRIGGER trg_audit_bhw_users
  AFTER INSERT OR UPDATE OR DELETE ON public.bhw_users
  FOR EACH ROW EXECUTE FUNCTION public.log_audit_event();

COMMIT;
