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

REVOKE EXECUTE ON FUNCTION bvoa_set_partner_program_bin_allocation(bigint, bigint, integer) FROM PUBLIC;

CREATE OR REPLACE FUNCTION update_partner_program(
    p_facility_id bigint,
    p_program_id bigint,
    p_display_name text,
    p_description text,
    p_program_type text,
    p_allocated_bins integer,
    p_enabled boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_program shelter_programs%ROWTYPE;
    v_name text;
    v_type text;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'PROGRAM_MANAGE');

    SELECT * INTO v_program
    FROM shelter_programs
    WHERE id = p_program_id AND facility_id = p_facility_id
    FOR UPDATE;

    IF NOT FOUND THEN
        PERFORM bvoa_error(404, 'Program not found at this facility');
    END IF;

    v_name := bvoa_blank_to_null(p_display_name);
    IF v_name IS NULL OR length(v_name) > 255 THEN
        PERFORM bvoa_error(400, 'Program name is required and must be 255 characters or fewer');
    END IF;

    v_type := upper(btrim(COALESCE(p_program_type, '')));
    IF v_type NOT IN ('INTERNAL', 'EXTERNAL') THEN
        PERFORM bvoa_error(400, 'Program type must be INTERNAL or EXTERNAL');
    END IF;
    IF p_allocated_bins IS NULL OR p_allocated_bins < 0 THEN
        PERFORM bvoa_error(400, 'Allocated bins must be zero or greater');
    END IF;

    IF p_allocated_bins < (
        SELECT count(*) FROM program_participations participation
        WHERE participation.facility_id = p_facility_id
          AND participation.program_id = p_program_id
          AND participation.ended_on IS NULL
    ) THEN
        PERFORM bvoa_error(409, 'Program allocation cannot be lower than its current active participant count.');
    END IF;

    PERFORM bvoa_set_partner_program_bin_allocation(
        p_facility_id, p_program_id, p_allocated_bins
    );

    UPDATE shelter_programs
    SET display_name = v_name,
        description = COALESCE(p_description, ''),
        program_type = v_type,
        enabled = COALESCE(p_enabled, FALSE),
        updated_at = NOW()
    WHERE id = p_program_id AND facility_id = p_facility_id
    RETURNING * INTO v_program;

    RETURN jsonb_build_object(
        'id', v_program.id,
        'code', v_program.code,
        'displayName', v_program.display_name,
        'description', v_program.description,
        'programType', v_program.program_type,
        'allocatedBins', p_allocated_bins,
        'enrolledParticipants', 0,
        'binsOccupied', 0,
        'enabled', v_program.enabled
    );
END;
$$;

CREATE OR REPLACE FUNCTION create_partner_program(
    p_facility_id bigint,
    p_code text,
    p_display_name text,
    p_description text DEFAULT '',
    p_program_type text DEFAULT 'INTERNAL',
    p_allocated_bins integer DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_code text;
    v_name text;
    v_type text;
    v_program shelter_programs%ROWTYPE;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'PROGRAM_MANAGE');
    v_code := bvoa_normalize_program_code(p_code);
    v_name := bvoa_blank_to_null(p_display_name);
    v_type := upper(btrim(COALESCE(p_program_type, '')));

    IF v_name IS NULL OR length(v_name) > 255 THEN
        PERFORM bvoa_error(400, 'Program name is required and must be 255 characters or fewer');
    END IF;
    IF v_type NOT IN ('INTERNAL', 'EXTERNAL') THEN
        PERFORM bvoa_error(400, 'Program type must be INTERNAL or EXTERNAL');
    END IF;
    IF p_allocated_bins IS NULL OR p_allocated_bins < 0 THEN
        PERFORM bvoa_error(400, 'Allocated bins must be zero or greater');
    END IF;

    INSERT INTO shelter_programs (
        facility_id, code, display_name, description, program_type, allocated_bins
    ) VALUES (
        p_facility_id, v_code, v_name, COALESCE(p_description, ''), v_type, 0
    )
    RETURNING * INTO v_program;

    PERFORM bvoa_set_partner_program_bin_allocation(
        p_facility_id, v_program.id, p_allocated_bins
    );

    RETURN jsonb_build_object(
        'id', v_program.id,
        'code', v_program.code,
        'displayName', v_program.display_name,
        'description', v_program.description,
        'programType', v_program.program_type,
        'allocatedBins', p_allocated_bins,
        'enrolledParticipants', 0,
        'binsOccupied', 0,
        'enabled', v_program.enabled
    );
