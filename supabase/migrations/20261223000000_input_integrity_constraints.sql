-- ============================================================================
-- TALA 2.0 — Backend Input Integrity & Enum Parity Constraints
-- Migration: 20261223000000_input_integrity_constraints.sql
-- ----------------------------------------------------------------------------
-- Mirrors frontend `src/app/utils/adminValidation.ts` and `phoneValidation.ts`
-- at the PostgreSQL layer so malformed payloads, broken `tel:` contact strings,
-- bogus enums, or abusive anonymous `triage_sessions` inserts are rejected even
-- when requests bypass the browser UI.
--
-- SAFETY & IDEMPOTENCY:
-- 1) Normalizes and cleans any legacy rows BEFORE adding CHECK constraints so
--    re-running on existing Supabase environments never fails on legacy data.
-- 2) Every UPDATE uses a strict WHERE predicate so clean rows are untouched.
-- 3) Every constraint uses DROP CONSTRAINT IF EXISTS before ADD CONSTRAINT.
-- ============================================================================

BEGIN;

-- ============================================================================
-- 1) public.health_articles
-- ============================================================================
UPDATE public.health_articles
SET
  title = left(
    CASE
      WHEN length(btrim(COALESCE(title, ''))) < 3 THEN 'Untitled Health Guide'
      ELSE btrim(title)
    END,
    160
  ),
  content = left(
    CASE
      WHEN length(btrim(COALESCE(content, ''))) < 20
        THEN 'Public health guidance content pending staff review.'
      ELSE btrim(content)
    END,
    10000
  ),
  category = CASE
    WHEN btrim(COALESCE(category, '')) = 'Chronic' THEN 'Chronic Care'
    WHEN btrim(COALESCE(category, '')) IN (
      'Prevention', 'First Aid', 'Nutrition',
      'Vaccination', 'Chronic Care', 'Maternal Health'
    ) THEN btrim(category)
    ELSE 'Prevention'
  END,
  status = CASE
    WHEN btrim(COALESCE(status, '')) IN ('Draft', 'Published') THEN btrim(status)
    ELSE 'Draft'
  END
WHERE title IS NULL
   OR content IS NULL
   OR category IS NULL
   OR status IS NULL
   OR title <> btrim(title)
   OR content <> btrim(content)
   OR length(btrim(title)) NOT BETWEEN 3 AND 160
   OR length(btrim(content)) NOT BETWEEN 20 AND 10000
   OR category NOT IN (
     'Prevention', 'First Aid', 'Nutrition',
     'Vaccination', 'Chronic Care', 'Maternal Health'
   )
   OR status NOT IN ('Draft', 'Published');

ALTER TABLE public.health_articles
  DROP CONSTRAINT IF EXISTS health_articles_category_chk,
  DROP CONSTRAINT IF EXISTS health_articles_status_chk,
  DROP CONSTRAINT IF EXISTS health_articles_title_len_chk,
  DROP CONSTRAINT IF EXISTS health_articles_content_len_chk;

ALTER TABLE public.health_articles
  ADD CONSTRAINT health_articles_category_chk
    CHECK (
      category IN (
        'Prevention', 'First Aid', 'Nutrition',
        'Vaccination', 'Chronic Care', 'Maternal Health'
      )
    ),
  ADD CONSTRAINT health_articles_status_chk
    CHECK (status IN ('Draft', 'Published')),
  ADD CONSTRAINT health_articles_title_len_chk
    CHECK (title IS NOT NULL AND length(btrim(title)) BETWEEN 3 AND 160),
  ADD CONSTRAINT health_articles_content_len_chk
    CHECK (content IS NOT NULL AND length(btrim(content)) BETWEEN 20 AND 10000);

-- ============================================================================
-- 2) public.health_alerts
-- ============================================================================
UPDATE public.health_alerts
SET
  title = left(
    CASE
      WHEN length(btrim(COALESCE(title, ''))) < 3 THEN 'Community Health Advisory'
      ELSE btrim(title)
    END,
    140
  ),
  description = left(
    CASE
      WHEN length(btrim(COALESCE(description, ''))) < 10
        THEN 'Public health advisory details pending staff update.'
      ELSE btrim(description)
    END,
    2000
  ),
  priority = CASE
    WHEN btrim(COALESCE(priority, '')) IN ('Critical', 'High', 'Medium', 'Low')
      THEN btrim(priority)
    ELSE 'Medium'
  END,
  status = CASE
    WHEN btrim(COALESCE(status, '')) IN ('Active', 'Monitoring', 'Resolved')
      THEN btrim(status)
    ELSE 'Active'
  END,
  area = left(
    CASE
      WHEN length(btrim(COALESCE(area, ''))) < 2 THEN 'Nationwide'
      ELSE btrim(area)
    END,
    100
  ),
  source = left(
    CASE
      WHEN length(btrim(COALESCE(source, ''))) < 2 THEN 'Public Health Reference'
      ELSE btrim(source)
    END,
    100
  )
