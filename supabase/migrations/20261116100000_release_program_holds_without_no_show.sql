-- A program deadline releases only the held resources; it does not change the
-- guest's stay status. Staff may still check the guest in without that hold.
CREATE OR REPLACE FUNCTION bvoa_release_completed_stays(p_facility_id bigint)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_current_service_date date := bvoa_current_service_date(); v_local_time time := (now() AT TIME ZONE 'America/New_York')::time;
BEGIN
    UPDATE bin_assignments assignment SET released_at = NOW(), release_reason = 'PROGRAM_CHECK_IN_DEADLINE'
    FROM reservations reservation JOIN reservation_requests request ON request.id = reservation.request_id JOIN shelter_programs program ON program.facility_id = reservation.facility_id AND program.code = request.program_code
    WHERE assignment.reservation_id = reservation.id AND assignment.released_at IS NULL AND reservation.facility_id = p_facility_id AND reservation.service_date = v_current_service_date AND reservation.status IN ('CALLED_IN', 'BIN_ASSIGNED') AND program.check_in_deadline IS NOT NULL AND v_local_time >= program.check_in_deadline;
    UPDATE reservations reservation SET room_id = NULL, bin_selection_made_at = NULL
    FROM reservation_requests request JOIN shelter_programs program ON program.facility_id = p_facility_id AND program.code = request.program_code
    WHERE request.id = reservation.request_id AND reservation.facility_id = p_facility_id AND reservation.service_date = v_current_service_date AND reservation.status IN ('CALLED_IN', 'BIN_ASSIGNED') AND program.check_in_deadline IS NOT NULL AND v_local_time >= program.check_in_deadline;

    UPDATE reservations reservation SET bin_selection_made_at = NULL WHERE reservation.facility_id = p_facility_id AND reservation.service_date < v_current_service_date AND reservation.status IN ('CHECKED_IN', 'OVERFLOW') AND EXISTS (SELECT 1 FROM bin_assignments assignment WHERE assignment.reservation_id = reservation.id AND assignment.released_at IS NULL);
    UPDATE storage_bin SET linens_fresh = FALSE WHERE id IN (SELECT assignment.storage_bin_id FROM bin_assignments assignment JOIN reservations reservation ON reservation.id = assignment.reservation_id WHERE reservation.facility_id = p_facility_id AND reservation.service_date < v_current_service_date AND reservation.status IN ('CHECKED_IN', 'OVERFLOW') AND assignment.released_at IS NULL);
    UPDATE bin_assignments assignment SET released_at = NOW(), release_reason = 'OVERNIGHT_COMPLETED' FROM reservations reservation WHERE reservation.id = assignment.reservation_id AND reservation.facility_id = p_facility_id AND reservation.service_date < v_current_service_date AND reservation.status IN ('CHECKED_IN', 'OVERFLOW') AND assignment.released_at IS NULL;
END;
$$;
NOTIFY pgrst, 'reload schema';
