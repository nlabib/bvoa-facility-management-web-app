-- Facility-managed events replace the former hard-coded client activity list.
CREATE TABLE IF NOT EXISTS facility_events (
    id BIGSERIAL PRIMARY KEY,
    facility_id BIGINT NOT NULL REFERENCES facility(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    days_of_week SMALLINT[] NOT NULL,
    attendance_mode TEXT NOT NULL,
    scheduled_time TIME,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT facility_events_name_not_blank CHECK (btrim(name) <> ''),
    CONSTRAINT facility_events_days_valid CHECK (cardinality(days_of_week) > 0 AND days_of_week <@ ARRAY[0,1,2,3,4,5,6]::smallint[]),
    CONSTRAINT facility_events_mode_valid CHECK (attendance_mode IN ('AUTOMATIC', 'MANUAL')),
    CONSTRAINT facility_events_time_matches_mode CHECK ((attendance_mode = 'AUTOMATIC' AND scheduled_time IS NOT NULL) OR (attendance_mode = 'MANUAL' AND scheduled_time IS NULL)),
    CONSTRAINT facility_events_unique_name UNIQUE (facility_id, name)
);

CREATE OR REPLACE FUNCTION bvoa_event_json(e facility_events)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('id', e.id, 'name', e.name, 'active', e.active,
    'daysOfWeek', e.days_of_week, 'attendanceMode', e.attendance_mode,
    'scheduledTime', to_char(e.scheduled_time, 'HH24:MI'));
$$;

CREATE OR REPLACE FUNCTION bvoa_apply_automatic_event_attendance(p_facility_id bigint, p_date date)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_service_date date;
BEGIN
  v_service_date := CASE WHEN extract(hour FROM now() AT TIME ZONE 'America/New_York') >= 12
    THEN (now() AT TIME ZONE 'America/New_York')::date ELSE (now() AT TIME ZONE 'America/New_York')::date - 1 END;
  IF p_date <> v_service_date THEN RETURN; END IF;
  INSERT INTO activities (guest_id, facility_id, activity_type, recorded_at)
  SELECT r.checked_in_guest_id, e.facility_id, e.name,
    (p_date::timestamp + e.scheduled_time) AT TIME ZONE 'America/New_York'
  FROM facility_events e
  JOIN reservations r ON r.facility_id = e.facility_id AND r.service_date = p_date
    AND r.status IN ('CHECKED_IN', 'OVERFLOW') AND r.checked_in_guest_id IS NOT NULL
  WHERE e.facility_id = p_facility_id AND e.active AND e.attendance_mode = 'AUTOMATIC'
    AND extract(dow FROM p_date)::smallint = ANY(e.days_of_week)
    AND (now() AT TIME ZONE 'America/New_York')::time >= e.scheduled_time
    AND NOT EXISTS (SELECT 1 FROM activities a WHERE a.guest_id = r.checked_in_guest_id
      AND a.facility_id = e.facility_id AND lower(a.activity_type) = lower(e.name)
      AND a.recorded_at >= (p_date::timestamp AT TIME ZONE 'America/New_York')
      AND a.recorded_at < ((p_date + 1)::timestamp AT TIME ZONE 'America/New_York'));
END;
$$;

CREATE OR REPLACE FUNCTION list_facility_events(p_facility_id bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM bvoa_require_permission(p_facility_id, 'FACILITY_CONFIGURE');
  RETURN coalesce((SELECT jsonb_agg(bvoa_event_json(e) ORDER BY e.name) FROM facility_events e WHERE e.facility_id = p_facility_id), '[]'::jsonb);
END;
$$;

CREATE OR REPLACE FUNCTION list_active_manual_events(p_facility_id bigint, p_date date)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM bvoa_require_permission(p_facility_id, 'GUEST_READ');
  RETURN coalesce((SELECT jsonb_agg(bvoa_event_json(e) ORDER BY e.name) FROM facility_events e
    WHERE e.facility_id = p_facility_id AND e.active AND e.attendance_mode = 'MANUAL'
      AND extract(dow FROM p_date)::smallint = ANY(e.days_of_week)), '[]'::jsonb);
END;
$$;

CREATE OR REPLACE FUNCTION create_facility_event(p_facility_id bigint, p_event jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_event facility_events%ROWTYPE; v_days smallint[]; v_mode text; v_time time; v_name text;
BEGIN
  PERFORM bvoa_require_permission(p_facility_id, 'FACILITY_CONFIGURE');
  v_name := btrim(coalesce(p_event->>'name', ''));
  v_mode := upper(coalesce(p_event->>'attendanceMode', ''));
  SELECT array_agg(value::smallint ORDER BY value::smallint) INTO v_days FROM jsonb_array_elements_text(coalesce(p_event->'daysOfWeek', '[]'::jsonb));
  v_time := nullif(p_event->>'scheduledTime', '')::time;
  IF v_name = '' OR v_days IS NULL OR v_mode NOT IN ('AUTOMATIC', 'MANUAL') OR (v_mode = 'AUTOMATIC' AND v_time IS NULL) OR (v_mode = 'MANUAL' AND v_time IS NOT NULL) THEN
    PERFORM bvoa_error(400, 'Provide a name, at least one weekday, and a time only for automatic attendance');
  END IF;
  INSERT INTO facility_events (facility_id, name, active, days_of_week, attendance_mode, scheduled_time)
    VALUES (p_facility_id, v_name, coalesce((p_event->>'active')::boolean, true), v_days, v_mode, v_time) RETURNING * INTO v_event;
  RETURN bvoa_event_json(v_event);
END;
$$;

CREATE OR REPLACE FUNCTION update_facility_event(p_facility_id bigint, p_event_id bigint, p_event jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_event facility_events%ROWTYPE; v_days smallint[]; v_mode text; v_time time; v_name text;
BEGIN
  PERFORM bvoa_require_permission(p_facility_id, 'FACILITY_CONFIGURE');
  v_name := btrim(coalesce(p_event->>'name', '')); v_mode := upper(coalesce(p_event->>'attendanceMode', ''));
  SELECT array_agg(value::smallint ORDER BY value::smallint) INTO v_days FROM jsonb_array_elements_text(coalesce(p_event->'daysOfWeek', '[]'::jsonb));
  v_time := nullif(p_event->>'scheduledTime', '')::time;
  IF v_name = '' OR v_days IS NULL OR v_mode NOT IN ('AUTOMATIC', 'MANUAL') OR (v_mode = 'AUTOMATIC' AND v_time IS NULL) OR (v_mode = 'MANUAL' AND v_time IS NOT NULL) THEN PERFORM bvoa_error(400, 'Provide a name, at least one weekday, and a time only for automatic attendance'); END IF;
  UPDATE facility_events SET name=v_name, active=coalesce((p_event->>'active')::boolean, true), days_of_week=v_days, attendance_mode=v_mode, scheduled_time=v_time, updated_at=now()
    WHERE id=p_event_id AND facility_id=p_facility_id RETURNING * INTO v_event;
  IF NOT FOUND THEN PERFORM bvoa_error(404, 'Event not found'); END IF;
  RETURN bvoa_event_json(v_event);
END;
$$;

CREATE OR REPLACE FUNCTION delete_facility_event(p_facility_id bigint, p_event_id bigint)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM bvoa_require_permission(p_facility_id, 'FACILITY_CONFIGURE');
  DELETE FROM facility_events WHERE id=p_event_id AND facility_id=p_facility_id;
  IF NOT FOUND THEN PERFORM bvoa_error(404, 'Event not found'); END IF;
END;
$$;

CREATE OR REPLACE FUNCTION list_activities_on(p_facility_id bigint, p_date date)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM bvoa_require_permission(p_facility_id, 'GUEST_READ');
  PERFORM bvoa_apply_automatic_event_attendance(p_facility_id, p_date);
  RETURN coalesce((SELECT jsonb_agg(bvoa_activity_json(a) ORDER BY a.recorded_at DESC, a.id DESC) FROM activities a
    WHERE a.facility_id=p_facility_id AND a.recorded_at >= (p_date::timestamp AT TIME ZONE 'America/New_York')
      AND a.recorded_at < ((p_date + 1)::timestamp AT TIME ZONE 'America/New_York')), '[]'::jsonb);
END;
$$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    GRANT EXECUTE ON FUNCTION list_facility_events(bigint), list_active_manual_events(bigint, date), create_facility_event(bigint, jsonb), update_facility_event(bigint, bigint, jsonb), delete_facility_event(bigint, bigint), list_activities_on(bigint, date) TO authenticated;
  END IF;
END;
$$;
