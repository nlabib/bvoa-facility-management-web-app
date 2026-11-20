ALTER TABLE shelter_programs
    ADD COLUMN IF NOT EXISTS check_in_deadline time without time zone;

CREATE OR REPLACE FUNCTION list_shelter_programs(p_facility_id bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_staff_id bigint; v_service_date date := bvoa_current_service_date();
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'RESERVATION_READ');
    RETURN COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'id', program.id, 'code', program.code, 'displayName', program.display_name,
        'description', program.description, 'programType', program.program_type,
        'allocatedBins', (SELECT count(*) FROM storage_bin bin WHERE bin.facility_id = p_facility_id AND bin.program_id = program.id),
        'enrolledParticipants', (SELECT count(*) FROM program_participations participation WHERE participation.facility_id = p_facility_id AND participation.program_id = program.id AND participation.started_on <= v_service_date AND (participation.ended_on IS NULL OR participation.ended_on >= v_service_date)),
        'binsOccupied', (SELECT count(DISTINCT assignment.storage_bin_id) FROM storage_bin bin JOIN bin_assignments assignment ON assignment.storage_bin_id = bin.id AND assignment.released_at IS NULL WHERE bin.facility_id = p_facility_id AND bin.program_id = program.id),
        'noShowExempt', program.no_show_exempt, 'reservedCapacity', program.reserved_capacity,
        'checkInDeadline', CASE WHEN program.check_in_deadline IS NULL THEN NULL ELSE to_char(program.check_in_deadline, 'HH24:MI') END,
        'enabled', program.enabled
    ) ORDER BY program.display_name, program.id) FROM shelter_programs program WHERE program.facility_id = p_facility_id), '[]'::jsonb);
END;
$$;

CREATE FUNCTION create_partner_program(
    p_facility_id bigint, p_code text, p_display_name text, p_description text,
    p_program_type text, p_allocated_bins integer, p_check_in_deadline time without time zone
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_staff_id bigint; v_code text; v_name text; v_type text; v_program shelter_programs%ROWTYPE;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'PROGRAM_MANAGE');
    v_code := bvoa_normalize_program_code(p_code); v_name := bvoa_blank_to_null(p_display_name); v_type := upper(btrim(COALESCE(p_program_type, '')));
    IF v_name IS NULL OR length(v_name) > 255 THEN PERFORM bvoa_error(400, 'Program name is required and must be 255 characters or fewer'); END IF;
    IF v_type NOT IN ('INTERNAL', 'EXTERNAL') THEN PERFORM bvoa_error(400, 'Program type must be INTERNAL or EXTERNAL'); END IF;
    IF p_allocated_bins IS NULL OR p_allocated_bins < 0 THEN PERFORM bvoa_error(400, 'Allocated bins must be zero or greater'); END IF;
    INSERT INTO shelter_programs (facility_id, code, display_name, description, program_type, allocated_bins, check_in_deadline)
    VALUES (p_facility_id, v_code, v_name, COALESCE(p_description, ''), v_type, 0, p_check_in_deadline) RETURNING * INTO v_program;
    PERFORM bvoa_set_partner_program_bin_allocation(p_facility_id, v_program.id, p_allocated_bins);
    RETURN jsonb_build_object('id', v_program.id, 'code', v_program.code, 'displayName', v_program.display_name, 'description', v_program.description, 'programType', v_program.program_type, 'allocatedBins', p_allocated_bins, 'checkInDeadline', CASE WHEN v_program.check_in_deadline IS NULL THEN NULL ELSE to_char(v_program.check_in_deadline, 'HH24:MI') END, 'enabled', v_program.enabled);
END;
$$;

