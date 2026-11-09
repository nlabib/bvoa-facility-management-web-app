-- Unassigned is the last selection only when the guest has never held a
-- physical bin. Releasing a bin retains that bin as the last assignment.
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
    v_has_prior_physical_bin boolean;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'BIN_ASSIGN');
    SELECT * INTO v_res FROM bvoa_lock_reservation(p_facility_id, p_reservation_id);
    SELECT service_date INTO v_service_date FROM reservations WHERE id = v_res.o_id;
    SELECT storage_bin_id INTO v_current_bin_id FROM bin_assignments
    WHERE reservation_id = v_res.o_id AND released_at IS NULL;

    IF p_storage_bin_id IS NULL THEN
        SELECT EXISTS (SELECT 1 FROM bin_assignments WHERE reservation_id = v_res.o_id)
        INTO v_has_prior_physical_bin;

        IF v_current_bin_id IS NOT NULL THEN
            UPDATE storage_bin SET linens_fresh = FALSE WHERE id = v_current_bin_id;
            UPDATE bin_assignments SET released_at = NOW(), release_reason = 'UNASSIGNED'
            WHERE reservation_id = v_res.o_id AND released_at IS NULL;
        END IF;

        IF v_res.o_status = 'BIN_ASSIGNED' THEN
            UPDATE reservations SET status = 'CHECKED_IN', bin_selection_made_at = NOW(),
                last_bin_selection_was_unassigned = NOT v_has_prior_physical_bin
            WHERE id = v_res.o_id;
        ELSE
            UPDATE reservations SET bin_selection_made_at = NOW(),
                last_bin_selection_was_unassigned = NOT v_has_prior_physical_bin
            WHERE id = v_res.o_id;
        END IF;
        PERFORM bvoa_insert_confirmation(v_res.o_id, 'STORAGE_AREA', v_staff_id);
        RETURN;
    END IF;

    IF v_res.o_status NOT IN ('CHECKED_IN', 'OVERFLOW', 'BIN_ASSIGNED') THEN
        PERFORM bvoa_error(409, 'Reservation is not eligible for a bin assignment');
    END IF;
    SELECT id INTO v_selected_bin_id FROM storage_bin
    WHERE id = p_storage_bin_id AND facility_id = p_facility_id FOR UPDATE;
    IF v_selected_bin_id IS NULL THEN
        PERFORM bvoa_error(404, 'Storage bin not found at this facility');
    END IF;
    IF v_current_bin_id = v_selected_bin_id THEN RETURN; END IF;

    IF v_current_bin_id IS NOT NULL THEN
        UPDATE storage_bin SET linens_fresh = FALSE WHERE id = v_current_bin_id;
    END IF;
    UPDATE bin_assignments SET released_at = NOW(), release_reason = 'REASSIGNED'
    WHERE reservation_id = v_res.o_id AND released_at IS NULL;

    BEGIN
        INSERT INTO bin_assignments (reservation_id, storage_bin_id, assigned_by_staff_user_id)
        VALUES (v_res.o_id, v_selected_bin_id, v_staff_id);
        UPDATE storage_bin SET
            last_used_date = CASE WHEN last_used_date IS NULL OR last_used_date < v_service_date THEN v_service_date ELSE last_used_date END,
            linens_fresh = FALSE, linen_cleaning_count = 0
        WHERE id = v_selected_bin_id;
        UPDATE reservations SET bin_selection_made_at = NOW(), last_bin_selection_was_unassigned = FALSE
        WHERE id = v_res.o_id;
        PERFORM bvoa_insert_confirmation(v_res.o_id, 'STORAGE_AREA', v_staff_id);
    EXCEPTION WHEN unique_violation THEN
        PERFORM bvoa_error(409, 'This bin was just assigned to another guest; choose another bin');
    END;
END;
$$;
