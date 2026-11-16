-- Restore room edit/delete RPCs skipped when legacy migrations shared the
-- original room-management migration version.
CREATE OR REPLACE FUNCTION update_room(
    p_facility_id bigint,
    p_room_id bigint,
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
    v_room room%ROWTYPE;
    v_occupant_count integer;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'FACILITY_CONFIGURE');

    SELECT * INTO v_room
    FROM room
    WHERE id = p_room_id AND facility_id = p_facility_id
    FOR UPDATE;

    IF NOT FOUND THEN
        PERFORM bvoa_error(404, 'Room not found at this facility');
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

    SELECT COUNT(*) INTO v_occupant_count
    FROM reservations
    WHERE facility_id = p_facility_id
      AND room_id = p_room_id
      AND service_date = bvoa_current_service_date()
      AND status IN ('CHECKED_IN', 'OVERFLOW');

    IF p_capacity IS NOT NULL AND p_capacity < v_occupant_count THEN
        PERFORM bvoa_error(409, 'Room capacity cannot be less than the current occupancy');
    END IF;

    UPDATE room
    SET name = v_name, gender = v_gender, capacity = p_capacity
    WHERE id = p_room_id AND facility_id = p_facility_id;

    RETURN jsonb_build_object(
        'id', p_room_id,
        'name', v_name,
        'gender', v_gender,
        'capacity', p_capacity
    );
END;
$$;

CREATE OR REPLACE FUNCTION delete_room(
    p_facility_id bigint,
    p_room_id bigint
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'FACILITY_CONFIGURE');

    PERFORM 1
    FROM room
    WHERE id = p_room_id AND facility_id = p_facility_id
    FOR UPDATE;

    IF NOT FOUND THEN
        PERFORM bvoa_error(404, 'Room not found at this facility');
    END IF;

    IF EXISTS (SELECT 1 FROM bed WHERE room_id = p_room_id)
       OR EXISTS (SELECT 1 FROM reservations WHERE room_id = p_room_id) THEN
        PERFORM bvoa_error(409, 'Room cannot be deleted while beds or guest stays are linked to it');
    END IF;

    DELETE FROM room WHERE id = p_room_id AND facility_id = p_facility_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION update_room(bigint, bigint, text, text, integer) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION delete_room(bigint, bigint) FROM PUBLIC;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        REVOKE EXECUTE ON FUNCTION update_room(bigint, bigint, text, text, integer) FROM anon;
        REVOKE EXECUTE ON FUNCTION delete_room(bigint, bigint) FROM anon;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        GRANT EXECUTE ON FUNCTION update_room(bigint, bigint, text, text, integer) TO authenticated;
        GRANT EXECUTE ON FUNCTION delete_room(bigint, bigint) TO authenticated;
    END IF;
END;
$$;

NOTIFY pgrst, 'reload schema';
