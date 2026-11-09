ALTER TABLE reservations
    ADD COLUMN room_id BIGINT REFERENCES room(id);

CREATE INDEX idx_reservations_room_stays
    ON reservations (facility_id, service_date, room_id)
    WHERE room_id IS NOT NULL;

CREATE OR REPLACE FUNCTION get_room_details(
    p_facility_id bigint,
    p_room_id bigint
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_room room%ROWTYPE;
    v_service_date date := bvoa_current_service_date();
    v_guests jsonb;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'GUEST_READ');

    SELECT * INTO v_room
    FROM room
    WHERE id = p_room_id AND facility_id = p_facility_id;

    IF NOT FOUND THEN
        PERFORM bvoa_error(404, 'Room not found at this facility');
    END IF;

    SELECT COALESCE(
        jsonb_agg(
            jsonb_build_object(
                'reservationId', r.id,
                'guestId', g.id,
                'name', g.name,
                'gender', g.gender,
                'status', r.status,
                'serviceDate', r.service_date::text
            )
            ORDER BY lower(g.name), r.id
        ),
        '[]'::jsonb
    )
    INTO v_guests
    FROM reservations r
    JOIN guests g ON g.id = r.checked_in_guest_id
    WHERE r.facility_id = p_facility_id
      AND r.room_id = p_room_id
      AND r.service_date = v_service_date
      AND r.status IN ('CHECKED_IN', 'OVERFLOW');

    RETURN jsonb_build_object(
        'id', v_room.id,
        'name', v_room.name,
        'gender', v_room.gender,
        'capacity', v_room.capacity,
        'guests', v_guests
    );
END;
$$;

CREATE OR REPLACE FUNCTION list_room_assignment_candidates(
    p_facility_id bigint,
    p_room_id bigint
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_service_date date := bvoa_current_service_date();
    v_guests jsonb;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'GUEST_READ');

    IF NOT EXISTS (
        SELECT 1 FROM room WHERE id = p_room_id AND facility_id = p_facility_id
    ) THEN
        PERFORM bvoa_error(404, 'Room not found at this facility');
    END IF;

    SELECT COALESCE(
        jsonb_agg(
            jsonb_build_object(
                'reservationId', r.id,
                'guestId', g.id,
                'name', g.name,
                'status', r.status,
                'serviceDate', r.service_date::text
            )
            ORDER BY lower(g.name), r.id
        ),
        '[]'::jsonb
    )
    INTO v_guests
    FROM reservations r
    JOIN guests g ON g.id = r.checked_in_guest_id
    WHERE r.facility_id = p_facility_id
      AND r.service_date = v_service_date
      AND r.status IN ('CHECKED_IN', 'OVERFLOW')
      AND r.room_id IS NULL
      AND g.merged_into_guest_id IS NULL;

    RETURN v_guests;
END;
$$;

CREATE OR REPLACE FUNCTION assign_room_to_reservation(
    p_facility_id bigint,
    p_reservation_id bigint,
    p_room_id bigint
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_service_date date := bvoa_current_service_date();
    v_reservation reservations%ROWTYPE;
    v_room room%ROWTYPE;
    v_occupant_count integer;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'FACILITY_CONFIGURE');

    SELECT * INTO v_reservation
    FROM reservations
    WHERE id = p_reservation_id AND facility_id = p_facility_id
    FOR UPDATE;

    IF NOT FOUND THEN
        PERFORM bvoa_error(404, 'Guest stay not found at this facility');
    END IF;

    IF v_reservation.service_date <> v_service_date
       OR v_reservation.status NOT IN ('CHECKED_IN', 'OVERFLOW')
       OR v_reservation.checked_in_guest_id IS NULL THEN
        PERFORM bvoa_error(409, 'Only a currently checked-in guest can be assigned to a room');
    END IF;

    IF p_room_id IS NULL THEN
        UPDATE reservations SET room_id = NULL WHERE id = p_reservation_id;
        RETURN;
    END IF;

    SELECT * INTO v_room
    FROM room
    WHERE id = p_room_id AND facility_id = p_facility_id
    FOR UPDATE;

    IF NOT FOUND THEN
        PERFORM bvoa_error(404, 'Room not found at this facility');
    END IF;

    IF v_reservation.room_id IS DISTINCT FROM p_room_id AND v_room.capacity IS NOT NULL THEN
        SELECT COUNT(*) INTO v_occupant_count
        FROM reservations
        WHERE facility_id = p_facility_id
          AND room_id = p_room_id
          AND service_date = v_service_date
          AND status IN ('CHECKED_IN', 'OVERFLOW');

        IF v_occupant_count >= v_room.capacity THEN
            PERFORM bvoa_error(409, 'This room is at capacity');
        END IF;
    END IF;

    UPDATE reservations SET room_id = p_room_id WHERE id = p_reservation_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION get_room_details(bigint, bigint) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION list_room_assignment_candidates(bigint, bigint) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION assign_room_to_reservation(bigint, bigint, bigint) FROM PUBLIC;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        REVOKE EXECUTE ON FUNCTION get_room_details(bigint, bigint) FROM anon;
        REVOKE EXECUTE ON FUNCTION list_room_assignment_candidates(bigint, bigint) FROM anon;
        REVOKE EXECUTE ON FUNCTION assign_room_to_reservation(bigint, bigint, bigint) FROM anon;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        GRANT EXECUTE ON FUNCTION get_room_details(bigint, bigint) TO authenticated;
        GRANT EXECUTE ON FUNCTION list_room_assignment_candidates(bigint, bigint) TO authenticated;
        GRANT EXECUTE ON FUNCTION assign_room_to_reservation(bigint, bigint, bigint) TO authenticated;
    END IF;
END;
$$;

NOTIFY pgrst, 'reload schema';
