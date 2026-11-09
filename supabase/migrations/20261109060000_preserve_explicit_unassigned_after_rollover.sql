-- Keep an explicit Unassigned selection made after a nightly rollover. Only
-- clear the selector for reservations whose active bin this rollover releases.
CREATE OR REPLACE FUNCTION bvoa_release_completed_stays(p_facility_id bigint)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_current_service_date date := bvoa_current_service_date();
BEGIN
    UPDATE reservations r
    SET bin_selection_made_at = NULL
    WHERE r.facility_id = p_facility_id
      AND r.service_date < v_current_service_date
      AND r.status IN ('CHECKED_IN', 'OVERFLOW')
      AND EXISTS (
          SELECT 1 FROM bin_assignments a
          WHERE a.reservation_id = r.id AND a.released_at IS NULL
      );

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
END;
$$;
