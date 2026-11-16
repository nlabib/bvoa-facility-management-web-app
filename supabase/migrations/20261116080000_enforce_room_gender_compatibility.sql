-- Keep room selection and assignment aligned with guest gender identities.
CREATE OR REPLACE FUNCTION bvoa_room_gender_allows(p_guest_gender text, p_room_gender text)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
    v_guest text := lower(btrim(COALESCE(p_guest_gender, '')));
    v_room text := lower(btrim(COALESCE(p_room_gender, '')));
BEGIN
    -- A room with no configured gender is available to every guest.
    IF v_room = '' THEN RETURN TRUE; END IF;
    -- A guest without a recorded gender must use an unspecified room.
    IF v_guest = '' THEN RETURN FALSE; END IF;
    -- Non-binary guests may use any room, while non-binary rooms are exclusive.
    IF v_guest IN ('non-binary', 'nonbinary') THEN RETURN TRUE; END IF;
    IF v_room IN ('non-binary', 'nonbinary') THEN RETURN FALSE; END IF;
    IF v_guest = 'male' THEN RETURN v_room = 'male'; END IF;
    IF v_guest = 'transgender male' THEN RETURN v_room IN ('male', 'transgender male'); END IF;
    IF v_guest = 'female' THEN RETURN v_room = 'female'; END IF;
    IF v_guest = 'transgender female' THEN RETURN v_room IN ('female', 'transgender female'); END IF;
    -- Other identities must match the same custom room label.
    RETURN v_guest = v_room;
END;
$$;

CREATE OR REPLACE FUNCTION list_room_assignment_candidates(p_facility_id bigint, p_room_id bigint)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_service_date date := bvoa_current_service_date();
    v_room_gender text;
    v_guests jsonb;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'GUEST_READ');
    SELECT gender INTO v_room_gender FROM room WHERE id = p_room_id AND facility_id = p_facility_id;
    IF NOT FOUND THEN PERFORM bvoa_error(404, 'Room not found at this facility'); END IF;
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'reservationId', reservation.id, 'guestId', guest.id, 'name', guest.name,
        'status', reservation.status, 'serviceDate', reservation.service_date::text
    ) ORDER BY lower(guest.name), reservation.id), '[]'::jsonb)
    INTO v_guests
    FROM reservations reservation
    JOIN guests guest ON guest.id = reservation.checked_in_guest_id
    WHERE reservation.facility_id = p_facility_id
      AND reservation.service_date = v_service_date
      AND reservation.status IN ('CHECKED_IN', 'OVERFLOW')
      AND guest.merged_into_guest_id IS NULL
      AND bvoa_room_gender_allows(guest.gender, v_room_gender);
    RETURN v_guests;
END;
$$;

CREATE OR REPLACE FUNCTION assign_room_to_reservation(p_facility_id bigint, p_reservation_id bigint, p_room_id bigint)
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
    v_guest_gender text;
    v_occupant_count integer;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'FACILITY_CONFIGURE');
    SELECT * INTO v_reservation FROM reservations WHERE id = p_reservation_id AND facility_id = p_facility_id FOR UPDATE;
    IF NOT FOUND THEN PERFORM bvoa_error(404, 'Guest stay not found at this facility'); END IF;
    IF v_reservation.service_date <> v_service_date OR v_reservation.status NOT IN ('CHECKED_IN', 'OVERFLOW') OR v_reservation.checked_in_guest_id IS NULL THEN
        PERFORM bvoa_error(409, 'Only a currently checked-in guest can be assigned to a room');
    END IF;
    IF p_room_id IS NULL THEN
        UPDATE reservations SET room_id = NULL WHERE id = p_reservation_id;
        RETURN;
    END IF;
    SELECT * INTO v_room FROM room WHERE id = p_room_id AND facility_id = p_facility_id FOR UPDATE;
    IF NOT FOUND THEN PERFORM bvoa_error(404, 'Room not found at this facility'); END IF;
    SELECT gender INTO v_guest_gender FROM guests WHERE id = v_reservation.checked_in_guest_id;
    IF NOT bvoa_room_gender_allows(v_guest_gender, v_room.gender) THEN
        PERFORM bvoa_error(409, 'This room is not available for the guest’s gender');
    END IF;
    IF v_reservation.room_id IS DISTINCT FROM p_room_id AND v_room.capacity IS NOT NULL THEN
        SELECT count(*) INTO v_occupant_count FROM reservations
        WHERE facility_id = p_facility_id AND room_id = p_room_id AND service_date = v_service_date AND status IN ('CHECKED_IN', 'OVERFLOW');
        IF v_occupant_count >= v_room.capacity THEN PERFORM bvoa_error(409, 'This room is at capacity'); END IF;
    END IF;
    UPDATE reservations SET room_id = p_room_id WHERE id = p_reservation_id;
