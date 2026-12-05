-- Keep the clock lookup separate from the date calculation so the noon
-- Eastern rollover can be tested at both standard and daylight time.
CREATE FUNCTION bvoa_service_date_at(p_instant timestamptz)
RETURNS date LANGUAGE sql IMMUTABLE STRICT SET search_path = public AS $$
    SELECT CASE WHEN (p_instant AT TIME ZONE 'America/New_York')::time < TIME '12:00'
        THEN (p_instant AT TIME ZONE 'America/New_York')::date - 1
        ELSE (p_instant AT TIME ZONE 'America/New_York')::date END
$$;

CREATE OR REPLACE FUNCTION bvoa_current_service_date()
RETURNS date LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
    SELECT bvoa_service_date_at(now())
$$;