WHERE title IS NULL
   OR description IS NULL
   OR priority IS NULL
   OR status IS NULL
   OR area IS NULL
   OR source IS NULL
   OR title <> btrim(title)
   OR description <> btrim(description)
   OR area <> btrim(area)
   OR source <> btrim(source)
   OR length(btrim(title)) NOT BETWEEN 3 AND 140
   OR length(btrim(description)) NOT BETWEEN 10 AND 2000
   OR length(btrim(area)) NOT BETWEEN 2 AND 100
   OR length(btrim(source)) NOT BETWEEN 2 AND 100
   OR priority NOT IN ('Critical', 'High', 'Medium', 'Low')
   OR status NOT IN ('Active', 'Monitoring', 'Resolved');

ALTER TABLE public.health_alerts
  DROP CONSTRAINT IF EXISTS health_alerts_priority_chk,
  DROP CONSTRAINT IF EXISTS health_alerts_status_chk,
  DROP CONSTRAINT IF EXISTS health_alerts_title_len_chk,
  DROP CONSTRAINT IF EXISTS health_alerts_description_len_chk,
  DROP CONSTRAINT IF EXISTS health_alerts_area_len_chk,
  DROP CONSTRAINT IF EXISTS health_alerts_source_len_chk;

ALTER TABLE public.health_alerts
  ADD CONSTRAINT health_alerts_priority_chk
    CHECK (priority IN ('Critical', 'High', 'Medium', 'Low')),
  ADD CONSTRAINT health_alerts_status_chk
    CHECK (status IN ('Active', 'Monitoring', 'Resolved')),
  ADD CONSTRAINT health_alerts_title_len_chk
    CHECK (title IS NOT NULL AND length(btrim(title)) BETWEEN 3 AND 140),
  ADD CONSTRAINT health_alerts_description_len_chk
    CHECK (description IS NOT NULL AND length(btrim(description)) BETWEEN 10 AND 2000),
  ADD CONSTRAINT health_alerts_area_len_chk
    CHECK (area IS NOT NULL AND length(btrim(area)) BETWEEN 2 AND 100),
  ADD CONSTRAINT health_alerts_source_len_chk
    CHECK (source IS NOT NULL AND length(btrim(source)) BETWEEN 2 AND 100);

-- ============================================================================
-- 3) public.emergency_contacts
--    `name` & `phone` are required; `role`, `facility`, `location` are optional
--    (allow NULL or '' for national hotlines, bounded when non-empty).
--    `phone` enforces dialable PH hotline (3-4 digits), landline/mobile (7-15
--    digits), and rejects letters/symbols that break `tel:` URIs.
-- ============================================================================
UPDATE public.emergency_contacts
SET
  name = left(
    CASE
      WHEN length(btrim(COALESCE(name, ''))) < 2 THEN 'Community Hotline'
      ELSE btrim(name)
    END,
    100
  ),
  phone = CASE
    WHEN phone IS NOT NULL
      AND length(btrim(phone)) BETWEEN 3 AND 24
      AND btrim(phone) ~ '^\+?[0-9(][0-9 ().-]*[0-9]$'
      AND (
        length(regexp_replace(btrim(phone), '[^0-9]', '', 'g')) IN (3, 4)
        OR length(regexp_replace(btrim(phone), '[^0-9]', '', 'g')) BETWEEN 7 AND 15
      )
      THEN btrim(phone)
    ELSE '911'
  END,
  role = CASE
    WHEN role IS NULL OR btrim(role) = '' THEN ''
    WHEN length(btrim(role)) < 2 THEN ''
    ELSE left(btrim(role), 80)
  END,
  facility = CASE
    WHEN facility IS NULL OR btrim(facility) = '' THEN ''
    WHEN length(btrim(facility)) < 2 THEN ''
    ELSE left(btrim(facility), 120)
  END,
  location = CASE
    WHEN location IS NULL OR btrim(location) = '' THEN ''
    WHEN length(btrim(location)) < 2 THEN ''
    ELSE left(btrim(location), 160)
  END,
  type = CASE
    WHEN btrim(COALESCE(type, '')) IN ('Hospital', 'Health Center', 'Emergency', 'Government')
      THEN btrim(type)
    ELSE 'Health Center'
  END,
  status = CASE
    WHEN lower(btrim(COALESCE(status, ''))) IN ('active', 'published') THEN 'Active'
    WHEN lower(btrim(COALESCE(status, ''))) = 'inactive' THEN 'Inactive'
    ELSE 'Active'
  END
