-- Save program details and selected bins together, including for inactive programs.
CREATE OR REPLACE FUNCTION save_partner_program_with_bins(
    p_facility_id bigint,
    p_program_id bigint,
    p_display_name text,
    p_description text,
    p_program_type text,
    p_allocated_bins integer,
    p_enabled boolean,
    p_check_in_deadline time without time zone,
    p_bin_ids bigint[]
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'PROGRAM_MANAGE');
    -- The allocation function requires an enabled program. This temporary state
    -- is visible only within this transaction and is rolled back on any error.
    UPDATE shelter_programs
    SET enabled = true
    WHERE id = p_program_id AND facility_id = p_facility_id;

    IF NOT FOUND THEN
        PERFORM bvoa_error(404, 'Program not found at this facility');
    END IF;

    PERFORM set_partner_program_bin_allocations(
        p_facility_id, p_program_id, p_bin_ids, p_allocated_bins
    );
    RETURN update_partner_program(
        p_facility_id, p_program_id, p_display_name, p_description,
        p_program_type, p_allocated_bins, p_enabled, p_check_in_deadline
    );
END;
$$;

REVOKE EXECUTE ON FUNCTION save_partner_program_with_bins(bigint, bigint, text, text, text, integer, boolean, time, bigint[]) FROM PUBLIC;
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        GRANT EXECUTE ON FUNCTION save_partner_program_with_bins(bigint, bigint, text, text, text, integer, boolean, time, bigint[]) TO authenticated;
    END IF;
END;
$$;
NOTIFY pgrst, 'reload schema';
