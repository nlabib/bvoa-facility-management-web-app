-- Reassert room RPCs after local migration-history repairs and reload
-- PostgREST's schema cache so the functions are immediately discoverable.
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
                    'id', room.id,
                    'name', room.name,
                    'gender', room.gender,
                    'capacity', room.capacity,
                    'occupancyCount', (
                        SELECT count(*)
                        FROM reservations reservation
                        WHERE reservation.facility_id = p_facility_id
                          AND reservation.room_id = room.id
                          AND reservation.service_date = v_service_date
                          AND reservation.status IN ('CHECKED_IN', 'OVERFLOW')
                    )
                )
                ORDER BY lower(room.name), room.id
            )
            FROM room
            WHERE room.facility_id = p_facility_id
        ),
        '[]'::jsonb
    );
END;
$$;

CREATE OR REPLACE FUNCTION create_room(
    p_facility_id bigint,
    p_name text,
    p_gender text DEFAULT NULL,
    p_capacity integer DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_name text;
    v_gender text;
    v_room_id bigint;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'FACILITY_CONFIGURE');

    IF NOT EXISTS (SELECT 1 FROM facility WHERE id = p_facility_id) THEN
        PERFORM bvoa_error(404, 'Facility not found');
    END IF;

    v_name := btrim(COALESCE(p_name, ''));
    IF v_name = '' OR length(v_name) > 255 THEN
        PERFORM bvoa_error(400, 'Room name is required and must be at most 255 characters');
    END IF;

    v_gender := NULLIF(btrim(COALESCE(p_gender, '')), '');
    IF v_gender IS NOT NULL THEN
        CASE lower(v_gender)
            WHEN 'male' THEN v_gender := 'Male';
            WHEN 'female' THEN v_gender := 'Female';
            WHEN 'non-binary' THEN v_gender := 'Non-Binary';
            ELSE PERFORM bvoa_error(400, 'Room gender must be Male, Female, or Non-Binary');
        END CASE;
    END IF;

    IF p_capacity IS NOT NULL AND p_capacity < 1 THEN
        PERFORM bvoa_error(400, 'Room capacity must be greater than zero');
    END IF;

    INSERT INTO room (name, gender, capacity, facility_id)
    VALUES (v_name, v_gender, p_capacity, p_facility_id)
    RETURNING id INTO v_room_id;

    RETURN jsonb_build_object(
        'id', v_room_id,
        'name', v_name,
        'gender', v_gender,
        'capacity', p_capacity
    );
END;
$$;

REVOKE EXECUTE ON FUNCTION list_rooms(bigint) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION create_room(bigint, text, text, integer) FROM PUBLIC;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        REVOKE EXECUTE ON FUNCTION list_rooms(bigint) FROM anon;
        REVOKE EXECUTE ON FUNCTION create_room(bigint, text, text, integer) FROM anon;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        GRANT EXECUTE ON FUNCTION list_rooms(bigint) TO authenticated;
        GRANT EXECUTE ON FUNCTION create_room(bigint, text, text, integer) TO authenticated;
    END IF;
END;
$$;

NOTIFY pgrst, 'reload schema';
