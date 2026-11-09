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
                'serviceDate', r.service_date::text,
                'currentRoomId', current_room.id,
                'currentRoomName', current_room.name
            )
            ORDER BY lower(g.name), r.id
        ),
        '[]'::jsonb
    )
    INTO v_guests
    FROM reservations r
    JOIN guests g ON g.id = r.checked_in_guest_id
    LEFT JOIN room current_room
        ON current_room.id = r.room_id
       AND current_room.facility_id = p_facility_id
    WHERE r.facility_id = p_facility_id
      AND r.service_date = v_service_date
      AND r.status IN ('CHECKED_IN', 'OVERFLOW')
      AND g.merged_into_guest_id IS NULL;

    RETURN v_guests;
END;
$$;

CREATE OR REPLACE FUNCTION get_guest(p_facility_id bigint, p_guest_id bigint)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_service_date date := bvoa_current_service_date();
    v_guest guests%ROWTYPE;
    v_room_name text;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'GUEST_READ');

    SELECT * INTO v_guest FROM guests WHERE id = p_guest_id;
    IF NOT FOUND THEN
        PERFORM bvoa_error(404, 'Guest not found');
    END IF;

    SELECT rm.name INTO v_room_name
    FROM reservations r
    JOIN room rm ON rm.id = r.room_id AND rm.facility_id = p_facility_id
    WHERE r.facility_id = p_facility_id
      AND r.checked_in_guest_id = p_guest_id
      AND r.service_date = v_service_date
      AND r.status IN ('CHECKED_IN', 'OVERFLOW')
    ORDER BY r.id DESC
    LIMIT 1;

    RETURN bvoa_guest_json(v_guest) || jsonb_build_object('assignedRoom', v_room_name);
END;
$$;

NOTIFY pgrst, 'reload schema';