CREATE FUNCTION update_partner_program(
    p_facility_id bigint, p_program_id bigint, p_display_name text, p_description text,
    p_program_type text, p_allocated_bins integer, p_enabled boolean, p_check_in_deadline time without time zone
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_staff_id bigint; v_program shelter_programs%ROWTYPE; v_name text; v_type text;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'PROGRAM_MANAGE');
    SELECT * INTO v_program FROM shelter_programs WHERE id = p_program_id AND facility_id = p_facility_id FOR UPDATE;
    IF NOT FOUND THEN PERFORM bvoa_error(404, 'Program not found at this facility'); END IF;
    v_name := bvoa_blank_to_null(p_display_name); v_type := upper(btrim(COALESCE(p_program_type, '')));
    IF v_name IS NULL OR length(v_name) > 255 THEN PERFORM bvoa_error(400, 'Program name is required and must be 255 characters or fewer'); END IF;
    IF v_type NOT IN ('INTERNAL', 'EXTERNAL') THEN PERFORM bvoa_error(400, 'Program type must be INTERNAL or EXTERNAL'); END IF;
    IF p_allocated_bins IS NULL OR p_allocated_bins < 0 THEN PERFORM bvoa_error(400, 'Allocated bins must be zero or greater'); END IF;
    IF p_allocated_bins < (SELECT count(*) FROM program_participations participation WHERE participation.facility_id = p_facility_id AND participation.program_id = p_program_id AND participation.ended_on IS NULL) THEN PERFORM bvoa_error(409, 'Program allocation cannot be lower than its current active participant count.'); END IF;
    PERFORM bvoa_set_partner_program_bin_allocation(p_facility_id, p_program_id, p_allocated_bins);
    UPDATE shelter_programs SET display_name = v_name, description = COALESCE(p_description, ''), program_type = v_type, enabled = COALESCE(p_enabled, FALSE), check_in_deadline = p_check_in_deadline, updated_at = NOW() WHERE id = p_program_id AND facility_id = p_facility_id RETURNING * INTO v_program;
    RETURN jsonb_build_object('id', v_program.id, 'code', v_program.code, 'displayName', v_program.display_name, 'description', v_program.description, 'programType', v_program.program_type, 'allocatedBins', p_allocated_bins, 'checkInDeadline', CASE WHEN v_program.check_in_deadline IS NULL THEN NULL ELSE to_char(v_program.check_in_deadline, 'HH24:MI') END, 'enabled', v_program.enabled);
END;
$$;

CREATE OR REPLACE FUNCTION bvoa_release_completed_stays(p_facility_id bigint)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_current_service_date date := bvoa_current_service_date(); v_local_time time := (now() AT TIME ZONE 'America/New_York')::time;
BEGIN
    -- Program deadline: release unchecked-in reservations only when the program has an explicit deadline.
    UPDATE bin_assignments assignment SET released_at = NOW(), release_reason = 'PROGRAM_CHECK_IN_DEADLINE'
    FROM reservations reservation JOIN reservation_requests request ON request.id = reservation.request_id JOIN shelter_programs program ON program.facility_id = reservation.facility_id AND program.code = request.program_code
    WHERE assignment.reservation_id = reservation.id AND assignment.released_at IS NULL AND reservation.facility_id = p_facility_id AND reservation.service_date = v_current_service_date AND reservation.status IN ('CALLED_IN', 'BIN_ASSIGNED') AND program.check_in_deadline IS NOT NULL AND v_local_time >= program.check_in_deadline;
    UPDATE reservations reservation SET status = 'NO_SHOW', cancelled_or_released_at = NOW(), room_id = NULL, bin_selection_made_at = NULL
    FROM reservation_requests request JOIN shelter_programs program ON program.facility_id = p_facility_id AND program.code = request.program_code
    WHERE request.id = reservation.request_id AND reservation.facility_id = p_facility_id AND reservation.service_date = v_current_service_date AND reservation.status IN ('CALLED_IN', 'BIN_ASSIGNED') AND program.check_in_deadline IS NOT NULL AND v_local_time >= program.check_in_deadline;

    UPDATE reservations reservation SET bin_selection_made_at = NULL
    WHERE reservation.facility_id = p_facility_id AND reservation.service_date < v_current_service_date AND reservation.status IN ('CHECKED_IN', 'OVERFLOW') AND EXISTS (SELECT 1 FROM bin_assignments assignment WHERE assignment.reservation_id = reservation.id AND assignment.released_at IS NULL);
    UPDATE storage_bin SET linens_fresh = FALSE WHERE id IN (SELECT assignment.storage_bin_id FROM bin_assignments assignment JOIN reservations reservation ON reservation.id = assignment.reservation_id WHERE reservation.facility_id = p_facility_id AND reservation.service_date < v_current_service_date AND reservation.status IN ('CHECKED_IN', 'OVERFLOW') AND assignment.released_at IS NULL);
    UPDATE bin_assignments assignment SET released_at = NOW(), release_reason = 'OVERNIGHT_COMPLETED' FROM reservations reservation WHERE reservation.id = assignment.reservation_id AND reservation.facility_id = p_facility_id AND reservation.service_date < v_current_service_date AND reservation.status IN ('CHECKED_IN', 'OVERFLOW') AND assignment.released_at IS NULL;
END;
$$;

REVOKE EXECUTE ON FUNCTION create_partner_program(bigint, text, text, text, text, integer, time) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION update_partner_program(bigint, bigint, text, text, text, integer, boolean, time) FROM PUBLIC;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN GRANT EXECUTE ON FUNCTION create_partner_program(bigint, text, text, text, text, integer, time) TO authenticated; GRANT EXECUTE ON FUNCTION update_partner_program(bigint, bigint, text, text, text, integer, boolean, time) TO authenticated; END IF; END; $$;
NOTIFY pgrst, 'reload schema';
