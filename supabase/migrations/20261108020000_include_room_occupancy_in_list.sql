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

NOTIFY pgrst, 'reload schema';
