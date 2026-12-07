-- Delete the retained guest and every profile merged into it as one operation.
CREATE OR REPLACE FUNCTION delete_guest(p_facility_id bigint, p_guest_id bigint) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_merged_into bigint;
    v_guest_ids bigint[];
BEGIN
    PERFORM bvoa_require_permission(p_facility_id, 'GUEST_UPDATE');

    SELECT merged_into_guest_id INTO v_merged_into
    FROM guests WHERE id = p_guest_id FOR UPDATE;
    IF NOT FOUND THEN
        PERFORM bvoa_error(404, 'Guest not found');
    END IF;
    IF v_merged_into IS NOT NULL THEN
        PERFORM bvoa_error(409, 'Delete the retained guest profile to remove all merged profiles');
    END IF;

    WITH RECURSIVE merged_profiles(id) AS (
        SELECT p_guest_id
        UNION
        SELECT guest.id FROM guests guest
        JOIN merged_profiles parent ON guest.merged_into_guest_id = parent.id
    )
    SELECT array_agg(id ORDER BY id) INTO v_guest_ids FROM merged_profiles;

    PERFORM 1 FROM guests WHERE id = ANY(v_guest_ids) ORDER BY id FOR UPDATE;

    -- Requests retain operational history but no longer retain the guest's name or notes.
    UPDATE reservation_requests request SET
        requested_name = '[Deleted guest]',
        requested_name_normalized = '[deleted guest]',
        notes = NULL,
        late_arrival_reason = NULL
    FROM reservations reservation
    WHERE reservation.request_id = request.id
      AND (reservation.listed_guest_id = ANY(v_guest_ids)
        OR (reservation.listed_guest_id IS NULL AND reservation.checked_in_guest_id = ANY(v_guest_ids)));

    UPDATE reservations SET
        listed_guest_id = CASE WHEN listed_guest_id = ANY(v_guest_ids) THEN NULL ELSE listed_guest_id END,
        checked_in_guest_id = CASE WHEN checked_in_guest_id = ANY(v_guest_ids) THEN NULL ELSE checked_in_guest_id END,
        guest_profile_deleted = TRUE
    WHERE listed_guest_id = ANY(v_guest_ids) OR checked_in_guest_id = ANY(v_guest_ids);

    DELETE FROM activities WHERE guest_id = ANY(v_guest_ids);
    -- Contacts, suspensions, surveys and program participation cascade from guests.
    DELETE FROM guests WHERE id = ANY(v_guest_ids);
END;
$$;
