-- A NULL facility scope represents every facility where the caller may view
-- reports.  Keeping the scope decision in the database prevents clients from
-- requesting data for facilities they cannot access.
CREATE OR REPLACE FUNCTION get_facility_reporting_summary(
    p_facility_id bigint,
    p_start_date date,
    p_end_date date
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_result jsonb;
BEGIN
    IF p_facility_id IS NULL THEN
        IF NOT EXISTS (SELECT 1 FROM facility f WHERE bvoa_has_permission(f.id, 'REPORT_VIEW')) THEN
            PERFORM bvoa_error(403, 'You do not have permission to view reports at any facility');
        END IF;
    ELSE
        PERFORM bvoa_require_permission(p_facility_id, 'REPORT_VIEW');
    END IF;
    IF p_start_date IS NULL OR p_end_date IS NULL OR p_start_date > p_end_date THEN
        PERFORM bvoa_error(400, 'A valid start date and end date are required');
    END IF;
    IF p_end_date - p_start_date > 3660 THEN PERFORM bvoa_error(400, 'Report date range may not exceed ten years'); END IF;

    WITH reporting_facilities AS (
        SELECT f.id FROM facility f
        WHERE (p_facility_id IS NULL AND bvoa_has_permission(f.id, 'REPORT_VIEW'))
           OR f.id = p_facility_id
    ), range_reservations AS (
        SELECT r.*, q.outcome FROM reservations r JOIN reservation_requests q ON q.id = r.request_id
        WHERE r.facility_id IN (SELECT id FROM reporting_facilities)
          AND r.service_date BETWEEN p_start_date AND p_end_date
    ), stays AS (
        SELECT r.service_date, r.checked_in_guest_id AS guest_id, g.gender, g.date_of_birth
        FROM range_reservations r JOIN guests g ON g.id = r.checked_in_guest_id
        WHERE r.checked_in_guest_id IS NOT NULL
    ), per_guest AS (
        SELECT guest_id, max(gender) AS gender, max(date_of_birth) AS date_of_birth, count(*)::bigint AS stays
        FROM stays GROUP BY guest_id
    ), first_stays AS (
        SELECT r.checked_in_guest_id AS guest_id, min(r.service_date) AS first_stay
        FROM reservations r WHERE r.facility_id IN (SELECT id FROM reporting_facilities)
          AND r.checked_in_guest_id IS NOT NULL GROUP BY r.checked_in_guest_id
    ), activity_counts AS (
        SELECT a.activity_type, count(*)::bigint AS count,
          count(DISTINCT (a.recorded_at AT TIME ZONE 'America/New_York')::date)::bigint AS recorded_nights
        FROM activities a WHERE a.facility_id IN (SELECT id FROM reporting_facilities)
          AND (a.recorded_at AT TIME ZONE 'America/New_York')::date BETWEEN p_start_date AND p_end_date
        GROUP BY a.activity_type
    ), daily_summary AS (
        SELECT jsonb_agg(jsonb_build_object('date', d::date, 'reservations', coalesce((SELECT count(*) FROM range_reservations rr WHERE rr.service_date=d::date),0), 'checkedIn', coalesce((SELECT count(*) FROM stays s WHERE s.service_date=d::date),0), 'noShows', coalesce((SELECT count(*) FROM range_reservations rr WHERE rr.service_date=d::date AND rr.status='NO_SHOW'),0)) ORDER BY d)::jsonb AS days
        FROM generate_series(p_start_date, p_end_date, interval '1 day') d
    ), gender_rows AS (
        SELECT coalesce(nullif(trim(gender), ''), 'Unspecified') AS gender, count(*)::bigint AS unique_guests,
          sum(stays)::bigint AS stay_count, count(*) FILTER (WHERE f.first_stay BETWEEN p_start_date AND p_end_date)::bigint AS new_guest_count,
          round(avg(stays)::numeric, 2) AS mean_stays, percentile_cont(0.5) WITHIN GROUP (ORDER BY stays)::numeric AS median_stays,
          mode() WITHIN GROUP (ORDER BY stays)::bigint AS mode_stays,
          round(avg(extract(year FROM age(p_end_date, date_of_birth))) FILTER (WHERE date_of_birth IS NOT NULL)::numeric, 2) AS mean_age,
          percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(year FROM age(p_end_date, date_of_birth))) FILTER (WHERE date_of_birth IS NOT NULL)::numeric AS median_age,
          mode() WITHIN GROUP (ORDER BY extract(year FROM age(p_end_date, date_of_birth))::integer) FILTER (WHERE date_of_birth IS NOT NULL)::integer AS mode_age
        FROM per_guest pg JOIN first_stays f ON f.guest_id = pg.guest_id GROUP BY coalesce(nullif(trim(gender), ''), 'Unspecified')
    ), distributions AS (
        SELECT CASE WHEN stays = 1 THEN '1' WHEN stays BETWEEN 2 AND 7 THEN '2-7' WHEN stays BETWEEN 8 AND 14 THEN '8-14'
             WHEN stays BETWEEN 15 AND 30 THEN '15-30' WHEN stays BETWEEN 31 AND 60 THEN '31-60' WHEN stays BETWEEN 61 AND 90 THEN '61-90'
             WHEN stays BETWEEN 91 AND 120 THEN '91-120' WHEN stays BETWEEN 121 AND 150 THEN '121-150' WHEN stays BETWEEN 151 AND 179 THEN '151-179' ELSE '180+' END AS bucket,
          count(*)::bigint AS guest_count FROM per_guest GROUP BY 1
    ), cohorts AS (
        SELECT extract(year FROM r.service_date)::integer AS year, count(DISTINCT r.checked_in_guest_id)::bigint AS guest_count
        FROM reservations r JOIN per_guest pg ON pg.guest_id = r.checked_in_guest_id
        WHERE r.facility_id IN (SELECT id FROM reporting_facilities) AND r.checked_in_guest_id IS NOT NULL AND r.service_date < p_start_date GROUP BY 1
    ), origins AS (
        SELECT nullif(trim(s.responses_json->>'lastPermanentResidenceCounty'), '') AS county,
          nullif(trim(s.responses_json->>'lastPermanentResidenceState'), '') AS state, count(*)::bigint AS guest_count
        FROM per_guest pg JOIN guest_intake_survey s ON s.guest_id = pg.guest_id
          AND s.facility_id IN (SELECT id FROM reporting_facilities)
        WHERE nullif(trim(s.responses_json->>'lastPermanentResidenceCounty'), '') IS NOT NULL GROUP BY 1, 2
    ), suspension_follow_up AS (
        SELECT s.guest_id, s.returns_on FROM guest_suspensions s JOIN per_guest pg ON pg.guest_id = s.guest_id
        WHERE s.facility_id IN (SELECT id FROM reporting_facilities) AND s.returns_on BETWEEN p_start_date AND p_end_date AND s.lifted_at IS NULL
    )
    SELECT jsonb_build_object(
      'facilityId', p_facility_id, 'startDate', p_start_date, 'endDate', p_end_date, 'daysInRange', p_end_date - p_start_date + 1,
      'reservationCount', (SELECT count(*) FROM range_reservations),
      'reservationCountsByStatus', coalesce((SELECT jsonb_object_agg(status, status_count) FROM (SELECT status, count(*)::bigint AS status_count FROM range_reservations GROUP BY status) counts), '{}'::jsonb),
      'acceptedCallInCount', (SELECT count(*) FROM range_reservations WHERE outcome = 'ACCEPTED'), 'checkedInCount', (SELECT count(*) FROM stays), 'stayCount', (SELECT count(*) FROM stays),
      'noShowCount', (SELECT count(*) FROM range_reservations WHERE status = 'NO_SHOW'), 'cancelledCount', (SELECT count(*) FROM range_reservations WHERE status IN ('CANCELLED_EARLY','CANCELLED_LATE')),
      'uniqueGuestCount', (SELECT count(DISTINCT coalesce(checked_in_guest_id, listed_guest_id)) FROM range_reservations WHERE coalesce(checked_in_guest_id, listed_guest_id) IS NOT NULL),
      'newGuestCount', (SELECT count(*) FROM per_guest pg JOIN first_stays f ON f.guest_id = pg.guest_id WHERE f.first_stay BETWEEN p_start_date AND p_end_date),
      'stayStatistics', jsonb_build_object('mean', coalesce((SELECT round(avg(stays)::numeric,2) FROM per_guest),0), 'median', coalesce((SELECT percentile_cont(.5) within group (order by stays) FROM per_guest),0), 'mode', (SELECT mode() within group (order by stays) FROM per_guest)),
      'ageStatistics', jsonb_build_object('mean', (SELECT round(avg(extract(year FROM age(p_end_date,date_of_birth)))::numeric,2) FROM per_guest WHERE date_of_birth IS NOT NULL), 'median', (SELECT percentile_cont(.5) within group (order by extract(year FROM age(p_end_date,date_of_birth))) FROM per_guest WHERE date_of_birth IS NOT NULL), 'mode', (SELECT mode() within group (order by extract(year FROM age(p_end_date,date_of_birth))::integer) FROM per_guest WHERE date_of_birth IS NOT NULL)),
      'activityCountsByType', coalesce((SELECT jsonb_object_agg(activity_type, count) FROM activity_counts), '{}'::jsonb), 'activityCount', coalesce((SELECT sum(count) FROM activity_counts), 0),
      'activityNightsByType', coalesce((SELECT jsonb_object_agg(activity_type, recorded_nights) FROM activity_counts), '{}'::jsonb), 'days', coalesce((SELECT days FROM daily_summary), '[]'::jsonb),
      'genderBreakdown', coalesce((SELECT jsonb_object_agg(gender, to_jsonb(gender_rows) - 'gender') FROM gender_rows), '{}'::jsonb),
      'stayDistribution', coalesce((SELECT jsonb_agg(jsonb_build_object('bucket', bucket, 'guestCount', guest_count, 'percentage', round(guest_count * 100.0 / nullif((SELECT count(*) FROM per_guest),0),1)) ORDER BY array_position(ARRAY['1','2-7','8-14','15-30','31-60','61-90','91-120','121-150','151-179','180+'], bucket)) FROM distributions), '[]'::jsonb),
      'returningGuestCohorts', coalesce((SELECT jsonb_agg(jsonb_build_object('year',year,'guestCount',guest_count) ORDER BY year) FROM cohorts), '[]'::jsonb),
      'surveyOrigins', coalesce((SELECT jsonb_agg(jsonb_build_object('county', county, 'state', state, 'guestCount', guest_count) ORDER BY guest_count DESC, county) FROM origins), '[]'::jsonb),
      'suspensionFollowUp', jsonb_build_object('guestsWhoseSuspensionEndedInRange', (SELECT count(DISTINCT guest_id) FROM suspension_follow_up), 'guestsWithNoLaterStayByPeriodEnd', (SELECT count(*) FROM suspension_follow_up sf WHERE NOT EXISTS (SELECT 1 FROM reservations r WHERE r.facility_id IN (SELECT id FROM reporting_facilities) AND r.checked_in_guest_id=sf.guest_id AND r.service_date > sf.returns_on AND r.service_date <= p_end_date)))
    ) INTO v_result;
    RETURN v_result;
END $$;

NOTIFY pgrst, 'reload schema';