END;
$$;

CREATE OR REPLACE FUNCTION bvoa_reservation_item(p_reservation_id bigint)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_result jsonb;
BEGIN
    SELECT jsonb_build_object(
        'reservationId', reservation.id, 'serviceDate', reservation.service_date::text,
        'requestedName', CASE
            WHEN NULLIF(btrim(listed_guest.preferred_name), '') IS NOT NULL AND NULLIF(btrim(listed_guest.last_name), '') IS NOT NULL
            THEN concat_ws(' ', NULLIF(btrim(listed_guest.preferred_name), ''), NULLIF(btrim(listed_guest.last_name), ''))
            WHEN NULLIF(btrim(listed_guest.preferred_name), '') IS NOT NULL THEN btrim(listed_guest.preferred_name)
            WHEN NULLIF(btrim(listed_guest.first_name), '') IS NOT NULL AND NULLIF(btrim(listed_guest.last_name), '') IS NOT NULL
            THEN concat_ws(' ', NULLIF(btrim(listed_guest.first_name), ''), NULLIF(btrim(listed_guest.last_name), ''))
            WHEN NULLIF(btrim(listed_guest.name), '') IS NOT NULL THEN listed_guest.name
            ELSE request.requested_name
        END,
        'programCode', request.program_code, 'lateArrivalReason', request.late_arrival_reason, 'notes', request.notes,
        'status', reservation.status, 'listedGuestId', reservation.listed_guest_id,
        'checkedInGuestId', reservation.checked_in_guest_id, 'checkedInGuestGender', checked_guest.gender,
        'guestProfileDeleted', reservation.guest_profile_deleted, 'assignedBinId', active_bin.storage_bin_id,
        'assignedBinLabel', active_bin.bin_number, 'lastAssignedBinLabel', last_bin.bin_number,
        'binSelectionMade', reservation.bin_selection_made_at IS NOT NULL,
        'confirmationCount', (SELECT count(*) FROM check_in_confirmations confirmation WHERE confirmation.reservation_id = reservation.id),
        'preferredName', NULLIF(btrim(listed_guest.preferred_name), ''), 'lastName', NULLIF(btrim(listed_guest.last_name), ''),
        'assignedRoomId', assigned_room.id, 'assignedRoomName', assigned_room.name
    ) INTO v_result
    FROM reservations reservation
    JOIN reservation_requests request ON request.id = reservation.request_id
    LEFT JOIN guests listed_guest ON listed_guest.id = reservation.listed_guest_id
    LEFT JOIN guests checked_guest ON checked_guest.id = reservation.checked_in_guest_id
    LEFT JOIN LATERAL (SELECT assignment.storage_bin_id, storage_bin.bin_number FROM bin_assignments assignment JOIN storage_bin ON storage_bin.id = assignment.storage_bin_id WHERE assignment.reservation_id = reservation.id AND assignment.released_at IS NULL) active_bin ON TRUE
    LEFT JOIN LATERAL (SELECT storage_bin.bin_number FROM bin_assignments assignment JOIN storage_bin ON storage_bin.id = assignment.storage_bin_id WHERE assignment.reservation_id = reservation.id ORDER BY assignment.assigned_at DESC, assignment.id DESC LIMIT 1) last_bin ON TRUE
    LEFT JOIN room assigned_room ON assigned_room.id = reservation.room_id AND assigned_room.facility_id = reservation.facility_id
    WHERE reservation.id = p_reservation_id;
    RETURN v_result;
END;
$$;

REVOKE EXECUTE ON FUNCTION list_room_assignment_candidates(bigint, bigint) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION assign_room_to_reservation(bigint, bigint, bigint) FROM PUBLIC;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        GRANT EXECUTE ON FUNCTION list_room_assignment_candidates(bigint, bigint) TO authenticated;
        GRANT EXECUTE ON FUNCTION assign_room_to_reservation(bigint, bigint, bigint) TO authenticated;
    END IF;
END;
$$;

NOTIFY pgrst, 'reload schema';
