-- Save gender during guest creation and allow rooms to use the same standard
-- or staff-provided identity labels (up to the underlying 50-character limit).
CREATE OR REPLACE FUNCTION create_guest(p_facility_id bigint, p_guest jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_first_name text;
    v_last_name text;
    v_preferred_name text;
    v_middle_names text;
    v_gender text;
    v_new_id bigint;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'GUEST_CREATE');
    v_first_name := p_guest->>'firstName';
    v_last_name := p_guest->>'lastName';
    v_preferred_name := p_guest->>'preferredName';
    v_middle_names := p_guest->>'middleNames';
    v_gender := NULLIF(btrim(COALESCE(p_guest->>'gender', '')), '');
    IF v_first_name IS NULL OR btrim(v_first_name) = '' THEN
        PERFORM bvoa_error(400, 'Guest first name is required');
    END IF;
    IF v_gender IS NOT NULL AND length(v_gender) > 50 THEN
        PERFORM bvoa_error(400, 'Gender must be at most 50 characters');
    END IF;
    v_first_name := btrim(v_first_name);
    v_last_name := COALESCE(btrim(v_last_name), '');
    v_preferred_name := NULLIF(btrim(COALESCE(v_preferred_name, '')), '');
    v_middle_names := NULLIF(btrim(COALESCE(v_middle_names, '')), '');
    INSERT INTO guests (name, first_name, preferred_name, middle_names, last_name, gender, disability_affects_movement)
    VALUES (bvoa_compute_display_name(v_first_name, v_middle_names, v_last_name), v_first_name, v_preferred_name, v_middle_names, v_last_name, v_gender, COALESCE((p_guest->>'disabilityAffectsMovement')::boolean, false))
    RETURNING id INTO v_new_id;
    RETURN (SELECT bvoa_guest_json(g) FROM guests g WHERE g.id = v_new_id);
END;
$$;

CREATE OR REPLACE FUNCTION create_room(p_facility_id bigint, p_name text, p_gender text DEFAULT NULL, p_capacity integer DEFAULT NULL)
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
    IF NOT EXISTS (SELECT 1 FROM facility WHERE id = p_facility_id) THEN PERFORM bvoa_error(404, 'Facility not found'); END IF;
    v_name := btrim(COALESCE(p_name, ''));
    v_gender := NULLIF(btrim(COALESCE(p_gender, '')), '');
    IF v_name = '' OR length(v_name) > 255 THEN PERFORM bvoa_error(400, 'Room name is required and must be at most 255 characters'); END IF;
    IF v_gender IS NOT NULL AND length(v_gender) > 50 THEN PERFORM bvoa_error(400, 'Room gender must be at most 50 characters'); END IF;
    IF p_capacity IS NOT NULL AND p_capacity < 1 THEN PERFORM bvoa_error(400, 'Room capacity must be greater than zero'); END IF;
    INSERT INTO room (name, gender, capacity, facility_id) VALUES (v_name, v_gender, p_capacity, p_facility_id) RETURNING id INTO v_room_id;
    RETURN jsonb_build_object('id', v_room_id, 'name', v_name, 'gender', v_gender, 'capacity', p_capacity);
END;
$$;

CREATE OR REPLACE FUNCTION update_room(p_facility_id bigint, p_room_id bigint, p_name text, p_gender text DEFAULT NULL, p_capacity integer DEFAULT NULL)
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
    IF NOT FOUND THEN PERFORM bvoa_error(404, 'Room not found at this facility'); END IF;
    v_name := btrim(COALESCE(p_name, ''));
    v_gender := NULLIF(btrim(COALESCE(p_gender, '')), '');
    IF v_name = '' OR length(v_name) > 255 THEN PERFORM bvoa_error(400, 'Room name is required and must be at most 255 characters'); END IF;
    IF v_gender IS NOT NULL AND length(v_gender) > 50 THEN PERFORM bvoa_error(400, 'Room gender must be at most 50 characters'); END IF;
    IF p_capacity IS NOT NULL AND p_capacity < 1 THEN PERFORM bvoa_error(400, 'Room capacity must be greater than zero'); END IF;
    SELECT count(*) INTO v_occupant_count FROM reservations WHERE facility_id = p_facility_id AND room_id = p_room_id AND service_date = bvoa_current_service_date() AND status IN ('CHECKED_IN', 'OVERFLOW');
    IF p_capacity IS NOT NULL AND p_capacity < v_occupant_count THEN PERFORM bvoa_error(409, 'Room capacity cannot be less than the current occupancy'); END IF;
    UPDATE room SET name = v_name, gender = v_gender, capacity = p_capacity WHERE id = p_room_id AND facility_id = p_facility_id;
    RETURN jsonb_build_object('id', p_room_id, 'name', v_name, 'gender', v_gender, 'capacity', p_capacity);
END;
$$;

NOTIFY pgrst, 'reload schema';