END;
$$;

CREATE OR REPLACE FUNCTION record_program_participation(
    p_facility_id bigint,
    p_program_id bigint,
    p_guest_id bigint,
    p_started_on date DEFAULT CURRENT_DATE
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_program shelter_programs%ROWTYPE;
    v_participation program_participations%ROWTYPE;
    v_enrolled_count integer;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'PROGRAM_PARTICIPATION_MANAGE');
    IF p_started_on IS NULL THEN
        PERFORM bvoa_error(400, 'Participation start date is required');
    END IF;

    SELECT * INTO v_program
    FROM shelter_programs
    WHERE id = p_program_id AND facility_id = p_facility_id AND enabled
    FOR UPDATE;

    IF NOT FOUND THEN
        PERFORM bvoa_error(404, 'Enabled program not found at this facility');
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM guests
        WHERE id = p_guest_id AND merged_into_guest_id IS NULL
    ) THEN
        PERFORM bvoa_error(404, 'Active guest profile not found');
    END IF;
    IF EXISTS (
        SELECT 1 FROM program_participations
        WHERE program_id = p_program_id AND guest_id = p_guest_id AND ended_on IS NULL
    ) THEN
        PERFORM bvoa_error(409, 'Guest is already an active participant in this program');
    END IF;

    SELECT count(*) INTO v_enrolled_count
    FROM program_participations
    WHERE facility_id = p_facility_id
      AND program_id = p_program_id
      AND ended_on IS NULL;

    IF v_enrolled_count >= v_program.allocated_bins THEN
        PERFORM bvoa_error(409, 'All allocated bins for this program are in use. Allocate more bins before adding another participant.');
    END IF;

    INSERT INTO program_participations (
        facility_id, program_id, guest_id, started_on, recorded_by_staff_user_id
    ) VALUES (
        p_facility_id, p_program_id, p_guest_id, p_started_on, v_staff_id
    ) RETURNING * INTO v_participation;

    RETURN jsonb_build_object(
        'id', v_participation.id,
        'programId', v_participation.program_id,
        'guestId', v_participation.guest_id,
        'startedOn', v_participation.started_on,
        'endedOn', v_participation.ended_on
    );
END;
$$;

CREATE OR REPLACE FUNCTION list_guest_program_options(p_facility_id bigint)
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
        SELECT jsonb_agg(jsonb_build_object(
            'id', program.id,
            'displayName', program.display_name,
            'allocatedBins', (
                SELECT count(*) FROM storage_bin bin
                WHERE bin.facility_id = p_facility_id AND bin.program_id = program.id
            ),
            'enrolledParticipants', (
                SELECT count(*) FROM program_participations participation
                WHERE participation.facility_id = p_facility_id
                  AND participation.program_id = program.id
                  AND participation.ended_on IS NULL
            )
        ) ORDER BY program.display_name, program.id)
        FROM shelter_programs program
        WHERE program.facility_id = p_facility_id AND program.enabled
    ), '[]'::jsonb);
END;
$$;

REVOKE EXECUTE ON FUNCTION update_partner_program(bigint, bigint, text, text, text, integer, boolean) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION create_partner_program(bigint, text, text, text, text, integer) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION record_program_participation(bigint, bigint, bigint, date) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION list_guest_program_options(bigint) FROM PUBLIC;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        REVOKE EXECUTE ON FUNCTION update_partner_program(bigint, bigint, text, text, text, integer, boolean) FROM anon;
        REVOKE EXECUTE ON FUNCTION create_partner_program(bigint, text, text, text, text, integer) FROM anon;
        REVOKE EXECUTE ON FUNCTION record_program_participation(bigint, bigint, bigint, date) FROM anon;
        REVOKE EXECUTE ON FUNCTION list_guest_program_options(bigint) FROM anon;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        REVOKE EXECUTE ON FUNCTION assign_storage_bin_program(bigint, bigint, bigint) FROM authenticated;
        GRANT EXECUTE ON FUNCTION update_partner_program(bigint, bigint, text, text, text, integer, boolean) TO authenticated;
        GRANT EXECUTE ON FUNCTION create_partner_program(bigint, text, text, text, text, integer) TO authenticated;
        GRANT EXECUTE ON FUNCTION record_program_participation(bigint, bigint, bigint, date) TO authenticated;
        GRANT EXECUTE ON FUNCTION list_guest_program_options(bigint) TO authenticated;
    END IF;
END;
$$;

NOTIFY pgrst, 'reload schema';
