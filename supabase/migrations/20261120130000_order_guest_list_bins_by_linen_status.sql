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
  LEFT JOIN shelter_programs program ON program.id = bin.program_id WHERE bin.facility_id = p_facility_id;
  RETURN v_result;
END;
$$;

NOTIFY pgrst, 'reload schema';
