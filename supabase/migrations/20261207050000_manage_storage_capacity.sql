-- Retire unused capacity without losing historical bin assignments.
ALTER TABLE storage_bin ADD COLUMN IF NOT EXISTS retired_at timestamptz;

-- Lock the bin row so a concurrent retirement cannot race a new assignment.
CREATE OR REPLACE FUNCTION bvoa_require_active_bin_assignment()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
    PERFORM 1 FROM storage_bin WHERE id = NEW.storage_bin_id AND retired_at IS NULL FOR UPDATE;
    IF NOT FOUND THEN PERFORM bvoa_error(409, 'This storage bin is no longer active'); END IF;
    RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION bvoa_require_active_bin_assignment() FROM PUBLIC;
CREATE TRIGGER require_active_storage_bin BEFORE INSERT OR UPDATE OF storage_bin_id ON bin_assignments
FOR EACH ROW EXECUTE FUNCTION bvoa_require_active_bin_assignment();

-- Direct program-allocation updates must not reallocate retired bins.
CREATE OR REPLACE FUNCTION bvoa_reject_retired_bin_program()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
    IF NEW.retired_at IS NOT NULL AND NEW.program_id IS NOT NULL THEN
        PERFORM bvoa_error(409, 'A retired bin cannot be allocated to a program');
    END IF;
    RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION bvoa_reject_retired_bin_program() FROM PUBLIC;
CREATE TRIGGER reject_retired_storage_bin_program BEFORE UPDATE OF program_id, retired_at ON storage_bin
FOR EACH ROW EXECUTE FUNCTION bvoa_reject_retired_bin_program();

-- Supabase can grant API roles execute rights through default privileges.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        REVOKE ALL ON FUNCTION bvoa_require_active_bin_assignment() FROM anon;
        REVOKE ALL ON FUNCTION bvoa_reject_retired_bin_program() FROM anon;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        REVOKE ALL ON FUNCTION bvoa_require_active_bin_assignment() FROM authenticated;
        REVOKE ALL ON FUNCTION bvoa_reject_retired_bin_program() FROM authenticated;
    END IF;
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
        'binCount', (SELECT count(*) FROM storage_bin WHERE facility_id = p_facility_id AND retired_at IS NULL),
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
    v_current_count integer;
    v_ids bigint[];
    v_delta integer;
    v_max_number integer;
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

    -- Serialize capacity changes and lock bins before checking their assignments.
    PERFORM 1 FROM facility WHERE id = p_facility_id FOR UPDATE;
    IF NOT FOUND THEN PERFORM bvoa_error(404, 'Facility not found'); END IF;
    IF v_bin_count IS NOT NULL THEN
        PERFORM 1 FROM storage_bin WHERE facility_id = p_facility_id ORDER BY id FOR UPDATE;
        SELECT count(*) INTO v_current_count FROM storage_bin
        WHERE facility_id = p_facility_id AND retired_at IS NULL;
        IF v_bin_count < v_current_count THEN
            v_delta := v_current_count - v_bin_count;
            SELECT COALESCE(array_agg(id), ARRAY[]::bigint[]) INTO v_ids FROM (
                SELECT b.id FROM storage_bin b
                WHERE b.facility_id = p_facility_id AND b.retired_at IS NULL
                  AND b.program_id IS NULL
                  AND NOT EXISTS (SELECT 1 FROM bin_assignments a WHERE a.storage_bin_id = b.id AND a.released_at IS NULL)
                ORDER BY b.bin_number DESC NULLS FIRST, b.id DESC LIMIT v_delta
            ) available;
            IF cardinality(v_ids) <> v_delta THEN
                PERFORM bvoa_error(409, 'Cannot reduce capacity: some bins are in use or allocated to a program. Release them first.');
            END IF;
            UPDATE storage_bin SET retired_at = now() WHERE id = ANY(v_ids);
        ELSIF v_bin_count > v_current_count THEN
            v_delta := v_bin_count - v_current_count;
            SELECT COALESCE(array_agg(id), ARRAY[]::bigint[]) INTO v_ids FROM (
                SELECT id FROM storage_bin WHERE facility_id = p_facility_id AND retired_at IS NOT NULL
                ORDER BY bin_number NULLS LAST, id LIMIT v_delta
            ) retired;
            UPDATE storage_bin SET retired_at = NULL WHERE id = ANY(v_ids);
            v_delta := v_delta - cardinality(v_ids);
            SELECT COALESCE(max(bin_number), 0) INTO v_max_number FROM storage_bin WHERE facility_id = p_facility_id;
            INSERT INTO storage_bin (facility_id, bin_number, linens_fresh)
            SELECT p_facility_id, v_max_number + n, TRUE FROM generate_series(1, v_delta) n;
        END IF;
    ELSE
        SELECT count(*) INTO v_bin_count FROM storage_bin WHERE facility_id = p_facility_id AND retired_at IS NULL;
    END IF;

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

