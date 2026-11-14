ALTER TABLE shelter_programs
    ADD COLUMN IF NOT EXISTS program_type text NOT NULL DEFAULT 'INTERNAL',
    ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS allocated_bins integer NOT NULL DEFAULT 0;

ALTER TABLE shelter_programs
    DROP CONSTRAINT IF EXISTS chk_shelter_program_type,
    ADD CONSTRAINT chk_shelter_program_type
        CHECK (program_type IN ('INTERNAL', 'EXTERNAL')),
    DROP CONSTRAINT IF EXISTS chk_shelter_program_allocated_bins,
    ADD CONSTRAINT chk_shelter_program_allocated_bins
        CHECK (allocated_bins >= 0);

CREATE OR REPLACE FUNCTION list_shelter_programs(p_facility_id bigint)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_service_date date := bvoa_current_service_date();
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'RESERVATION_READ');

    RETURN COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
            'id', program.id,
            'code', program.code,
            'displayName', program.display_name,
            'description', program.description,
            'programType', program.program_type,
            'allocatedBins', program.allocated_bins,
            'enrolledParticipants', (
                SELECT count(*)
                FROM program_participations participation
                WHERE participation.facility_id = p_facility_id
                  AND participation.program_id = program.id
                  AND participation.started_on <= v_service_date
                  AND (participation.ended_on IS NULL OR participation.ended_on >= v_service_date)
            ),
            'binsOccupied', (
                SELECT count(DISTINCT assignment.storage_bin_id)
                FROM reservations reservation
                JOIN reservation_requests request ON request.id = reservation.request_id
                JOIN bin_assignments assignment
                    ON assignment.reservation_id = reservation.id
                   AND assignment.released_at IS NULL
                WHERE reservation.facility_id = p_facility_id
                  AND request.program_code = program.code
                  AND reservation.service_date = v_service_date
                  AND reservation.status IN ('CHECKED_IN', 'OVERFLOW')
            ),
            'enabled', program.enabled
        ) ORDER BY program.display_name, program.id)
        FROM shelter_programs program
        WHERE program.facility_id = p_facility_id
    ), '[]'::jsonb);
END;
$$;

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

    UPDATE shelter_programs
    SET display_name = v_name,
        description = COALESCE(p_description, ''),
        program_type = v_type,
        allocated_bins = p_allocated_bins,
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
        'allocatedBins', v_program.allocated_bins,
        'enrolledParticipants', 0,
        'binsOccupied', 0,
        'enabled', v_program.enabled
    );
END;
$$;

CREATE OR REPLACE FUNCTION delete_partner_program(
    p_facility_id bigint,
    p_program_id bigint
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_program shelter_programs%ROWTYPE;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'PROGRAM_MANAGE');

    SELECT * INTO v_program
    FROM shelter_programs
    WHERE id = p_program_id AND facility_id = p_facility_id
    FOR UPDATE;

    IF NOT FOUND THEN
        PERFORM bvoa_error(404, 'Program not found at this facility');
    END IF;

    IF EXISTS (
        SELECT 1 FROM program_participations
        WHERE facility_id = p_facility_id AND program_id = p_program_id
    ) OR EXISTS (
        SELECT 1
        FROM reservation_requests request
        JOIN reservations reservation ON reservation.request_id = request.id
        WHERE request.facility_id = p_facility_id
          AND request.program_code = v_program.code
    ) THEN
        PERFORM bvoa_error(409, 'Program cannot be deleted while participants or guest-list history reference it');
    END IF;

    DELETE FROM shelter_programs
    WHERE id = p_program_id AND facility_id = p_facility_id;
END;
$$;

CREATE OR REPLACE FUNCTION get_admin_access(p_facility_id bigint)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    PERFORM bvoa_current_staff_id();

    RETURN jsonb_build_object(
        'canConfigureFacility', bvoa_has_permission(p_facility_id, 'FACILITY_CONFIGURE'),
        'canManageStaff', bvoa_has_permission(p_facility_id, 'STAFF_ROLE_MANAGE'),
        'canManagePrograms', bvoa_has_permission(p_facility_id, 'PROGRAM_MANAGE')
    );
END;
$$;

REVOKE EXECUTE ON FUNCTION update_partner_program(bigint, bigint, text, text, text, integer, boolean) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION delete_partner_program(bigint, bigint) FROM PUBLIC;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        REVOKE EXECUTE ON FUNCTION update_partner_program(bigint, bigint, text, text, text, integer, boolean) FROM anon;
        REVOKE EXECUTE ON FUNCTION delete_partner_program(bigint, bigint) FROM anon;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        GRANT EXECUTE ON FUNCTION update_partner_program(bigint, bigint, text, text, text, integer, boolean) TO authenticated;
        GRANT EXECUTE ON FUNCTION delete_partner_program(bigint, bigint) TO authenticated;
    END IF;
END;
$$;

NOTIFY pgrst, 'reload schema';
