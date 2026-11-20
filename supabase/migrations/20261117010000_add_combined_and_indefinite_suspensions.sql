ALTER TABLE guest_suspensions
    ALTER COLUMN returns_on DROP NOT NULL,
    DROP CONSTRAINT IF EXISTS chk_guest_suspension_dates;

ALTER TABLE guest_suspensions
    ADD CONSTRAINT chk_guest_suspension_dates
    CHECK (returns_on IS NULL OR returns_on > starts_on);

ALTER TABLE suspension_rules
    ADD COLUMN IF NOT EXISTS duration_years integer NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS duration_months integer NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS duration_days_extra integer,
    ADD COLUMN IF NOT EXISTS indefinite boolean NOT NULL DEFAULT false;

UPDATE suspension_rules
SET duration_days_extra = duration_days
WHERE duration_days_extra IS NULL;

ALTER TABLE suspension_rules
    ALTER COLUMN duration_days_extra SET NOT NULL,
    ALTER COLUMN duration_days_extra SET DEFAULT 0;

CREATE OR REPLACE FUNCTION bvoa_suspension_json(s guest_suspensions, p_today date)
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT jsonb_build_object(
        'id', s.id,
        'guestId', s.guest_id,
        'reason', s.reason,
        'notes', s.notes,
        'startsOn', s.starts_on::text,
        'returnsOn', s.returns_on::text,
        'createdBy', s.created_by,
        'createdAt', to_jsonb(s.created_at),
        'liftedAt', to_jsonb(s.lifted_at),
        'liftedBy', s.lifted_by,
        'active', (
            s.lifted_at IS NULL
            AND s.starts_on <= p_today
            AND (s.returns_on IS NULL OR s.returns_on > p_today)
        )
    );
$$;

CREATE OR REPLACE FUNCTION create_suspension(
    p_facility_id bigint,
    p_guest_id bigint,
    p_reason text,
    p_duration_days integer,
    p_starts_on date DEFAULT NULL,
    p_notes text DEFAULT NULL,
    p_duration_years integer DEFAULT 0,
    p_duration_months integer DEFAULT 0,
    p_indefinite boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_email text;
    v_today date;
    v_reason text;
    v_starts_on date;
    v_notes text;
    v_new_id bigint;
    v_returns_on date;
    v_years integer := COALESCE(p_duration_years, 0);
    v_months integer := COALESCE(p_duration_months, 0);
    v_days integer := COALESCE(p_duration_days, 0);
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'GUEST_UPDATE');
    v_email := bvoa_current_email();

    IF NOT EXISTS (SELECT 1 FROM guests WHERE id = p_guest_id) THEN
        PERFORM bvoa_error(404, 'Guest not found');
    END IF;

    v_reason := btrim(COALESCE(p_reason, ''));
    IF v_reason = '' THEN
        PERFORM bvoa_error(400, 'Suspension reason is required');
    END IF;
    IF length(v_reason) > 255 THEN
        PERFORM bvoa_error(400, 'Suspension reason must be at most 255 characters');
    END IF;

    IF COALESCE(p_indefinite, false) THEN
        v_returns_on := NULL;
    ELSE
        IF v_years < 0 OR v_months < 0 OR v_days < 0
           OR v_years > 100 OR v_months > 1200 OR v_days > 36500 THEN
            PERFORM bvoa_error(400, 'Suspension duration values are outside the allowed range');
        END IF;
        IF v_years + v_months + v_days < 1 THEN
            PERFORM bvoa_error(400, 'Suspension duration must include at least one day');
        END IF;
    END IF;

    v_today := (now() AT TIME ZONE 'America/New_York')::date;
    v_starts_on := COALESCE(p_starts_on, v_today);
    IF v_starts_on > v_today + 365 OR v_starts_on < v_today - 365 THEN
        PERFORM bvoa_error(400, 'Start date must be within a year of today');
    END IF;

    IF v_returns_on IS NULL AND NOT COALESCE(p_indefinite, false) THEN
        v_returns_on := v_starts_on
            + make_interval(years => v_years, months => v_months, days => v_days);
    END IF;

    v_notes := NULLIF(btrim(COALESCE(p_notes, '')), '');

    INSERT INTO guest_suspensions (guest_id, facility_id, reason, notes, starts_on, returns_on, created_by)
    VALUES (p_guest_id, p_facility_id, v_reason, v_notes, v_starts_on, v_returns_on, v_email)
    RETURNING id INTO v_new_id;

    RETURN bvoa_suspension_json(
        (SELECT gs FROM guest_suspensions gs WHERE gs.id = v_new_id),
        v_today
    );
