CREATE OR REPLACE FUNCTION list_bin_options(p_facility_id bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_staff_id bigint; v_result jsonb;
BEGIN
  v_staff_id := bvoa_require_permission(p_facility_id, 'BIN_ASSIGN');
  PERFORM bvoa_release_completed_stays(p_facility_id);
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', bin.id, 'label', bin.bin_number, 'available', assignment.id IS NULL,
    'programId', bin.program_id, 'programName', program.display_name, 'programCode', program.code,
    'checkInDeadline', CASE WHEN program.check_in_deadline IS NULL THEN NULL ELSE to_char(program.check_in_deadline, 'HH24:MI') END
  ) ORDER BY (assignment.id IS NOT NULL), bin.bin_number NULLS LAST, bin.id), '[]'::jsonb) INTO v_result
  FROM storage_bin bin LEFT JOIN bin_assignments assignment ON assignment.storage_bin_id = bin.id AND assignment.released_at IS NULL
  LEFT JOIN shelter_programs program ON program.id = bin.program_id WHERE bin.facility_id = p_facility_id;
  RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION bvoa_enforce_program_bin_reservation()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_program_code text; v_deadline time; v_reservation_program_code text; v_service_date date;
BEGIN
  SELECT program.code, program.check_in_deadline INTO v_program_code, v_deadline FROM storage_bin bin LEFT JOIN shelter_programs program ON program.id = bin.program_id WHERE bin.id = NEW.storage_bin_id;
  IF v_program_code IS NULL THEN RETURN NEW; END IF;
  SELECT request.program_code, reservation.service_date INTO v_reservation_program_code, v_service_date FROM reservations reservation JOIN reservation_requests request ON request.id = reservation.request_id WHERE reservation.id = NEW.reservation_id;
  IF v_reservation_program_code = v_program_code THEN RETURN NEW; END IF;
  IF v_deadline IS NULL OR v_service_date <> bvoa_current_service_date() OR (now() AT TIME ZONE 'America/New_York')::time < v_deadline THEN
    PERFORM bvoa_error(409, 'This bin is reserved for its program until the check-in deadline');
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_program_bin_reservation ON bin_assignments;
CREATE TRIGGER enforce_program_bin_reservation BEFORE INSERT OR UPDATE OF storage_bin_id ON bin_assignments FOR EACH ROW EXECUTE FUNCTION bvoa_enforce_program_bin_reservation();
NOTIFY pgrst, 'reload schema';
