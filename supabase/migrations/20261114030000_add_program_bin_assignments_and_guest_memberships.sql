ALTER TABLE storage_bin
    ADD COLUMN IF NOT EXISTS program_id bigint;

ALTER TABLE storage_bin
    DROP CONSTRAINT IF EXISTS fk_storage_bin_program_facility,
    ADD CONSTRAINT fk_storage_bin_program_facility
        FOREIGN KEY (program_id, facility_id)
        REFERENCES shelter_programs (id, facility_id),
    DROP CONSTRAINT IF EXISTS chk_storage_bin_program_requires_facility,
    ADD CONSTRAINT chk_storage_bin_program_requires_facility
        CHECK (program_id IS NULL OR facility_id IS NOT NULL);

UPDATE permissions
SET description = 'Manage storage-bin inventory, program allocations, and cleaning status'
WHERE code = 'STORAGE_BIN_MANAGE';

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
            'allocatedBins', (
                SELECT count(*)
                FROM storage_bin bin
                WHERE bin.facility_id = p_facility_id
                  AND bin.program_id = program.id
            ),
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
                FROM storage_bin bin
                JOIN bin_assignments assignment
                    ON assignment.storage_bin_id = bin.id
                   AND assignment.released_at IS NULL
                WHERE bin.facility_id = p_facility_id
                  AND bin.program_id = program.id
            ),
            'noShowExempt', program.no_show_exempt,
            'reservedCapacity', program.reserved_capacity,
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
        'allocatedBins', (
            SELECT count(*) FROM storage_bin bin
            WHERE bin.facility_id = p_facility_id AND bin.program_id = v_program.id
        ),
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
        SELECT 1 FROM storage_bin
        WHERE facility_id = p_facility_id AND program_id = p_program_id
    ) THEN
        PERFORM bvoa_error(409, 'Program cannot be deleted while storage bins are allocated to it');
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

CREATE OR REPLACE FUNCTION list_bin_options(p_facility_id bigint)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_result jsonb;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'BIN_ASSIGN');
    PERFORM bvoa_release_completed_stays(p_facility_id);

    SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', bin.id,
        'label', bin.bin_number,
        'available', assignment.id IS NULL,
        'programId', bin.program_id,
        'programName', program.display_name
    ) ORDER BY (assignment.id IS NOT NULL), bin.bin_number NULLS LAST, bin.id), '[]'::jsonb)
    INTO v_result
    FROM storage_bin bin
    LEFT JOIN bin_assignments assignment
        ON assignment.storage_bin_id = bin.id AND assignment.released_at IS NULL
    LEFT JOIN shelter_programs program ON program.id = bin.program_id
    WHERE bin.facility_id = p_facility_id;

    RETURN v_result;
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
    WHERE bin.facility_id = p_facility_id;

    RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION list_bin_program_options(p_facility_id bigint)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'STORAGE_BIN_MANAGE');
    RETURN COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
            'id', program.id,
            'displayName', program.display_name,
            'enabled', program.enabled
        ) ORDER BY program.display_name, program.id)
        FROM shelter_programs program
        WHERE program.facility_id = p_facility_id
    ), '[]'::jsonb);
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
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'STORAGE_BIN_MANAGE');

    SELECT program_id INTO v_current_program_id
    FROM storage_bin
    WHERE id = p_storage_bin_id AND facility_id = p_facility_id
    FOR UPDATE;

    IF NOT FOUND THEN
        PERFORM bvoa_error(404, 'Storage bin not found at this facility');
    END IF;

    IF p_program_id IS NOT NULL AND NOT EXISTS (
        SELECT 1
        FROM shelter_programs
        WHERE id = p_program_id AND facility_id = p_facility_id AND enabled
    ) THEN
        PERFORM bvoa_error(404, 'Enabled program not found at this facility');
    END IF;

    IF v_current_program_id IS DISTINCT FROM p_program_id
       AND EXISTS (
           SELECT 1 FROM bin_assignments
           WHERE storage_bin_id = p_storage_bin_id AND released_at IS NULL
       ) THEN
        PERFORM bvoa_error(409, 'A bin in use cannot be reallocated to another program');
    END IF;

    UPDATE storage_bin
    SET program_id = p_program_id
    WHERE id = p_storage_bin_id AND facility_id = p_facility_id;
END;
$$;

CREATE OR REPLACE FUNCTION list_guest_program_participations(
    p_facility_id bigint,
    p_guest_id bigint
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'GUEST_READ');
    IF NOT EXISTS (
        SELECT 1 FROM guests
        WHERE id = p_guest_id AND merged_into_guest_id IS NULL
    ) THEN
        PERFORM bvoa_error(404, 'Active guest profile not found');
    END IF;

    RETURN COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
            'id', participation.id,
            'programId', program.id,
            'programName', program.display_name,
            'programType', program.program_type,
            'guestId', participation.guest_id,
            'startedOn', participation.started_on,
            'endedOn', participation.ended_on,
            'active', participation.started_on <= bvoa_current_service_date()
                AND (participation.ended_on IS NULL OR participation.ended_on >= bvoa_current_service_date())
        ) ORDER BY participation.started_on DESC, program.display_name, participation.id)
        FROM program_participations participation
        JOIN shelter_programs program ON program.id = participation.program_id
        WHERE participation.facility_id = p_facility_id
          AND participation.guest_id = p_guest_id
    ), '[]'::jsonb);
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
            'displayName', program.display_name
        ) ORDER BY program.display_name, program.id)
        FROM shelter_programs program
        WHERE program.facility_id = p_facility_id AND program.enabled
    ), '[]'::jsonb);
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
        'canManagePrograms', bvoa_has_permission(p_facility_id, 'PROGRAM_MANAGE'),
        'canManageProgramParticipation', bvoa_has_permission(p_facility_id, 'PROGRAM_PARTICIPATION_MANAGE'),
        'canManageStorageBins', bvoa_has_permission(p_facility_id, 'STORAGE_BIN_MANAGE')
    );
END;
$$;

REVOKE EXECUTE ON FUNCTION list_bin_program_options(bigint) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION assign_storage_bin_program(bigint, bigint, bigint) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION list_guest_program_participations(bigint, bigint) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION list_guest_program_options(bigint) FROM PUBLIC;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        REVOKE EXECUTE ON FUNCTION list_bin_program_options(bigint) FROM anon;
        REVOKE EXECUTE ON FUNCTION assign_storage_bin_program(bigint, bigint, bigint) FROM anon;
        REVOKE EXECUTE ON FUNCTION list_guest_program_participations(bigint, bigint) FROM anon;
        REVOKE EXECUTE ON FUNCTION list_guest_program_options(bigint) FROM anon;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        GRANT EXECUTE ON FUNCTION list_bin_program_options(bigint) TO authenticated;
        GRANT EXECUTE ON FUNCTION assign_storage_bin_program(bigint, bigint, bigint) TO authenticated;
        GRANT EXECUTE ON FUNCTION list_guest_program_participations(bigint, bigint) TO authenticated;
        GRANT EXECUTE ON FUNCTION list_guest_program_options(bigint) TO authenticated;
    END IF;
END;
$$;

NOTIFY pgrst, 'reload schema';
