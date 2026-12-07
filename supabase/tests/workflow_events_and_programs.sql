-- WF-09, WF-11 and WF-12: event scheduling and program membership lifecycle.
BEGIN;
INSERT INTO facility (id, name) VALUES (98593, 'Workflow coverage');
INSERT INTO staff_users (id, email, enabled) VALUES
  (98593, 'workflow-admin@example.test', true), (98594, 'workflow-staff@example.test', true);
INSERT INTO roles (id, code, display_name, enabled) VALUES
  (98593, 'WORKFLOW_COVERAGE_ADMIN', 'Workflow admin', true),
  (98594, 'WORKFLOW_COVERAGE_STAFF', 'Workflow staff', true);
INSERT INTO role_permissions (role_id, permission_id)
  SELECT 98593, id FROM permissions WHERE code IN ('FACILITY_CONFIGURE', 'GUEST_READ', 'GUEST_CREATE', 'PROGRAM_MANAGE', 'PROGRAM_PARTICIPATION_MANAGE', 'RESERVATION_CREATE', 'RESERVATION_UPDATE', 'BIN_ASSIGN', 'ACTIVITY_CREATE');
INSERT INTO role_permissions (role_id, permission_id)
  SELECT 98594, id FROM permissions WHERE code = 'GUEST_READ';
INSERT INTO facility_staff_roles (staff_user_id, facility_id, role_id) VALUES
  (98593, 98593, 98593), (98594, 98593, 98594);
INSERT INTO storage_bin (facility_id, bin_number) VALUES (98593, 1);
SELECT set_config('request.jwt.claims', '{"email":"workflow-admin@example.test"}', true);
DO $$
DECLARE
  v_event bigint; v_auto_event bigint; v_program bigint; v_guest bigint; v_membership bigint;
  v_other bigint; v_reservation bigint; v_other_reservation bigint; v_bin bigint;
  v_date date := bvoa_current_service_date();
  v_failed boolean := false;