CREATE OR REPLACE FUNCTION list_storage_bin_inventory(p_facility_id bigint)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_result jsonb;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'STORAGE_BIN_MANAGE');
    PERFORM bvoa_release_completed_stays(p_facility_id);

    SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', bin.id,
        'binNumber', bin.bin_number,
        'lastUsedDate', bin.last_used_date::text,
        'lastWashedDate', bin.last_washed_date::text,
        'linensFresh', bin.linens_fresh,
        'available', assignment.id IS NULL,
        'programId', bin.program_id,
        'programName', program.display_name
    ) ORDER BY bin.bin_number NULLS LAST, bin.id), '[]'::jsonb)
    INTO v_result
    FROM storage_bin bin
    LEFT JOIN bin_assignments assignment
        ON assignment.storage_bin_id = bin.id AND assignment.released_at IS NULL
    LEFT JOIN shelter_programs program ON program.id = bin.program_id
    WHERE bin.facility_id = p_facility_id AND bin.retired_at IS NULL;

    RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION list_bin_options(p_facility_id bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_staff_id bigint; v_result jsonb;
BEGIN
  v_staff_id := bvoa_require_permission(p_facility_id, 'BIN_ASSIGN');
  PERFORM bvoa_release_completed_stays(p_facility_id);
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', bin.id, 'label', bin.bin_number, 'available', assignment.id IS NULL,
    'linensFresh', bin.linens_fresh, 'lastUsedDate', bin.last_used_date::text,
    'programId', bin.program_id, 'programName', program.display_name, 'programCode', program.code,
    'checkInDeadline', CASE WHEN program.check_in_deadline IS NULL THEN NULL ELSE to_char(program.check_in_deadline, 'HH24:MI') END
  ) ORDER BY (assignment.id IS NOT NULL), bin.bin_number NULLS LAST, bin.id), '[]'::jsonb) INTO v_result
  FROM storage_bin bin LEFT JOIN bin_assignments assignment ON assignment.storage_bin_id = bin.id AND assignment.released_at IS NULL
  LEFT JOIN shelter_programs program ON program.id = bin.program_id WHERE bin.facility_id = p_facility_id AND bin.retired_at IS NULL;
  RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION mark_all_available_storage_bins_clean(p_facility_id bigint)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_count integer;
BEGIN
    PERFORM bvoa_require_permission(p_facility_id, 'STORAGE_BIN_MANAGE');
    UPDATE storage_bin bin
    SET last_washed_date = CURRENT_DATE,
        linens_fresh = TRUE
    WHERE bin.facility_id = p_facility_id
      AND bin.retired_at IS NULL
      AND bin.linens_fresh IS DISTINCT FROM TRUE
      AND NOT EXISTS (
          SELECT 1 FROM bin_assignments assignment
          WHERE assignment.storage_bin_id = bin.id
            AND assignment.released_at IS NULL
      );
    GET DIAGNOSTICS v_count = ROW_COUNT;
    RETURN v_count;
END;
$$;