END;
$$;

CREATE OR REPLACE FUNCTION list_suspension_rule_options(p_facility_id bigint)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'GUEST_READ');
    RETURN COALESCE((
        SELECT jsonb_agg(
            jsonb_build_object(
                'reason', r.reason,
                'durationDays', r.duration_days,
                'durationYears', r.duration_years,
                'durationMonths', r.duration_months,
                'durationDaysExtra', r.duration_days_extra,
                'indefinite', r.indefinite
            ) ORDER BY r.sort_order ASC, r.id ASC
        )
        FROM suspension_rules r
        WHERE r.facility_id = p_facility_id
    ), '[]'::jsonb);
END;
$$;

CREATE OR REPLACE FUNCTION list_active_suspensions(
    p_facility_id bigint,
    p_guest_ids bigint[]
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_today date;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'GUEST_READ');
    IF p_guest_ids IS NULL OR array_length(p_guest_ids, 1) IS NULL THEN
        RETURN '[]'::jsonb;
    END IF;
    v_today := (now() AT TIME ZONE 'America/New_York')::date;
    RETURN COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
            'guestId', s.guest_id,
            'reason', s.reason,
            'returnsOn', s.returns_on::text
        ))
        FROM (
            SELECT DISTINCT ON (guest_id) guest_id, reason, returns_on
            FROM guest_suspensions
            WHERE facility_id = p_facility_id
              AND guest_id = ANY(p_guest_ids)
              AND lifted_at IS NULL
              AND starts_on <= v_today
              AND (returns_on IS NULL OR returns_on > v_today)
            ORDER BY guest_id, starts_on DESC, id DESC
        ) s
    ), '[]'::jsonb);
END;
$$;

CREATE OR REPLACE FUNCTION get_facility_configuration(p_facility_id bigint)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_facility facility%ROWTYPE;
    v_rules jsonb;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'FACILITY_CONFIGURE');

    SELECT * INTO v_facility FROM facility WHERE id = p_facility_id;
    IF NOT FOUND THEN
        PERFORM bvoa_error(404, 'Facility not found');
    END IF;

    v_rules := COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
            'reason', r.reason,
            'durationDays', r.duration_days,
            'durationYears', r.duration_years,
            'durationMonths', r.duration_months,
            'durationDaysExtra', r.duration_days_extra,
            'indefinite', r.indefinite
        ) ORDER BY r.sort_order ASC, r.id ASC)
        FROM suspension_rules r
        WHERE r.facility_id = p_facility_id
    ), '[]'::jsonb);

    RETURN jsonb_build_object(
        'name', v_facility.name,
        'address', v_facility.address,
        'binCount', v_facility.bin_count,
        'dinnerCutoffTime', v_facility.dinner_cutoff_time,
        'suspensionRules', v_rules
    );
END;
$$;

