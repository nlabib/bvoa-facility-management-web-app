-- Attendance staff can check a single guest's list/presence record without
-- receiving the full Guest List or requiring RESERVATION_READ.
CREATE OR REPLACE FUNCTION guest_has_attendance_presence(
    p_facility_id bigint, p_guest_id bigint, p_date date
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
    PERFORM bvoa_require_permission(p_facility_id, 'ACTIVITY_CREATE');
    RETURN EXISTS (
        SELECT 1 FROM reservations r
        WHERE r.facility_id = p_facility_id AND r.service_date = p_date
          AND ((r.listed_guest_id = p_guest_id AND r.removed_from_list_at IS NULL)
               OR r.checked_in_guest_id = p_guest_id)
    );
END;
$$;
REVOKE ALL ON FUNCTION guest_has_attendance_presence(bigint, bigint, date) FROM PUBLIC;
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        GRANT EXECUTE ON FUNCTION guest_has_attendance_presence(bigint, bigint, date) TO authenticated;
    END IF;
END $$;
NOTIFY pgrst, 'reload schema';
