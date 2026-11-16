-- The original room payload migration was skipped by a legacy timestamp
-- collision. Include persisted room assignments in every reservation item.
CREATE OR REPLACE FUNCTION bvoa_reservation_item(p_reservation_id bigint)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_result jsonb;
BEGIN
    SELECT jsonb_build_object(
        'reservationId', reservation.id,
        'serviceDate', reservation.service_date::text,
        'requestedName', CASE
            WHEN NULLIF(btrim(listed_guest.preferred_name), '') IS NOT NULL
                 AND NULLIF(btrim(listed_guest.last_name), '') IS NOT NULL
            THEN concat_ws(' ', NULLIF(btrim(listed_guest.preferred_name), ''), NULLIF(btrim(listed_guest.last_name), ''))
            WHEN NULLIF(btrim(listed_guest.preferred_name), '') IS NOT NULL THEN btrim(listed_guest.preferred_name)
            WHEN NULLIF(btrim(listed_guest.first_name), '') IS NOT NULL
                 AND NULLIF(btrim(listed_guest.last_name), '') IS NOT NULL
            THEN concat_ws(' ', NULLIF(btrim(listed_guest.first_name), ''), NULLIF(btrim(listed_guest.last_name), ''))
            WHEN NULLIF(btrim(listed_guest.name), '') IS NOT NULL THEN listed_guest.name
            ELSE request.requested_name
        END,
        'programCode', request.program_code,
        'lateArrivalReason', request.late_arrival_reason,
        'notes', request.notes,
        'status', reservation.status,
        'listedGuestId', reservation.listed_guest_id,
        'checkedInGuestId', reservation.checked_in_guest_id,
        'guestProfileDeleted', reservation.guest_profile_deleted,
        'assignedBinId', active_bin.storage_bin_id,
        'assignedBinLabel', active_bin.bin_number,
        'lastAssignedBinLabel', last_bin.bin_number,
        'binSelectionMade', reservation.bin_selection_made_at IS NOT NULL,
        'confirmationCount', (SELECT count(*) FROM check_in_confirmations confirmation WHERE confirmation.reservation_id = reservation.id),
        'preferredName', NULLIF(btrim(listed_guest.preferred_name), ''),
        'lastName', NULLIF(btrim(listed_guest.last_name), ''),
        'assignedRoomId', assigned_room.id,
        'assignedRoomName', assigned_room.name
    ) INTO v_result
    FROM reservations reservation
    JOIN reservation_requests request ON request.id = reservation.request_id
    LEFT JOIN guests listed_guest ON listed_guest.id = reservation.listed_guest_id
    LEFT JOIN LATERAL (
        SELECT assignment.storage_bin_id, storage_bin.bin_number
        FROM bin_assignments assignment
        JOIN storage_bin ON storage_bin.id = assignment.storage_bin_id
        WHERE assignment.reservation_id = reservation.id AND assignment.released_at IS NULL
    ) active_bin ON TRUE
    LEFT JOIN LATERAL (
        SELECT storage_bin.bin_number
        FROM bin_assignments assignment
        JOIN storage_bin ON storage_bin.id = assignment.storage_bin_id
        WHERE assignment.reservation_id = reservation.id
        ORDER BY assignment.assigned_at DESC, assignment.id DESC
        LIMIT 1
    ) last_bin ON TRUE
    LEFT JOIN room assigned_room
        ON assigned_room.id = reservation.room_id
       AND assigned_room.facility_id = reservation.facility_id
    WHERE reservation.id = p_reservation_id;

    RETURN v_result;
END;
$$;

NOTIFY pgrst, 'reload schema';
