-- Preserve an explicit Unassigned selection after its Guest List entry is no
-- longer editable, rather than presenting the prior physical-bin assignment.
ALTER TABLE reservations
    ADD COLUMN IF NOT EXISTS last_bin_selection_was_unassigned boolean NOT NULL DEFAULT FALSE;

CREATE OR REPLACE FUNCTION list_reservations(
    p_facility_id bigint,
    p_service_date date
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_result jsonb;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'RESERVATION_READ');
    PERFORM bvoa_release_completed_stays(p_facility_id);

    SELECT COALESCE(jsonb_agg(item ORDER BY sort1, sort2), '[]'::jsonb) INTO v_result
    FROM (
        SELECT bvoa_reservation_item(r.id) || jsonb_build_object(
                   'lastBinWasUnassigned', r.last_bin_selection_was_unassigned
               ) AS item,
               q.created_at AS sort1,
               r.id AS sort2
        FROM reservations r
        JOIN reservation_requests q ON q.id = r.request_id
        WHERE r.facility_id = p_facility_id
          AND r.service_date = p_service_date
          AND r.removed_from_list_at IS NULL
    ) sub;

    RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION update_reservation_bin(
    p_facility_id bigint,
    p_reservation_id bigint,
    p_storage_bin_id bigint DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_res record;
    v_selected_bin_id bigint;
    v_current_bin_id bigint;
    v_service_date date;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'BIN_ASSIGN');
    SELECT * INTO v_res FROM bvoa_lock_reservation(p_facility_id, p_reservation_id);
    SELECT service_date INTO v_service_date FROM reservations WHERE id = v_res.o_id;

    SELECT storage_bin_id INTO v_current_bin_id
    FROM bin_assignments
    WHERE reservation_id = v_res.o_id AND released_at IS NULL;

    IF p_storage_bin_id IS NULL THEN
        IF v_service_date < bvoa_current_service_date() OR v_current_bin_id IS NULL THEN
            PERFORM bvoa_error(409, 'Only an actively assigned bin on the current Guest List can be changed to Unassigned');
        END IF;

        UPDATE storage_bin SET linens_fresh = FALSE WHERE id = v_current_bin_id;
        UPDATE bin_assignments SET released_at = NOW(), release_reason = 'UNASSIGNED'
        WHERE reservation_id = v_res.o_id AND released_at IS NULL;

        IF v_res.o_status = 'BIN_ASSIGNED' THEN
            UPDATE reservations
            SET status = 'CHECKED_IN', bin_selection_made_at = NOW(), last_bin_selection_was_unassigned = TRUE
            WHERE id = v_res.o_id;
        ELSE
            UPDATE reservations
            SET bin_selection_made_at = NOW(), last_bin_selection_was_unassigned = TRUE
            WHERE id = v_res.o_id;
        END IF;

        PERFORM bvoa_insert_confirmation(v_res.o_id, 'STORAGE_AREA', v_staff_id);
        RETURN;
    END IF;

    IF v_res.o_status NOT IN ('CHECKED_IN', 'OVERFLOW', 'BIN_ASSIGNED') THEN
        PERFORM bvoa_error(409, 'Reservation is not eligible for a bin assignment');
    END IF;

    SELECT id INTO v_selected_bin_id
    FROM storage_bin
    WHERE id = p_storage_bin_id AND facility_id = p_facility_id
    FOR UPDATE;

    IF v_selected_bin_id IS NULL THEN
        PERFORM bvoa_error(404, 'Storage bin not found at this facility');
    END IF;

    IF v_current_bin_id = v_selected_bin_id THEN
        RETURN;
    END IF;

    IF v_current_bin_id IS NOT NULL THEN
        UPDATE storage_bin SET linens_fresh = FALSE WHERE id = v_current_bin_id;
    END IF;
    UPDATE bin_assignments SET released_at = NOW(), release_reason = 'REASSIGNED'
    WHERE reservation_id = v_res.o_id AND released_at IS NULL;

    BEGIN
        INSERT INTO bin_assignments (reservation_id, storage_bin_id, assigned_by_staff_user_id)
        VALUES (v_res.o_id, v_selected_bin_id, v_staff_id);

        UPDATE storage_bin
        SET last_used_date = CASE
                WHEN last_used_date IS NULL OR last_used_date < v_service_date THEN v_service_date
                ELSE last_used_date
            END,
            linens_fresh = FALSE,
            linen_cleaning_count = 0
        WHERE id = v_selected_bin_id;

        UPDATE reservations
        SET bin_selection_made_at = NOW(), last_bin_selection_was_unassigned = FALSE
        WHERE id = v_res.o_id;
        PERFORM bvoa_insert_confirmation(v_res.o_id, 'STORAGE_AREA', v_staff_id);
    EXCEPTION
        WHEN unique_violation THEN
            PERFORM bvoa_error(409, 'This bin was just assigned to another guest; choose another bin');
    END;
END;
$$;
