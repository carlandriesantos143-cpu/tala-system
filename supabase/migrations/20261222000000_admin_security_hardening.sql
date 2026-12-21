-- ============================================================================
-- TALA 2.0 — Pass 1 Admin Security Hardening & Deterministic Triage Ordering
-- Migration: 20261222000000_admin_security_hardening.sql
-- ----------------------------------------------------------------------------
-- 1) Lock `bhw_users.email` against authenticated client UPDATEs in
--    `prevent_privilege_escalation()` so staff cannot tamper with their email.
-- 2) Harden `log_audit_event()` to prefer signed `auth.jwt() ->> 'email'`
--    FIRST before falling back to `bhw_users.email` (prevents audit spoofing).
-- 3) Add a `BEFORE UPDATE` trigger on `public.triage_config` to maintain
--    `updated_at` deterministically for latest-row ordering.
-- 4) Add a service_role-only `revoke_staff_sessions(uuid)` helper so the
--    `admin-staff-manage` Edge Function revokes active auth sessions on ban.
-- 5) Normalize legacy `'Chronic'` article category to `'Chronic Care'`.
-- ============================================================================

BEGIN;

-- ============================================================================
-- 1) Lock `bhw_users.email` inside `public.prevent_privilege_escalation()`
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

  -- Block ALL authenticated users from mutating `bhw_users.email` directly via PostgREST.
  -- Email is canonical auth identity owned by `auth.users` and managed via Auth/service_role.
  IF NEW.email IS DISTINCT FROM OLD.email THEN
    RAISE EXCEPTION 'Staff email addresses cannot be modified directly.'
      USING ERRCODE = '42501';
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
-- 2) Harden `public.log_audit_event()` to prefer signed JWT email first
-- ============================================================================
CREATE OR REPLACE FUNCTION public.log_audit_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid := (SELECT auth.uid());
  v_jwt_email text := NULLIF((SELECT auth.jwt()) ->> 'email', '');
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

  -- Prefer the cryptographically signed JWT email claim FIRST to prevent spoofing
  v_actor_email := COALESCE(v_jwt_email, NULLIF(v_actor_email, ''), 'system');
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

-- ============================================================================
-- 3) Deterministic `updated_at` auto-update trigger on `public.triage_config`
-- ============================================================================
ALTER TABLE public.triage_config
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS triage_config_updated_at_idx
  ON public.triage_config (updated_at DESC);

CREATE OR REPLACE FUNCTION public.touch_triage_config_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.touch_triage_config_updated_at() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_triage_config_updated_at ON public.triage_config;
CREATE TRIGGER trg_triage_config_updated_at
  BEFORE INSERT OR UPDATE ON public.triage_config
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_triage_config_updated_at();

-- ============================================================================
-- 4) Service-role-only helper to revoke active auth sessions on deactivation
-- ============================================================================
CREATE OR REPLACE FUNCTION public.revoke_staff_sessions(target_user_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  deleted_count integer := 0;
BEGIN
  IF target_user_id IS NULL THEN
    RETURN 0;
  END IF;

  DELETE FROM auth.sessions
  WHERE user_id = target_user_id;

  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$;

REVOKE ALL ON FUNCTION public.revoke_staff_sessions(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_staff_sessions(uuid) TO service_role;

-- ============================================================================
-- 5) Normalize legacy 'Chronic' article category to 'Chronic Care'
-- ============================================================================
UPDATE public.health_articles
SET category = 'Chronic Care'
WHERE category = 'Chronic';

COMMIT;