CREATE OR REPLACE FUNCTION update_facility_configuration(
    p_facility_id bigint,
    p_configuration jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_name text;
    v_address text;
    v_bin_count integer;
    v_cutoff text;
    v_rules jsonb;
    v_rule jsonb;
    v_reason text;
    v_years integer;
    v_months integer;
    v_days integer;
    v_indefinite boolean;
    v_seen_reasons text[] := '{}';
    v_idx integer := 0;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'FACILITY_CONFIGURE');

    v_name := btrim(COALESCE(p_configuration->>'name', ''));
    IF v_name = '' THEN
        PERFORM bvoa_error(400, 'Facility name is required');
    END IF;

    v_bin_count := NULLIF(p_configuration->>'binCount', '')::integer;
    IF v_bin_count IS NOT NULL AND (v_bin_count < 0 OR v_bin_count > 1000) THEN
        PERFORM bvoa_error(400, 'Bin count must be between 0 and 1000');
    END IF;

    v_address := NULLIF(btrim(COALESCE(p_configuration->>'address', '')), '');
    v_cutoff := NULLIF(btrim(COALESCE(p_configuration->>'dinnerCutoffTime', '')), '');
    IF v_cutoff IS NOT NULL AND v_cutoff !~ '^([01]\d|2[0-3]):[0-5]\d$' THEN
        PERFORM bvoa_error(400, 'Dinner cutoff must use HH:MM');
    END IF;

    v_rules := COALESCE(p_configuration->'suspensionRules', '[]'::jsonb);
    FOR v_rule IN SELECT * FROM jsonb_array_elements(v_rules)
    LOOP
        v_reason := btrim(COALESCE(v_rule->>'reason', ''));
        IF v_reason = '' THEN
            PERFORM bvoa_error(400, 'Suspension rule reason is required');
        END IF;
        IF length(v_reason) > 255 THEN
            PERFORM bvoa_error(400, 'Suspension rule reason must be at most 255 characters');
        END IF;

        v_indefinite := COALESCE((v_rule->>'indefinite')::boolean, false);
        v_years := COALESCE((v_rule->>'durationYears')::integer, 0);
        v_months := COALESCE((v_rule->>'durationMonths')::integer, 0);
        v_days := COALESCE((v_rule->>'durationDaysExtra')::integer, (v_rule->>'durationDays')::integer, 0);
        IF NOT v_indefinite AND (
            v_years < 0 OR v_months < 0 OR v_days < 0
            OR v_years > 100 OR v_months > 1200 OR v_days > 36500
            OR v_years + v_months + v_days < 1
        ) THEN
            PERFORM bvoa_error(400, 'Suspension rule duration must contain at least one day');
        END IF;
        IF lower(v_reason) = ANY(v_seen_reasons) THEN
            PERFORM bvoa_error(400, 'Suspension reasons must be unique');
        END IF;
        v_seen_reasons := array_append(v_seen_reasons, lower(v_reason));
    END LOOP;

    UPDATE facility
    SET name = v_name, address = v_address, bin_count = v_bin_count, dinner_cutoff_time = v_cutoff
    WHERE id = p_facility_id;

    IF NOT FOUND THEN
        PERFORM bvoa_error(404, 'Facility not found');
    END IF;

    DELETE FROM suspension_rules WHERE facility_id = p_facility_id;

    FOR v_rule IN SELECT * FROM jsonb_array_elements(v_rules)
    LOOP
        v_reason := btrim(COALESCE(v_rule->>'reason', ''));
        v_indefinite := COALESCE((v_rule->>'indefinite')::boolean, false);
        v_years := COALESCE((v_rule->>'durationYears')::integer, 0);
        v_months := COALESCE((v_rule->>'durationMonths')::integer, 0);
        v_days := COALESCE((v_rule->>'durationDaysExtra')::integer, (v_rule->>'durationDays')::integer, 0);

        INSERT INTO suspension_rules (
            facility_id, reason, duration_days, duration_years, duration_months,
            duration_days_extra, indefinite, sort_order
        ) VALUES (
            p_facility_id, v_reason,
            v_years * 365 + v_months * 30 + v_days,
            v_years, v_months, v_days, v_indefinite, v_idx
        );
        v_idx := v_idx + 1;
    END LOOP;

    RETURN get_facility_configuration(p_facility_id);
END;
$$;

REVOKE EXECUTE ON FUNCTION create_suspension(bigint, bigint, text, integer, date, text, integer, integer, boolean) FROM PUBLIC;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        REVOKE EXECUTE ON FUNCTION create_suspension(bigint, bigint, text, integer, date, text, integer, integer, boolean) FROM anon;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        GRANT EXECUTE ON FUNCTION create_suspension(bigint, bigint, text, integer, date, text, integer, integer, boolean) TO authenticated;
    END IF;
END;
$$;