WHERE name IS NULL
   OR phone IS NULL
   OR type IS NULL
   OR status IS NULL
   OR name <> btrim(name)
   OR phone <> btrim(phone)
   OR length(btrim(name)) NOT BETWEEN 2 AND 100
   OR length(btrim(phone)) NOT BETWEEN 3 AND 24
   OR btrim(phone) !~ '^\+?[0-9(][0-9 ().-]*[0-9]$'
   OR NOT (
     length(regexp_replace(btrim(phone), '[^0-9]', '', 'g')) IN (3, 4)
     OR length(regexp_replace(btrim(phone), '[^0-9]', '', 'g')) BETWEEN 7 AND 15
   )
   OR (role IS NOT NULL AND btrim(role) <> '' AND length(btrim(role)) NOT BETWEEN 2 AND 80)
   OR (facility IS NOT NULL AND btrim(facility) <> '' AND length(btrim(facility)) NOT BETWEEN 2 AND 120)
   OR (location IS NOT NULL AND btrim(location) <> '' AND length(btrim(location)) NOT BETWEEN 2 AND 160)
   OR type NOT IN ('Hospital', 'Health Center', 'Emergency', 'Government')
   OR status NOT IN ('Active', 'Inactive');

ALTER TABLE public.emergency_contacts
  DROP CONSTRAINT IF EXISTS emergency_contacts_type_chk,
  DROP CONSTRAINT IF EXISTS emergency_contacts_status_chk,
  DROP CONSTRAINT IF EXISTS emergency_contacts_name_len_chk,
  DROP CONSTRAINT IF EXISTS emergency_contacts_phone_format_chk,
  DROP CONSTRAINT IF EXISTS emergency_contacts_role_len_chk,
  DROP CONSTRAINT IF EXISTS emergency_contacts_facility_len_chk,
  DROP CONSTRAINT IF EXISTS emergency_contacts_location_len_chk;

ALTER TABLE public.emergency_contacts
  ADD CONSTRAINT emergency_contacts_type_chk
    CHECK (type IN ('Hospital', 'Health Center', 'Emergency', 'Government')),
  ADD CONSTRAINT emergency_contacts_status_chk
    CHECK (status IN ('Active', 'Inactive')),
  ADD CONSTRAINT emergency_contacts_name_len_chk
    CHECK (name IS NOT NULL AND length(btrim(name)) BETWEEN 2 AND 100),
  ADD CONSTRAINT emergency_contacts_phone_format_chk
    CHECK (
      phone IS NOT NULL
      AND length(btrim(phone)) BETWEEN 3 AND 24
      AND btrim(phone) ~ '^\+?[0-9(][0-9 ().-]*[0-9]$'
      AND (
        length(regexp_replace(btrim(phone), '[^0-9]', '', 'g')) IN (3, 4)
        OR length(regexp_replace(btrim(phone), '[^0-9]', '', 'g')) BETWEEN 7 AND 15
      )
    ),
  ADD CONSTRAINT emergency_contacts_role_len_chk
    CHECK (role IS NULL OR btrim(role) = '' OR length(btrim(role)) BETWEEN 2 AND 80),
  ADD CONSTRAINT emergency_contacts_facility_len_chk
    CHECK (facility IS NULL OR btrim(facility) = '' OR length(btrim(facility)) BETWEEN 2 AND 120),
  ADD CONSTRAINT emergency_contacts_location_len_chk
    CHECK (location IS NULL OR btrim(location) = '' OR length(btrim(location)) BETWEEN 2 AND 160);

