-- Quick view of who is suspended right now (issue #90), shown on the Dashboard.
-- Same "active" rule as list_active_suspensions: not lifted, already started,
-- and not yet past its return date (indefinite suspensions have none).
CREATE OR REPLACE FUNCTION list_suspended_guests(p_facility_id bigint)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_today date;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'GUEST_READ');
    v_today := (now() AT TIME ZONE 'America/New_York')::date;
    RETURN COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
            'guest', bvoa_guest_json(g),
            'reason', s.reason,
            'startsOn', s.starts_on::text,
            'returnsOn', s.returns_on::text
        ) ORDER BY s.returns_on ASC NULLS LAST, g.id)
        FROM (
            -- A guest with overlapping suspensions is listed once, under the
            -- one that ends last.
            SELECT DISTINCT ON (guest_id) guest_id, reason, starts_on, returns_on
            FROM guest_suspensions
            WHERE facility_id = p_facility_id
              AND lifted_at IS NULL
              AND starts_on <= v_today
              AND (returns_on IS NULL OR returns_on > v_today)
            ORDER BY guest_id, returns_on DESC NULLS FIRST, id DESC
        ) s
        JOIN guests g ON g.id = s.guest_id
        WHERE g.merged_into_guest_id IS NULL
    ), '[]'::jsonb);
END;
$$;

-- Only signed-in staff may call it; the function checks GUEST_READ itself.
REVOKE ALL ON FUNCTION list_suspended_guests(bigint) FROM PUBLIC;
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        REVOKE ALL ON FUNCTION list_suspended_guests(bigint) FROM anon;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        GRANT EXECUTE ON FUNCTION list_suspended_guests(bigint) TO authenticated;
    END IF;
END;
$$;
