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

REVOKE EXECUTE ON FUNCTION set_partner_program_bin_allocations(bigint, bigint, bigint[], integer) FROM PUBLIC;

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
            'enabled', program.enabled,
            'allocatedBins', program.allocated_bins
        ) ORDER BY program.display_name, program.id)
        FROM shelter_programs program
        WHERE program.facility_id = p_facility_id
    ), '[]'::jsonb);
END;
$$;

REVOKE EXECUTE ON FUNCTION list_bin_program_options(bigint) FROM PUBLIC;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        REVOKE EXECUTE ON FUNCTION set_partner_program_bin_allocations(bigint, bigint, bigint[], integer) FROM anon;
        REVOKE EXECUTE ON FUNCTION list_bin_program_options(bigint) FROM anon;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        GRANT EXECUTE ON FUNCTION set_partner_program_bin_allocations(bigint, bigint, bigint[], integer) TO authenticated;
        GRANT EXECUTE ON FUNCTION list_bin_program_options(bigint) TO authenticated;
    END IF;
END;
$$;

NOTIFY pgrst, 'reload schema';