BEGIN
  v_event := (create_facility_event(98593, '{"name":"Monday meal","active":true,"daysOfWeek":[1],"attendanceMode":"MANUAL"}')->>'id')::bigint;
  IF NOT list_active_manual_events(98593, '2026-12-07') @> '[{"name":"Monday meal"}]'::jsonb
     OR list_active_manual_events(98593, '2026-12-08') @> '[{"name":"Monday meal"}]'::jsonb THEN
    RAISE EXCEPTION 'Event schedule was not applied';
  END IF;
  PERFORM update_facility_event(98593, v_event, '{"name":"Monday meal","active":false,"daysOfWeek":[1],"attendanceMode":"MANUAL"}');
  IF list_active_manual_events(98593, '2026-12-07') @> '[{"name":"Monday meal"}]'::jsonb THEN
    RAISE EXCEPTION 'Inactive event was shown';
  END IF;
  PERFORM delete_facility_event(98593, v_event);

  v_program := (create_partner_program(98593, 'WORKFLOW_PROGRAM', 'Workflow program', '', 'INTERNAL', 1)->>'id')::bigint;
  v_guest := (create_guest(98593, '{"firstName":"Program","lastName":"Guest"}')->>'id')::bigint;
  v_membership := (record_program_participation(98593, v_program, v_guest, v_date)->>'id')::bigint;
  IF NOT EXISTS (SELECT 1 FROM program_participations WHERE id = v_membership AND ended_on IS NULL) THEN
    RAISE EXCEPTION 'Program enrollment was not recorded';
  END IF;
  SELECT id INTO v_bin FROM storage_bin WHERE facility_id = 98593 AND program_id = v_program;
  v_other := (create_guest(98593, '{"firstName":"Other","lastName":"Guest"}')->>'id')::bigint;
  v_reservation := (create_reservation(98593, v_date, 'Program Guest', v_guest)->>'reservationId')::bigint;
  v_other_reservation := (create_reservation(98593, v_date, 'Other Guest', v_other)->>'reservationId')::bigint;
  PERFORM update_reservation_status(98593, v_reservation, 'CHECKED_IN');
  PERFORM update_reservation_status(98593, v_other_reservation, 'CHECKED_IN');
  BEGIN
    PERFORM update_reservation_bin(98593, v_other_reservation, v_bin);
  EXCEPTION WHEN unique_violation THEN
    IF SQLERRM <> 'This bin is reserved for its program' THEN RAISE; END IF;
    v_failed := true;
  END;
  IF NOT v_failed THEN RAISE EXCEPTION 'Non-member used a reserved program bin'; END IF;
  UPDATE shelter_programs SET check_in_deadline = TIME '00:00' WHERE id = v_program;
  UPDATE reservations SET service_date = v_date - 1 WHERE id = v_other_reservation;
  v_failed := false;
  BEGIN PERFORM update_reservation_bin(98593, v_other_reservation, v_bin);
  EXCEPTION WHEN unique_violation THEN
    IF SQLERRM <> 'This bin is reserved for its program until the check-in deadline' THEN RAISE; END IF;
    v_failed := true;
  END;
  IF NOT v_failed THEN RAISE EXCEPTION 'Non-member used a historical reserved program bin'; END IF;
  UPDATE reservations SET service_date = v_date WHERE id = v_other_reservation;
  UPDATE shelter_programs SET check_in_deadline = NULL WHERE id = v_program;
  PERFORM update_reservation_bin(98593, v_reservation, v_bin);
  IF NOT EXISTS (SELECT 1 FROM bin_assignments WHERE reservation_id = v_reservation AND storage_bin_id = v_bin AND released_at IS NULL) THEN
    RAISE EXCEPTION 'Program member did not receive allocated bin';
  END IF;
  -- A real active-assignment collision remains distinguishable from a program restriction.
  UPDATE storage_bin SET program_id = NULL WHERE id = v_bin;
  v_failed := false;
  BEGIN PERFORM update_reservation_bin(98593, v_other_reservation, v_bin);
  EXCEPTION WHEN unique_violation THEN
    IF SQLERRM <> 'This bin was just assigned to another guest; choose another bin' THEN RAISE; END IF;
    v_failed := true;
  END;
  IF NOT v_failed THEN RAISE EXCEPTION 'An occupied bin was assigned to a second guest'; END IF;
  PERFORM record_activity(98593, v_guest, 'Workflow meal', v_date);
  IF NOT EXISTS (SELECT 1 FROM activities WHERE facility_id = 98593 AND guest_id = v_guest AND activity_type = 'Workflow meal') THEN
    RAISE EXCEPTION 'Attendance was not recorded for the program guest';
  END IF;
  v_auto_event := (create_facility_event(98593, jsonb_build_object(
    'name', 'Automatic workflow meal', 'active', true,
    'daysOfWeek', jsonb_build_array(extract(dow FROM v_date)::int),
    'attendanceMode', 'AUTOMATIC', 'scheduledTime', '00:00'))->>'id')::bigint;
  PERFORM list_activities_on(98593, v_date);
  PERFORM list_activities_on(98593, v_date);
  IF (SELECT count(*) FROM activities WHERE facility_id = 98593 AND guest_id = v_guest AND activity_type = 'Automatic workflow meal') <> 1
     OR (SELECT count(*) FROM activities WHERE facility_id = 98593 AND guest_id = v_other AND activity_type = 'Automatic workflow meal') <> 1 THEN
    RAISE EXCEPTION 'Automatic attendance did not record exactly once per checked-in guest';
  END IF;
  PERFORM delete_facility_event(98593, v_auto_event);
  IF NOT EXISTS (SELECT 1 FROM activities WHERE facility_id = 98593 AND guest_id = v_guest AND activity_type = 'Automatic workflow meal') THEN
    RAISE EXCEPTION 'Deleting an event removed attendance history';
  END IF;
  PERFORM end_program_participation(98593, v_membership, CURRENT_DATE);
  IF NOT EXISTS (SELECT 1 FROM program_participations WHERE id = v_membership AND ended_on = CURRENT_DATE) THEN
    RAISE EXCEPTION 'Program enrollment was not ended';
  END IF;

  PERFORM set_config('request.jwt.claims', '{"email":"workflow-staff@example.test"}', true);
  v_failed := false;
  BEGIN
    PERFORM create_facility_event(98593, '{"name":"Unauthorized","daysOfWeek":[1],"attendanceMode":"MANUAL"}');
  EXCEPTION WHEN insufficient_privilege THEN v_failed := true; END;
  IF NOT v_failed THEN RAISE EXCEPTION 'Staff without configuration permission created an event'; END IF;
END;
$$;
ROLLBACK;
