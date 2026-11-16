-- Keep room gender options aligned with guest profile options.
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
            WHEN 'non-binary' THEN v_gender := 'Non-binary';
            WHEN 'prefer not to say' THEN v_gender := 'Prefer not to say';
            ELSE PERFORM bvoa_error(400, 'Room gender must be Female, Male, Non-binary, or Prefer not to say');
        END CASE;
    END IF;
    IF p_capacity IS NOT NULL AND p_capacity < 1 THEN
        PERFORM bvoa_error(400, 'Room capacity must be greater than zero');
    END IF;
    INSERT INTO room (name, gender, capacity, facility_id)
    VALUES (v_name, v_gender, p_capacity, p_facility_id)
    RETURNING id INTO v_room_id;
    RETURN jsonb_build_object('id', v_room_id, 'name', v_name, 'gender', v_gender, 'capacity', p_capacity);
END;
$$;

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
    SELECT * INTO v_room FROM room WHERE id = p_room_id AND facility_id = p_facility_id FOR UPDATE;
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
            WHEN 'non-binary' THEN v_gender := 'Non-binary';
            WHEN 'prefer not to say' THEN v_gender := 'Prefer not to say';
            ELSE PERFORM bvoa_error(400, 'Room gender must be Female, Male, Non-binary, or Prefer not to say');
        END CASE;
    END IF;
    IF p_capacity IS NOT NULL AND p_capacity < 1 THEN
        PERFORM bvoa_error(400, 'Room capacity must be greater than zero');
    END IF;
    SELECT COUNT(*) INTO v_occupant_count FROM reservations
    WHERE facility_id = p_facility_id AND room_id = p_room_id
      AND service_date = bvoa_current_service_date() AND status IN ('CHECKED_IN', 'OVERFLOW');
    IF p_capacity IS NOT NULL AND p_capacity < v_occupant_count THEN
        PERFORM bvoa_error(409, 'Room capacity cannot be less than the current occupancy');
    END IF;
    UPDATE room SET name = v_name, gender = v_gender, capacity = p_capacity
    WHERE id = p_room_id AND facility_id = p_facility_id;
    RETURN jsonb_build_object('id', p_room_id, 'name', v_name, 'gender', v_gender, 'capacity', p_capacity);
END;
$$;

NOTIFY pgrst, 'reload schema';
