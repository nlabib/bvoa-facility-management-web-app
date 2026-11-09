-- A normal departure is inferred at the noon-Eastern Guest List rollover.
-- Preserve the prior reservation's checked-in/overflow status and assignment
-- history; only its active bin is released.
CREATE OR REPLACE FUNCTION bvoa_release_completed_stays(p_facility_id bigint)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_current_service_date date := bvoa_current_service_date();
BEGIN
    UPDATE storage_bin
    SET linens_fresh = FALSE
    WHERE id IN (
        SELECT a.storage_bin_id
        FROM bin_assignments a
        JOIN reservations r ON r.id = a.reservation_id
        WHERE r.facility_id = p_facility_id
          AND r.service_date < v_current_service_date
          AND r.status IN ('CHECKED_IN', 'OVERFLOW')
          AND a.released_at IS NULL
    );

    UPDATE bin_assignments a
    SET released_at = NOW(), release_reason = 'OVERNIGHT_COMPLETED'
    FROM reservations r
    WHERE r.id = a.reservation_id
      AND r.facility_id = p_facility_id
      AND r.service_date < v_current_service_date
      AND r.status IN ('CHECKED_IN', 'OVERFLOW')
      AND a.released_at IS NULL;

    UPDATE reservations
    SET bin_selection_made_at = NULL
    WHERE facility_id = p_facility_id
      AND service_date < v_current_service_date
      AND status IN ('CHECKED_IN', 'OVERFLOW');
END;
$$;

