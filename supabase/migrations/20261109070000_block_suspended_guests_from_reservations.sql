-- Enforce suspension eligibility at the reservation write boundary.  Client
-- indicators are informative only; this check makes the rule non-bypassable.
CREATE OR REPLACE FUNCTION create_reservation(
    p_facility_id bigint,
    p_service_date date,
    p_requested_name text,
    p_guest_profile_id bigint DEFAULT NULL,
    p_program_code text DEFAULT NULL,
    p_late_arrival_reason text DEFAULT NULL,
    p_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_requested_name text;
    v_normalized_name text;
    v_program_code text;
    v_late_reason text;
    v_request_id bigint;
    v_reservation_id bigint;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'RESERVATION_CREATE');

    IF p_service_date > bvoa_current_service_date() THEN
        PERFORM bvoa_error(400, 'The Guest List for that date opens at 12:00 PM Eastern that day');
    END IF;

    v_requested_name := trim(p_requested_name);
    IF v_requested_name = '' THEN
        PERFORM bvoa_error(400, 'Requested name is required');
    END IF;

    v_normalized_name := bvoa_normalize_name(v_requested_name);
    v_program_code := COALESCE(NULLIF(trim(COALESCE(p_program_code, '')), ''), 'EMERGENCY_SHELTER');
    v_late_reason := bvoa_normalize_late_arrival_reason(p_late_arrival_reason);

    IF p_guest_profile_id IS NOT NULL THEN
        IF NOT EXISTS (SELECT 1 FROM guests WHERE id = p_guest_profile_id FOR UPDATE) THEN
            PERFORM bvoa_error(404, 'Guest profile not found');
        END IF;
        IF EXISTS (
            SELECT 1 FROM guest_suspensions
            WHERE facility_id = p_facility_id
              AND guest_id = p_guest_profile_id
              AND lifted_at IS NULL
              AND starts_on <= p_service_date
              AND returns_on > p_service_date
        ) THEN
            PERFORM bvoa_error(409, 'This guest is suspended for the selected service date');
        END IF;
        IF EXISTS (
            SELECT 1 FROM reservations
            WHERE facility_id = p_facility_id
              AND service_date = p_service_date
              AND listed_guest_id = p_guest_profile_id
              AND removed_from_list_at IS NULL
        ) THEN
            PERFORM bvoa_error(409, 'This guest is already on the Guest List for that date');
        END IF;
    END IF;

    INSERT INTO reservation_requests
        (facility_id, service_date, requested_name, requested_name_normalized,
         program_code, late_arrival_reason, notes, created_by_staff_user_id)
    VALUES
        (p_facility_id, p_service_date, v_requested_name, v_normalized_name,
         v_program_code, v_late_reason, bvoa_blank_to_null(p_notes), v_staff_id)
    RETURNING id INTO v_request_id;

    INSERT INTO reservations (request_id, facility_id, service_date, listed_guest_id)
    VALUES (v_request_id, p_facility_id, p_service_date, p_guest_profile_id)
    RETURNING id INTO v_reservation_id;

    RETURN jsonb_build_object(
        'reservationId', v_reservation_id,
        'requestId', v_request_id,
        'serviceDate', p_service_date::text,
        'requestedName', v_requested_name,
        'status', 'CALLED_IN'
    );
END;
$$;
