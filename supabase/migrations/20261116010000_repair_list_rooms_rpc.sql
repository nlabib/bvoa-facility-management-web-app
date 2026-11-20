-- The preceding room-RPC repair was applied before list_rooms was included.
-- Restore the list RPC in a new migration version so existing databases run it.
CREATE OR REPLACE FUNCTION list_rooms(p_facility_id bigint)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_service_date date := bvoa_current_service_date();
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'GUEST_READ');

    RETURN COALESCE(
        (
            SELECT jsonb_agg(
                jsonb_build_object(
                    'id', r.id,
                    'name', r.name,
                    'gender', r.gender,
                    'capacity', r.capacity,
                    'occupancyCount', (
                        SELECT count(*)
                        FROM reservations res
                        WHERE res.facility_id = p_facility_id
                          AND res.room_id = r.id
                          AND res.service_date = v_service_date
                          AND res.status IN ('CHECKED_IN', 'OVERFLOW')
                    )
                )
                ORDER BY lower(r.name), r.id
            )
            FROM room r
            WHERE r.facility_id = p_facility_id
        ),
        '[]'::jsonb
    );
END;
$$;

REVOKE EXECUTE ON FUNCTION list_rooms(bigint) FROM PUBLIC;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        REVOKE EXECUTE ON FUNCTION list_rooms(bigint) FROM anon;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        GRANT EXECUTE ON FUNCTION list_rooms(bigint) TO authenticated;
    END IF;
END;
$$;

NOTIFY pgrst, 'reload schema';