-- Opening a Guest List or either bin view makes completed overnight stays
-- available immediately, including after an application restart or missed day.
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
        SELECT bvoa_reservation_item(r.id) AS item, q.created_at AS sort1, r.id AS sort2
        FROM reservations r
        JOIN reservation_requests q ON q.id = r.request_id
        WHERE r.facility_id = p_facility_id
          AND r.service_date = p_service_date
          AND r.removed_from_list_at IS NULL
    ) sub;

    RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION list_bin_options(
    p_facility_id bigint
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
    v_staff_id := bvoa_require_permission(p_facility_id, 'BIN_ASSIGN');
    PERFORM bvoa_release_completed_stays(p_facility_id);

    SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', b.id,
        'label', b.bin_number,
        'available', a.id IS NULL
    ) ORDER BY (a.id IS NOT NULL), b.bin_number NULLS LAST, b.id), '[]'::jsonb)
    INTO v_result
    FROM storage_bin b
    LEFT JOIN bin_assignments a ON a.storage_bin_id = b.id AND a.released_at IS NULL
    WHERE b.facility_id = p_facility_id;

    RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION list_storage_bin_inventory(
    p_facility_id bigint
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
    v_staff_id := bvoa_require_permission(p_facility_id, 'STORAGE_BIN_MANAGE');
    PERFORM bvoa_release_completed_stays(p_facility_id);

    SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', b.id,
        'binNumber', b.bin_number,
        'lastUsedDate', b.last_used_date::text,
        'lastWashedDate', b.last_washed_date::text,
        'linensFresh', b.linens_fresh,
        'available', a.id IS NULL
    ) ORDER BY b.bin_number NULLS LAST, b.id), '[]'::jsonb)
    INTO v_result
    FROM storage_bin b
    LEFT JOIN bin_assignments a ON a.storage_bin_id = b.id AND a.released_at IS NULL
    WHERE b.facility_id = p_facility_id;

    RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION update_reservation_status(
    p_facility_id bigint,
    p_reservation_id bigint,
    p_status text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_res record;
    v_status text;
    v_clears_bin boolean;
    v_is_unexpected_departure boolean;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'RESERVATION_UPDATE');
    SELECT * INTO v_res FROM bvoa_lock_reservation(p_facility_id, p_reservation_id);

    v_status := upper(trim(p_status));
    IF v_status NOT IN ('CALLED_IN', 'CHECKED_IN', 'OVERFLOW', 'NO_SHOW',
                        'CANCELLED_EARLY', 'CANCELLED_LATE', 'LEFT_EARLY', 'LEFT_LATE') THEN
        PERFORM bvoa_error(400, 'Status must be CALLED_IN, CHECKED_IN, OVERFLOW, NO_SHOW, CANCELLED_EARLY, CANCELLED_LATE, LEFT_EARLY, or LEFT_LATE');
    END IF;

    IF v_status IN ('CHECKED_IN', 'OVERFLOW') AND v_res.o_checked_in_guest_id IS NULL THEN
        IF v_res.o_listed_guest_id IS NULL THEN
            PERFORM bvoa_error(400, 'Link or create a guest profile before checking this guest in');
        END IF;
        UPDATE reservations SET checked_in_guest_id = v_res.o_listed_guest_id WHERE id = v_res.o_id;
    END IF;

    v_is_unexpected_departure := v_status IN ('LEFT_EARLY', 'LEFT_LATE');
    v_clears_bin := v_status IN ('CALLED_IN', 'NO_SHOW')
                   OR v_status LIKE 'CANCELLED%'
                   OR v_is_unexpected_departure;

    IF v_clears_bin THEN
        IF v_is_unexpected_departure THEN
            UPDATE storage_bin SET linens_fresh = FALSE
            WHERE id IN (
                SELECT storage_bin_id FROM bin_assignments
                WHERE reservation_id = v_res.o_id AND released_at IS NULL
            );
        END IF;
        UPDATE bin_assignments SET released_at = NOW(), release_reason = v_status
        WHERE reservation_id = v_res.o_id AND released_at IS NULL;
        UPDATE reservations SET bin_selection_made_at = NULL WHERE id = v_res.o_id;
    END IF;

    IF v_status = 'CALLED_IN' THEN
        DELETE FROM check_in_confirmations WHERE reservation_id = v_res.o_id;
    ELSIF v_clears_bin THEN
        DELETE FROM check_in_confirmations
        WHERE reservation_id = v_res.o_id AND station = 'STORAGE_AREA';
    END IF;

    UPDATE reservations SET
        status = v_status,
        checked_in_guest_id = CASE WHEN v_status = 'CALLED_IN' THEN NULL ELSE checked_in_guest_id END,
        cancelled_or_released_at = CASE WHEN v_status IN ('CALLED_IN', 'CHECKED_IN', 'OVERFLOW') THEN NULL ELSE NOW() END
    WHERE id = v_res.o_id;

    IF v_status IN ('CHECKED_IN', 'OVERFLOW') THEN
        PERFORM bvoa_insert_confirmation(v_res.o_id, 'FRONT_ENTRANCE', v_staff_id);
        IF EXISTS (
            SELECT 1 FROM reservations r
            WHERE r.id = v_res.o_id AND (r.bin_selection_made_at IS NOT NULL OR EXISTS (
                SELECT 1 FROM bin_assignments a
                WHERE a.reservation_id = r.id AND a.released_at IS NULL
            ))
        ) THEN
            PERFORM bvoa_insert_confirmation(v_res.o_id, 'STORAGE_AREA', v_staff_id);
        END IF;
    END IF;
END;
$$;

-- Retire the old explicit checkout state. Existing historical checkout rows
-- represent a normal departure, so retain them as checked-in history.
UPDATE reservations SET status = 'CHECKED_IN' WHERE status = 'CHECKED_OUT';

ALTER TABLE reservations DROP CONSTRAINT IF EXISTS chk_reservation_status;
ALTER TABLE reservations ADD CONSTRAINT chk_reservation_status CHECK
    (status IN ('CALLED_IN', 'BIN_ASSIGNED', 'CHECKED_IN', 'OVERFLOW', 'NO_SHOW',
                'CANCELLED_EARLY', 'CANCELLED_LATE', 'LEFT_EARLY', 'LEFT_LATE'));
