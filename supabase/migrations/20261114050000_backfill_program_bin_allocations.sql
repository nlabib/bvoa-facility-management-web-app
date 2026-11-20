DO $$
DECLARE
    v_program record;
    v_allocated integer;
    v_available integer;
    v_target integer;
BEGIN
    FOR v_program IN
        SELECT id, facility_id, allocated_bins
        FROM shelter_programs
        ORDER BY facility_id, id
    LOOP
        SELECT count(*) INTO v_allocated
        FROM storage_bin
        WHERE facility_id = v_program.facility_id
          AND program_id = v_program.id;

        SELECT count(*) INTO v_available
        FROM storage_bin bin
        WHERE bin.facility_id = v_program.facility_id
          AND bin.program_id IS NULL
          AND NOT EXISTS (
              SELECT 1 FROM bin_assignments assignment
              WHERE assignment.storage_bin_id = bin.id
                AND assignment.released_at IS NULL
          );

        v_target := GREATEST(
            v_allocated,
            LEAST(v_program.allocated_bins, v_allocated + v_available)
        );

        PERFORM bvoa_set_partner_program_bin_allocation(
            v_program.facility_id, v_program.id, v_target
        );
    END LOOP;
END;
$$;
