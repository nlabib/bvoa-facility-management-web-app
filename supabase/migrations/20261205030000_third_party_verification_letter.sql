-- Third-party verification letter (issue #101): a printable letter confirming
-- the nights a guest stayed at this facility, for housing programs, benefits
-- offices and employers. Counts the same statuses as get_guest_stay_history.
CREATE OR REPLACE FUNCTION get_verification_letter(
    p_facility_id bigint,
    p_guest_id bigint,
    p_from date DEFAULT NULL,
    p_to date DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_guest guests%ROWTYPE;
    v_facility facility%ROWTYPE;
    v_today date := (now() AT TIME ZONE 'America/New_York')::date;
    v_to date := COALESCE(p_to, (now() AT TIME ZONE 'America/New_York')::date);
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'GUEST_READ');

    IF p_from IS NOT NULL AND p_from > v_to THEN
        PERFORM bvoa_error(400, 'The start date must be on or before the end date');
    END IF;

    SELECT * INTO v_guest FROM guests WHERE id = p_guest_id AND merged_into_guest_id IS NULL;
    IF NOT FOUND THEN
        PERFORM bvoa_error(404, 'Active guest profile not found');
    END IF;
    SELECT * INTO v_facility FROM facility WHERE id = p_facility_id;

    RETURN (
        WITH nights AS (
            SELECT DISTINCT r.service_date AS night
            FROM reservations r
            WHERE r.facility_id = p_facility_id
              AND r.checked_in_guest_id = p_guest_id
              AND r.status IN ('CHECKED_IN', 'OVERFLOW', 'CHECKED_OUT', 'LEFT_EARLY', 'LEFT_LATE')
              AND (p_from IS NULL OR r.service_date >= p_from)
              AND r.service_date <= v_to
        ),
        -- Consecutive nights collapse into one period ("gaps and islands").
        periods AS (
            SELECT min(night) AS first_night, max(night) AS last_night, count(*)::int AS nights
            FROM (SELECT night, night - (row_number() OVER (ORDER BY night))::int AS grp FROM nights) n
            GROUP BY grp
        )
        SELECT jsonb_build_object(
            'facilityName', v_facility.name,
            'facilityAddress', v_facility.address,
            'guestId', v_guest.id,
            'guestName', COALESCE(NULLIF(btrim(concat_ws(' ', v_guest.first_name, v_guest.middle_names, v_guest.last_name)), ''), v_guest.name),
            'dateOfBirth', v_guest.date_of_birth::text,
            'from', p_from::text,
            'to', v_to::text,
            'issuedOn', v_today::text,
            'issuedBy', (SELECT email FROM staff_users WHERE id = v_staff_id),
            'totalNights', (SELECT count(*)::int FROM nights),
            'firstNight', (SELECT min(night)::text FROM nights),
            'lastNight', (SELECT max(night)::text FROM nights),
            'periods', COALESCE((
                SELECT jsonb_agg(jsonb_build_object(
                    'from', first_night::text, 'to', last_night::text, 'nights', nights
                ) ORDER BY first_night)
                FROM periods
            ), '[]'::jsonb)
        )
    );
END;
$$;

REVOKE ALL ON FUNCTION get_verification_letter(bigint, bigint, date, date) FROM PUBLIC;
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        REVOKE ALL ON FUNCTION get_verification_letter(bigint, bigint, date, date) FROM anon;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        GRANT EXECUTE ON FUNCTION get_verification_letter(bigint, bigint, date, date) TO authenticated;
    END IF;
END;
$$;
