-- Facility creation is restricted to staff who already hold an enabled ADMIN
-- role at a facility, as in the former service. The grant is atomic with the
-- new facility so it cannot be created without an administrator.
CREATE OR REPLACE FUNCTION can_create_facility()
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_staff_id bigint := bvoa_current_staff_id();
BEGIN
    RETURN EXISTS (SELECT 1 FROM facility_staff_roles fsr JOIN roles r ON r.id=fsr.role_id WHERE fsr.staff_user_id=v_staff_id AND r.code='ADMIN' AND r.enabled);
END;
$$;

CREATE OR REPLACE FUNCTION get_facility(p_facility_id bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_facility facility%ROWTYPE; v_rooms jsonb; v_capacity bigint;
BEGIN
    PERFORM bvoa_require_permission(p_facility_id, 'FACILITY_CONFIGURE');
    SELECT * INTO v_facility FROM facility WHERE id=p_facility_id;
    IF NOT FOUND THEN PERFORM bvoa_error(404, 'Facility not found'); END IF;
    SELECT COALESCE(jsonb_agg(jsonb_build_object('id',id,'name',name,'gender',gender,'capacity',capacity) ORDER BY id),'[]'::jsonb), COALESCE(sum(capacity),0)
      INTO v_rooms, v_capacity FROM room WHERE facility_id=p_facility_id;
    RETURN jsonb_build_object('id',v_facility.id,'name',v_facility.name,'address',v_facility.address,'capacity',v_capacity,'rooms',v_rooms);
END;
$$;

CREATE OR REPLACE FUNCTION create_facility(p_name text, p_address text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
    v_staff_id bigint := bvoa_current_staff_id();
    v_role_id bigint;
    v_facility facility%ROWTYPE;
    v_name text := btrim(COALESCE(p_name, ''));
    v_address text := NULLIF(btrim(COALESCE(p_address, '')), '');
BEGIN
    SELECT r.id INTO v_role_id FROM facility_staff_roles fsr
    JOIN roles r ON r.id = fsr.role_id AND r.code = 'ADMIN' AND r.enabled
    WHERE fsr.staff_user_id = v_staff_id LIMIT 1;
    IF v_role_id IS NULL THEN PERFORM bvoa_error(403, 'An administrator role is required to create a facility'); END IF;
    IF v_name = '' OR length(v_name) > 255 THEN PERFORM bvoa_error(400, 'Facility name is required and must be at most 255 characters'); END IF;
    IF length(v_address) > 255 THEN PERFORM bvoa_error(400, 'Facility address must be at most 255 characters'); END IF;
    INSERT INTO facility (name, address) VALUES (v_name, v_address) RETURNING * INTO v_facility;
    INSERT INTO facility_staff_roles (staff_user_id, facility_id, role_id) VALUES (v_staff_id, v_facility.id, v_role_id);
    RETURN jsonb_build_object('id', v_facility.id, 'name', v_facility.name, 'address', v_facility.address, 'capacity', 0, 'rooms', '[]'::jsonb);
END;
$$;

-- Serialize room-name checks per facility without imposing a unique index that
-- could prevent deployment on databases with pre-existing duplicate names.
CREATE OR REPLACE FUNCTION create_room(p_facility_id bigint, p_name text, p_gender text DEFAULT NULL, p_capacity integer DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_name text := btrim(COALESCE(p_name, '')); v_gender text := NULLIF(btrim(COALESCE(p_gender, '')), ''); v_id bigint;
BEGIN
    PERFORM bvoa_require_permission(p_facility_id, 'FACILITY_CONFIGURE');
    IF NOT EXISTS (SELECT 1 FROM facility WHERE id=p_facility_id) THEN PERFORM bvoa_error(404, 'Facility not found'); END IF;
    IF v_name = '' OR length(v_name)>255 THEN PERFORM bvoa_error(400, 'Room name is required and must be at most 255 characters'); END IF;
    IF length(v_gender)>50 THEN PERFORM bvoa_error(400, 'Room gender must be at most 50 characters'); END IF;
    IF p_capacity IS NOT NULL AND p_capacity < 1 THEN PERFORM bvoa_error(400, 'Room capacity must be greater than zero'); END IF;
    PERFORM pg_advisory_xact_lock(hashtextextended('bvoa-room-name:' || p_facility_id::text, 0));
    IF EXISTS (SELECT 1 FROM room WHERE facility_id=p_facility_id AND lower(btrim(name))=lower(v_name)) THEN PERFORM bvoa_error(409, 'Room names must be unique within a facility'); END IF;
    INSERT INTO room (name, gender, capacity, facility_id) VALUES (v_name, v_gender, p_capacity, p_facility_id) RETURNING id INTO v_id;
    RETURN jsonb_build_object('id', v_id, 'name', v_name, 'gender', v_gender, 'capacity', p_capacity);
END;
$$;

CREATE OR REPLACE FUNCTION update_room(p_facility_id bigint, p_room_id bigint, p_name text, p_gender text DEFAULT NULL, p_capacity integer DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_name text := btrim(COALESCE(p_name, '')); v_gender text := NULLIF(btrim(COALESCE(p_gender, '')), ''); v_occupancy integer;
BEGIN
    PERFORM bvoa_require_permission(p_facility_id, 'FACILITY_CONFIGURE');
    PERFORM pg_advisory_xact_lock(hashtextextended('bvoa-room-name:' || p_facility_id::text, 0));
    PERFORM 1 FROM room WHERE id=p_room_id AND facility_id=p_facility_id FOR UPDATE;
    IF NOT FOUND THEN PERFORM bvoa_error(404, 'Room not found at this facility'); END IF;
    IF v_name = '' OR length(v_name)>255 THEN PERFORM bvoa_error(400, 'Room name is required and must be at most 255 characters'); END IF;
    IF length(v_gender)>50 THEN PERFORM bvoa_error(400, 'Room gender must be at most 50 characters'); END IF;
    IF p_capacity IS NOT NULL AND p_capacity < 1 THEN PERFORM bvoa_error(400, 'Room capacity must be greater than zero'); END IF;
    IF EXISTS (SELECT 1 FROM room WHERE facility_id=p_facility_id AND id<>p_room_id AND lower(btrim(name))=lower(v_name)) THEN PERFORM bvoa_error(409, 'Room names must be unique within a facility'); END IF;
    SELECT count(*) INTO v_occupancy FROM reservations WHERE facility_id=p_facility_id AND room_id=p_room_id AND service_date=bvoa_current_service_date() AND status IN ('CHECKED_IN','OVERFLOW');
    IF p_capacity IS NOT NULL AND p_capacity < v_occupancy THEN PERFORM bvoa_error(409, 'Room capacity cannot be less than the current occupancy'); END IF;
    UPDATE room SET name=v_name, gender=v_gender, capacity=p_capacity WHERE id=p_room_id AND facility_id=p_facility_id;
    RETURN jsonb_build_object('id', p_room_id, 'name', v_name, 'gender', v_gender, 'capacity', p_capacity);
END;
$$;

REVOKE EXECUTE ON FUNCTION create_facility(text, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION can_create_facility() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION get_facility(bigint) FROM PUBLIC;
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN REVOKE EXECUTE ON FUNCTION create_facility(text, text), can_create_facility(), get_facility(bigint) FROM anon; END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN GRANT EXECUTE ON FUNCTION create_facility(text, text), can_create_facility(), get_facility(bigint) TO authenticated; END IF;
END $$;
NOTIFY pgrst, 'reload schema';
