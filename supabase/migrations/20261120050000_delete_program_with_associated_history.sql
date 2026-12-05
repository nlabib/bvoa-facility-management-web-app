-- Program deletion is intentionally destructive only after the UI's explicit
-- Yes confirmation. Remove the program-owned history in dependency order.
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
    v_program shelter_programs%ROWTYPE;
BEGIN
    PERFORM bvoa_require_permission(p_facility_id, 'PROGRAM_MANAGE');

    SELECT * INTO v_program
    FROM shelter_programs
    WHERE id = p_program_id AND facility_id = p_facility_id
    FOR UPDATE;
    IF NOT FOUND THEN
        PERFORM bvoa_error(404, 'Program not found at this facility');
    END IF;

    -- Release program-only bin allocations; physical bins and their separate
    -- assignment history remain intact.
    UPDATE storage_bin
    SET program_id = NULL
    WHERE facility_id = p_facility_id AND program_id = p_program_id;

    DELETE FROM program_participations
    WHERE facility_id = p_facility_id AND program_id = p_program_id;

    DELETE FROM check_in_confirmations confirmation
    USING reservations reservation
    JOIN reservation_requests request ON request.id = reservation.request_id
    WHERE confirmation.reservation_id = reservation.id
      AND request.facility_id = p_facility_id
      AND request.program_code = v_program.code;

    DELETE FROM bin_assignments assignment
    USING reservations reservation
    JOIN reservation_requests request ON request.id = reservation.request_id
    WHERE assignment.reservation_id = reservation.id
      AND request.facility_id = p_facility_id
      AND request.program_code = v_program.code;

    DELETE FROM reservations reservation
    USING reservation_requests request
    WHERE reservation.request_id = request.id
      AND request.facility_id = p_facility_id
      AND request.program_code = v_program.code;

    DELETE FROM reservation_requests
    WHERE facility_id = p_facility_id AND program_code = v_program.code;

    DELETE FROM shelter_programs
    WHERE id = p_program_id AND facility_id = p_facility_id;
END;
$$;