CREATE OR REPLACE FUNCTION bvoa_set_partner_program_bin_allocation(
    p_facility_id bigint,
    p_program_id bigint,
    p_allocated_bins integer
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_current_count integer;
    v_delta integer;
    v_bin_ids bigint[];
BEGIN
    IF p_allocated_bins IS NULL OR p_allocated_bins < 0 THEN
        PERFORM bvoa_error(400, 'Allocated bins must be zero or greater');
    END IF;

    SELECT count(*) INTO v_current_count
    FROM storage_bin
    WHERE facility_id = p_facility_id AND program_id = p_program_id;

    IF p_allocated_bins > v_current_count THEN
        v_delta := p_allocated_bins - v_current_count;
        SELECT COALESCE(array_agg(available.id), ARRAY[]::bigint[])
        INTO v_bin_ids
        FROM (
            SELECT bin.id
            FROM storage_bin bin
            WHERE bin.facility_id = p_facility_id
              AND bin.retired_at IS NULL
              AND bin.program_id IS NULL
              AND NOT EXISTS (
                  SELECT 1 FROM bin_assignments assignment
                  WHERE assignment.storage_bin_id = bin.id
                    AND assignment.released_at IS NULL
              )
            ORDER BY bin.bin_number NULLS LAST, bin.id
            LIMIT v_delta
            FOR UPDATE OF bin
        ) available;

        IF cardinality(v_bin_ids) < v_delta THEN
            PERFORM bvoa_error(409, 'Not enough unallocated, available storage bins. Add more bins or reduce the requested allocation.');
        END IF;

        UPDATE storage_bin
        SET program_id = p_program_id
        WHERE id = ANY(v_bin_ids);
    ELSIF p_allocated_bins < v_current_count THEN
        v_delta := v_current_count - p_allocated_bins;
        SELECT COALESCE(array_agg(available.id), ARRAY[]::bigint[])
        INTO v_bin_ids
        FROM (
            SELECT bin.id
            FROM storage_bin bin
            WHERE bin.facility_id = p_facility_id
              AND bin.program_id = p_program_id
              AND NOT EXISTS (
                  SELECT 1 FROM bin_assignments assignment
                  WHERE assignment.storage_bin_id = bin.id
                    AND assignment.released_at IS NULL
              )
            ORDER BY bin.bin_number DESC NULLS FIRST, bin.id DESC
            LIMIT v_delta
            FOR UPDATE OF bin
        ) available;

        IF cardinality(v_bin_ids) < v_delta THEN
            PERFORM bvoa_error(409, 'Bins in use cannot be removed from a program allocation.');
        END IF;

        UPDATE storage_bin
        SET program_id = NULL
        WHERE id = ANY(v_bin_ids);
    END IF;

    UPDATE shelter_programs
    SET allocated_bins = p_allocated_bins,
        updated_at = NOW()
    WHERE id = p_program_id AND facility_id = p_facility_id;

    RETURN p_allocated_bins;
END;
$$;

CREATE OR REPLACE FUNCTION assign_storage_bin_program(
    p_facility_id bigint,
    p_storage_bin_id bigint,
    p_program_id bigint
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_current_program_id bigint;
    v_program_allocated_bins integer;
    v_program_assigned_bins integer;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'STORAGE_BIN_MANAGE');

    SELECT program_id INTO v_current_program_id
    FROM storage_bin
    WHERE id = p_storage_bin_id AND facility_id = p_facility_id AND retired_at IS NULL
    FOR UPDATE;

    IF NOT FOUND THEN
        PERFORM bvoa_error(404, 'Storage bin not found at this facility');
    END IF;

    IF v_current_program_id IS NOT DISTINCT FROM p_program_id THEN
        RETURN;
    END IF;

    IF EXISTS (
        SELECT 1 FROM bin_assignments
        WHERE storage_bin_id = p_storage_bin_id AND released_at IS NULL
    ) THEN
        PERFORM bvoa_error(409, 'A bin in use cannot be reallocated to another program');
    END IF;

    IF p_program_id IS NOT NULL THEN
        SELECT allocated_bins INTO v_program_allocated_bins
        FROM shelter_programs
        WHERE id = p_program_id
          AND facility_id = p_facility_id
          AND enabled
        FOR UPDATE;

        IF NOT FOUND THEN
            PERFORM bvoa_error(404, 'Enabled program not found at this facility');
        END IF;

        SELECT count(*) INTO v_program_assigned_bins
        FROM storage_bin
        WHERE facility_id = p_facility_id
          AND program_id = p_program_id;

        IF v_program_assigned_bins >= v_program_allocated_bins THEN
            PERFORM bvoa_error(409, 'This program has no unallocated bin capacity. Increase its allocated bins before assigning another bin.');
        END IF;
    END IF;

    UPDATE storage_bin
    SET program_id = p_program_id
    WHERE id = p_storage_bin_id AND facility_id = p_facility_id;
END;
$$;

CREATE OR REPLACE FUNCTION set_partner_program_bin_allocations(
    p_facility_id bigint,
    p_program_id bigint,
    p_bin_ids bigint[],
    p_allocated_bins integer
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_allocated_bins integer := p_allocated_bins;
    v_unique_ids bigint[];
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'STORAGE_BIN_MANAGE');

    IF p_allocated_bins IS NULL OR p_allocated_bins < 0 THEN
        PERFORM bvoa_error(400, 'Allocated bins must be zero or greater');
    END IF;

    PERFORM 1
    FROM shelter_programs
    WHERE id = p_program_id
      AND facility_id = p_facility_id
      AND enabled
    FOR UPDATE;

    IF NOT FOUND THEN
        PERFORM bvoa_error(404, 'Enabled program not found at this facility');
    END IF;

    SELECT COALESCE(array_agg(DISTINCT bin_id), ARRAY[]::bigint[])
    INTO v_unique_ids
    FROM unnest(COALESCE(p_bin_ids, ARRAY[]::bigint[])) AS bin_id;

    IF cardinality(v_unique_ids) != cardinality(COALESCE(p_bin_ids, ARRAY[]::bigint[]))
       OR cardinality(v_unique_ids) != v_allocated_bins THEN
        PERFORM bvoa_error(400, 'The selected bin count must match the program allocated bin count');
    END IF;

    IF EXISTS (
        SELECT 1
        FROM unnest(v_unique_ids) selected(bin_id)
        LEFT JOIN storage_bin bin
          ON bin.id = selected.bin_id
         AND bin.facility_id = p_facility_id
         AND bin.retired_at IS NULL
        WHERE bin.id IS NULL
    ) THEN
        PERFORM bvoa_error(404, 'One or more storage bins were not found at this facility');
    END IF;

    IF EXISTS (
        SELECT 1
        FROM storage_bin bin
        WHERE bin.facility_id = p_facility_id
          AND bin.program_id = p_program_id
          AND bin.id NOT IN (SELECT unnest(v_unique_ids))
          AND EXISTS (
              SELECT 1 FROM bin_assignments assignment
              WHERE assignment.storage_bin_id = bin.id
                AND assignment.released_at IS NULL
          )
    ) THEN
        PERFORM bvoa_error(409, 'Bins in use cannot be removed from a program allocation');
    END IF;

    IF EXISTS (
        SELECT 1
        FROM unnest(v_unique_ids) selected(bin_id)
        JOIN storage_bin bin ON bin.id = selected.bin_id
        WHERE bin.facility_id = p_facility_id
          AND bin.program_id IS DISTINCT FROM p_program_id
          AND EXISTS (
              SELECT 1 FROM bin_assignments assignment
              WHERE assignment.storage_bin_id = bin.id
                AND assignment.released_at IS NULL
          )
    ) THEN
        PERFORM bvoa_error(409, 'A bin in use cannot be reallocated to another program');
    END IF;

    UPDATE storage_bin
    SET program_id = NULL
    WHERE facility_id = p_facility_id
      AND program_id = p_program_id
      AND id <> ALL(v_unique_ids);

    UPDATE storage_bin
    SET program_id = p_program_id
    WHERE facility_id = p_facility_id
      AND id = ANY(v_unique_ids);

    UPDATE shelter_programs
    SET allocated_bins = v_allocated_bins,
        updated_at = NOW()
    WHERE id = p_program_id
      AND facility_id = p_facility_id;
END;
$$;

CREATE OR REPLACE FUNCTION mark_storage_bin_clean(
    p_facility_id bigint,
    p_storage_bin_id bigint
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_bin_id bigint;
    v_active_count int;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'STORAGE_BIN_MANAGE');

    SELECT id INTO v_bin_id
    FROM storage_bin
    WHERE id = p_storage_bin_id AND facility_id = p_facility_id AND retired_at IS NULL
    FOR UPDATE;

    IF v_bin_id IS NULL THEN
        PERFORM bvoa_error(404, 'Storage bin not found at this facility');
    END IF;

    SELECT COUNT(*) INTO v_active_count
    FROM bin_assignments
    WHERE storage_bin_id = v_bin_id AND released_at IS NULL;

    IF v_active_count > 0 THEN
        PERFORM bvoa_error(409, 'Cannot mark a storage bin clean while it is assigned');
    END IF;

    UPDATE storage_bin
    SET last_washed_date = CURRENT_DATE, linens_fresh = TRUE
    WHERE id = v_bin_id AND facility_id = p_facility_id;
END;
$$;

NOTIFY pgrst, 'reload schema';
