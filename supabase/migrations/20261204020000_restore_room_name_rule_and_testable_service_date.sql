-- Found while porting the Java tests to Supabase (issue #87).
--
-- 1. Room names must be unique within a facility, ignoring case and spaces.
--    The Java API refused a duplicate with 409 (FacilityManagementTests), but
--    the Supabase create_room and update_room accepted it. The rule is checked
--    in the functions rather than with a unique index, so existing duplicate
--    rooms (if any) do not stop this migration.
--
-- 2. The guest-list "service date" rule (a new day's list opens at 12:00 PM
--    Eastern) moves into bvoa_service_date_at(timestamp) so tests can check
--    the noon and daylight-saving boundaries (GuestListServiceDateTests).
--    bvoa_current_service_date() behaves exactly as before.

CREATE OR REPLACE FUNCTION bvoa_service_date_at(p_at timestamptz)
RETURNS date
LANGUAGE sql
STABLE
AS $$
    SELECT CASE
        WHEN EXTRACT(HOUR FROM p_at AT TIME ZONE 'America/New_York') < 12
            THEN (p_at AT TIME ZONE 'America/New_York')::date - 1
        ELSE (p_at AT TIME ZONE 'America/New_York')::date
    END
$$;

CREATE OR REPLACE FUNCTION bvoa_current_service_date()
RETURNS date
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    RETURN bvoa_service_date_at(now());
END;
$$;

-- Internal helper: not callable by any client (see 20261204010000).
REVOKE EXECUTE ON FUNCTION bvoa_service_date_at(timestamptz) FROM PUBLIC;
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        REVOKE EXECUTE ON FUNCTION bvoa_service_date_at(timestamptz) FROM anon;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        REVOKE EXECUTE ON FUNCTION bvoa_service_date_at(timestamptz) FROM authenticated;
    END IF;
END;
$$;

CREATE OR REPLACE FUNCTION create_room(p_facility_id bigint, p_name text, p_gender text DEFAULT NULL::text, p_capacity integer DEFAULT NULL::integer)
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
    IF EXISTS (SELECT 1 FROM room WHERE facility_id = p_facility_id AND lower(btrim(name)) = lower(v_name)) THEN
        PERFORM bvoa_error(409, 'A room with that name already exists at this facility');
    END IF;
    INSERT INTO room (name, gender, capacity, facility_id) VALUES (v_name, v_gender, p_capacity, p_facility_id) RETURNING id INTO v_room_id;
    RETURN jsonb_build_object('id', v_room_id, 'name', v_name, 'gender', v_gender, 'capacity', p_capacity);
END;
$$;

CREATE OR REPLACE FUNCTION update_room(p_facility_id bigint, p_room_id bigint, p_name text, p_gender text DEFAULT NULL::text, p_capacity integer DEFAULT NULL::integer)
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
    IF EXISTS (SELECT 1 FROM room WHERE facility_id = p_facility_id AND id <> p_room_id AND lower(btrim(name)) = lower(v_name)) THEN
        PERFORM bvoa_error(409, 'A room with that name already exists at this facility');
    END IF;
    SELECT count(*) INTO v_occupant_count FROM reservations WHERE facility_id = p_facility_id AND room_id = p_room_id AND service_date = bvoa_current_service_date() AND status IN ('CHECKED_IN', 'OVERFLOW');
    IF p_capacity IS NOT NULL AND p_capacity < v_occupant_count THEN PERFORM bvoa_error(409, 'Room capacity cannot be less than the current occupancy'); END IF;
    UPDATE room SET name = v_name, gender = v_gender, capacity = p_capacity WHERE id = p_room_id AND facility_id = p_facility_id;
    RETURN jsonb_build_object('id', p_room_id, 'name', v_name, 'gender', v_gender, 'capacity', p_capacity);
END;
$$;
