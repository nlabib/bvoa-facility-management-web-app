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
        'reservationId', r.id,
        'serviceDate', r.service_date::text,
        'requestedName', CASE
            WHEN NULLIF(btrim(listed_guest.preferred_name), '') IS NOT NULL
                 AND NULLIF(btrim(listed_guest.last_name), '') IS NOT NULL
            THEN concat_ws(' ', NULLIF(btrim(listed_guest.preferred_name), ''),
                           NULLIF(btrim(listed_guest.last_name), ''))
            WHEN NULLIF(btrim(listed_guest.preferred_name), '') IS NOT NULL
            THEN btrim(listed_guest.preferred_name)
            WHEN NULLIF(btrim(listed_guest.first_name), '') IS NOT NULL
                 AND NULLIF(btrim(listed_guest.last_name), '') IS NOT NULL
            THEN concat_ws(' ', NULLIF(btrim(listed_guest.first_name), ''),
                           NULLIF(btrim(listed_guest.last_name), ''))
            WHEN NULLIF(btrim(listed_guest.name), '') IS NOT NULL
            THEN listed_guest.name
            ELSE q.requested_name
        END,
        'programCode', q.program_code,
        'lateArrivalReason', q.late_arrival_reason,
        'notes', q.notes,
        'status', r.status,
        'listedGuestId', r.listed_guest_id,
        'checkedInGuestId', r.checked_in_guest_id,
        'guestProfileDeleted', r.guest_profile_deleted,
        'assignedBinId', active_bin.storage_bin_id,
        'assignedBinLabel', active_bin.bin_number,
        'lastAssignedBinLabel', last_bin.bin_number,
        'binSelectionMade', r.bin_selection_made_at IS NOT NULL,
        'confirmationCount', (SELECT count(*) FROM check_in_confirmations c WHERE c.reservation_id = r.id),
        'preferredName', NULLIF(btrim(listed_guest.preferred_name), ''),
        'lastName', NULLIF(btrim(listed_guest.last_name), ''),
        'assignedRoomId', assigned_room.id,
        'assignedRoomName', assigned_room.name
    ) INTO v_result
    FROM reservations r
    JOIN reservation_requests q ON q.id = r.request_id
    LEFT JOIN guests listed_guest ON listed_guest.id = r.listed_guest_id
    LEFT JOIN LATERAL (
        SELECT a.storage_bin_id, b.bin_number
        FROM bin_assignments a
        JOIN storage_bin b ON b.id = a.storage_bin_id
        WHERE a.reservation_id = r.id AND a.released_at IS NULL
    ) active_bin ON TRUE
    LEFT JOIN LATERAL (
        SELECT b.bin_number
        FROM bin_assignments a
        JOIN storage_bin b ON b.id = a.storage_bin_id
        WHERE a.reservation_id = r.id
        ORDER BY a.assigned_at DESC, a.id DESC
        LIMIT 1
    ) last_bin ON TRUE
    LEFT JOIN room assigned_room
        ON assigned_room.id = r.room_id
       AND assigned_room.facility_id = r.facility_id
    WHERE r.id = p_reservation_id;

    RETURN v_result;
END;
$$;

NOTIFY pgrst, 'reload schema';
