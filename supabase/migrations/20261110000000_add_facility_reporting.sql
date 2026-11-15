-- SCRUM-159: Facility-scoped operational reporting.
--
-- Keep report data behind an RPC instead of exposing tables directly. This
-- preserves the application's facility isolation rule and lets the result be
-- reconciled to the underlying reservation and activity records.

INSERT INTO permissions (code, description)
VALUES ('REPORT_VIEW', 'View facility-scoped operational reports')
ON CONFLICT (code) DO NOTHING;

-- Local and production administrators should retain access after the new
-- permission is introduced. Other roles can be granted REPORT_VIEW through
-- the existing staff-management workflow.
INSERT INTO role_permissions (role_id, permission_id)
SELECT role.id, permission.id
FROM roles role
JOIN permissions permission ON permission.code = 'REPORT_VIEW'
WHERE role.code = 'ADMIN'
ON CONFLICT (role_id, permission_id) DO NOTHING;

CREATE OR REPLACE FUNCTION get_facility_reporting_summary(
    p_facility_id bigint,
    p_start_date date,
    p_end_date date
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
    v_staff_id := bvoa_require_permission(p_facility_id, 'REPORT_VIEW');

    IF p_start_date IS NULL OR p_end_date IS NULL THEN
        PERFORM bvoa_error(400, 'Start date and end date are required');
    END IF;
    IF p_start_date > p_end_date THEN
        PERFORM bvoa_error(400, 'Start date must be on or before end date');
    END IF;
    IF p_end_date - p_start_date > 3660 THEN
        PERFORM bvoa_error(400, 'Report date range may not exceed ten years');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM facility WHERE id = p_facility_id) THEN
        PERFORM bvoa_error(404, 'Facility not found');
    END IF;

    WITH reservations_in_range AS (
        SELECT r.id, r.service_date, r.status, r.listed_guest_id, r.checked_in_guest_id,
               request.outcome
        FROM reservations r
        JOIN reservation_requests request ON request.id = r.request_id
        WHERE r.facility_id = p_facility_id
          AND r.service_date BETWEEN p_start_date AND p_end_date
    ),
    status_summary AS (
        SELECT COALESCE(jsonb_object_agg(status, count_for_status), '{}'::jsonb) AS counts_by_status
        FROM (
            SELECT status, COUNT(*)::bigint AS count_for_status
            FROM reservations_in_range
            GROUP BY status
        ) status_counts
    ),
    reservation_summary AS (
        SELECT
            COUNT(*)::bigint AS reservation_count,
            COUNT(*) FILTER (WHERE outcome = 'ACCEPTED')::bigint AS accepted_call_in_count,
            COUNT(*) FILTER (WHERE checked_in_guest_id IS NOT NULL)::bigint AS checked_in_count,
            COUNT(*) FILTER (WHERE status = 'NO_SHOW')::bigint AS no_show_count,
            COUNT(*) FILTER (WHERE status IN ('CANCELLED_EARLY', 'CANCELLED_LATE'))::bigint AS cancelled_count,
            COUNT(DISTINCT COALESCE(checked_in_guest_id, listed_guest_id))
                FILTER (WHERE COALESCE(checked_in_guest_id, listed_guest_id) IS NOT NULL)::bigint AS unique_guest_count,
            COUNT(DISTINCT (service_date, checked_in_guest_id))
                FILTER (WHERE checked_in_guest_id IS NOT NULL)::bigint AS stay_count
        FROM reservations_in_range
    ),
    -- A separate aggregate avoids joining activities to reservation rows and
    -- accidentally multiplying either count.
    activity_summary AS (
        SELECT COALESCE(
            jsonb_object_agg(activity_type, activity_count),
            '{}'::jsonb
        ) AS counts_by_type,
        COALESCE(SUM(activity_count), 0)::bigint AS total_count
        FROM (
            SELECT a.activity_type, COUNT(*)::bigint AS activity_count
            FROM activities a
            WHERE a.facility_id = p_facility_id
              AND (a.recorded_at AT TIME ZONE 'America/New_York')::date
                    BETWEEN p_start_date AND p_end_date
            GROUP BY a.activity_type
        ) grouped_activities
    ),
    daily_summary AS (
        SELECT COALESCE(jsonb_agg(
            jsonb_build_object(
                'date', calendar_day.day::date,
                'reservations', COALESCE(daily_reservations.reservation_count, 0),
                'checkedIn', COALESCE(daily_reservations.checked_in_count, 0),
                'noShows', COALESCE(daily_reservations.no_show_count, 0)
            ) ORDER BY calendar_day.day
        ), '[]'::jsonb) AS days
        FROM generate_series(p_start_date, p_end_date, interval '1 day') AS calendar_day(day)
        LEFT JOIN (
            SELECT service_date,
                COUNT(*)::bigint AS reservation_count,
                COUNT(*) FILTER (WHERE checked_in_guest_id IS NOT NULL)::bigint AS checked_in_count,
                COUNT(*) FILTER (WHERE status = 'NO_SHOW')::bigint AS no_show_count
            FROM reservations_in_range
            GROUP BY service_date
        ) daily_reservations ON daily_reservations.service_date = calendar_day.day::date
    )
    SELECT jsonb_build_object(
        'facilityId', p_facility_id,
        'startDate', p_start_date,
        'endDate', p_end_date,
        'reservationCount', COALESCE(reservation_summary.reservation_count, 0),
        'acceptedCallInCount', COALESCE(reservation_summary.accepted_call_in_count, 0),
        'checkedInCount', COALESCE(reservation_summary.checked_in_count, 0),
        'noShowCount', COALESCE(reservation_summary.no_show_count, 0),
        'cancelledCount', COALESCE(reservation_summary.cancelled_count, 0),
        'uniqueGuestCount', COALESCE(reservation_summary.unique_guest_count, 0),
        'stayCount', COALESCE(reservation_summary.stay_count, 0),
        'reservationCountsByStatus', status_summary.counts_by_status,
        'activityCount', COALESCE(activity_summary.total_count, 0),
        'activityCountsByType', COALESCE(activity_summary.counts_by_type, '{}'::jsonb),
        'days', daily_summary.days
    ) INTO v_result
    FROM reservation_summary
    CROSS JOIN status_summary
    CROSS JOIN activity_summary
    CROSS JOIN daily_summary;

    RETURN COALESCE(v_result, jsonb_build_object(
        'facilityId', p_facility_id,
        'startDate', p_start_date,
        'endDate', p_end_date,
        'reservationCount', 0,
        'acceptedCallInCount', 0,
        'checkedInCount', 0,
        'noShowCount', 0,
        'cancelledCount', 0,
        'uniqueGuestCount', 0,
        'stayCount', 0,
        'reservationCountsByStatus', '{}'::jsonb,
        'activityCount', 0,
        'activityCountsByType', '{}'::jsonb,
        'days', '[]'::jsonb
    ));
END;
$$;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        GRANT EXECUTE ON FUNCTION get_facility_reporting_summary(bigint, date, date) TO authenticated;
    END IF;
END;
$$;
