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

REVOKE EXECUTE ON FUNCTION mark_all_available_storage_bins_clean(bigint) FROM PUBLIC;
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        GRANT EXECUTE ON FUNCTION mark_all_available_storage_bins_clean(bigint) TO authenticated;
    END IF;
END;
$$;
