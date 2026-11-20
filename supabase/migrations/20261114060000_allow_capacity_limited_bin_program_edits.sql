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
    WHERE id = p_storage_bin_id AND facility_id = p_facility_id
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

REVOKE EXECUTE ON FUNCTION assign_storage_bin_program(bigint, bigint, bigint) FROM PUBLIC;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        REVOKE EXECUTE ON FUNCTION assign_storage_bin_program(bigint, bigint, bigint) FROM anon;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        GRANT EXECUTE ON FUNCTION assign_storage_bin_program(bigint, bigint, bigint) TO authenticated;
    END IF;
END;
$$;

NOTIFY pgrst, 'reload schema';