-- ============================================================================
-- 4) public.bhw_users (`full_name` length guard; `role` already checked)
-- ============================================================================
UPDATE public.bhw_users
SET full_name = left(
  CASE
    WHEN length(btrim(COALESCE(full_name, ''))) >= 2 THEN btrim(full_name)
    WHEN length(btrim(split_part(COALESCE(email, ''), '@', 1))) >= 2
      THEN btrim(split_part(email, '@', 1))
    ELSE 'Staff Member'
  END,
  100
)
WHERE full_name IS NULL
   OR full_name <> btrim(full_name)
   OR length(btrim(full_name)) NOT BETWEEN 2 AND 100;

ALTER TABLE public.bhw_users
  DROP CONSTRAINT IF EXISTS bhw_users_full_name_len_chk;

ALTER TABLE public.bhw_users
  ADD CONSTRAINT bhw_users_full_name_len_chk
    CHECK (full_name IS NOT NULL AND length(btrim(full_name)) BETWEEN 2 AND 100);

-- ============================================================================
-- 5) public.triage_config (JSONB object structure + non-empty disclaimer)
-- ============================================================================
UPDATE public.triage_config
SET data = jsonb_set(
  data,
  '{disclaimer}',
  to_jsonb(
    'TALA provides general community health guidance only and is not a substitute for professional medical diagnosis or emergency care.'::text
  ),
  true
)
WHERE jsonb_typeof(data) = 'object'
  AND length(btrim(COALESCE(data ->> 'disclaimer', ''))) = 0;

ALTER TABLE public.triage_config
  DROP CONSTRAINT IF EXISTS triage_config_data_object_chk;

ALTER TABLE public.triage_config
  ADD CONSTRAINT triage_config_data_object_chk
    CHECK (
      data IS NOT NULL
      AND jsonb_typeof(data) = 'object'
      AND data ? 'disclaimer'
      AND data ? 'ageGroups'
      AND data ? 'userTypes'
      AND data ? 'redFlags'
      AND data ? 'symptomClusters'
      AND data ? 'resultConfigs'
      AND jsonb_typeof(data -> 'ageGroups') = 'array'
      AND jsonb_typeof(data -> 'userTypes') = 'array'
      AND jsonb_typeof(data -> 'redFlags') = 'array'
      AND jsonb_typeof(data -> 'symptomClusters') = 'array'
      AND jsonb_typeof(data -> 'resultConfigs') = 'array'
      AND length(btrim(COALESCE(data ->> 'disclaimer', ''))) >= 1
    );

-- ============================================================================
-- 6) public.triage_sessions (bounds on anonymous INSERT analytics payload)
-- ============================================================================
UPDATE public.triage_sessions
SET
  red_flag_count = CASE
    WHEN red_flag_count IS NULL THEN 0
    WHEN red_flag_count < 0 THEN 0
    WHEN red_flag_count > 100 THEN 100
    ELSE red_flag_count
  END,
  age_group = CASE
    WHEN age_group IS NULL THEN NULL
    ELSE left(age_group, 80)
  END,
  user_type = CASE
    WHEN user_type IS NULL THEN NULL
    ELSE left(user_type, 80)
  END
WHERE red_flag_count < 0
   OR red_flag_count > 100
   OR length(age_group) > 80
   OR length(user_type) > 80;

ALTER TABLE public.triage_sessions
  DROP CONSTRAINT IF EXISTS triage_sessions_red_flag_count_chk,
  DROP CONSTRAINT IF EXISTS triage_sessions_age_group_len_chk,
  DROP CONSTRAINT IF EXISTS triage_sessions_user_type_len_chk,
  DROP CONSTRAINT IF EXISTS triage_sessions_flagged_clusters_chk;

ALTER TABLE public.triage_sessions
  ADD CONSTRAINT triage_sessions_red_flag_count_chk
    CHECK (red_flag_count IS NULL OR (red_flag_count >= 0 AND red_flag_count <= 100)),
  ADD CONSTRAINT triage_sessions_age_group_len_chk
    CHECK (age_group IS NULL OR length(age_group) <= 80),
  ADD CONSTRAINT triage_sessions_user_type_len_chk
    CHECK (user_type IS NULL OR length(user_type) <= 80),
  ADD CONSTRAINT triage_sessions_flagged_clusters_chk
    CHECK (
      flagged_clusters IS NULL
      OR COALESCE(array_length(flagged_clusters, 1), 0) <= 30
    );

COMMIT;
