-- WF-12: check-in, eligibility, capacity, and release of a room assignment.
BEGIN;
INSERT INTO facility (id, name) VALUES (98599, 'Room workflow');
INSERT INTO staff_users (id, email, enabled) VALUES (98599, 'room-workflow@example.test', true);
INSERT INTO roles (id, code, display_name, enabled) VALUES (98599, 'ROOM_WORKFLOW_TEST', 'Room workflow', true);
INSERT INTO role_permissions (role_id, permission_id)
  SELECT 98599, id FROM permissions WHERE code IN ('FACILITY_CONFIGURE', 'GUEST_READ', 'GUEST_CREATE', 'RESERVATION_CREATE', 'RESERVATION_UPDATE');
INSERT INTO facility_staff_roles (staff_user_id, facility_id, role_id) VALUES (98599, 98599, 98599);
SELECT set_config('request.jwt.claims', '{"email":"room-workflow@example.test"}', true);
DO $$
DECLARE
  v_room bigint; v_male bigint; v_female bigint; v_other bigint;
  r_male bigint; r_female bigint; r_other bigint; v_candidates jsonb;
  v_failed boolean; v_date date := bvoa_current_service_date();
BEGIN
  v_room := (create_room(98599, 'Room A', 'Male', 1)->>'id')::bigint;
  v_male := (create_guest(98599, '{"firstName":"Alex","gender":"Male"}')->>'id')::bigint;
  v_female := (create_guest(98599, '{"firstName":"Blair","gender":"Female"}')->>'id')::bigint;
  v_other := (create_guest(98599, '{"firstName":"Casey","gender":"Male"}')->>'id')::bigint;
  r_male := (create_reservation(98599, v_date, 'Alex', v_male)->>'reservationId')::bigint;
  r_female := (create_reservation(98599, v_date, 'Blair', v_female)->>'reservationId')::bigint;
  r_other := (create_reservation(98599, v_date, 'Casey', v_other)->>'reservationId')::bigint;
  v_failed := false;
  BEGIN PERFORM assign_room_to_reservation(98599, r_male, v_room);
  EXCEPTION WHEN unique_violation THEN v_failed := true; END;
  IF NOT v_failed THEN RAISE EXCEPTION 'An unchecked-in guest was assigned a room'; END IF;
  PERFORM update_reservation_status(98599, r_male, 'CHECKED_IN');
  PERFORM update_reservation_status(98599, r_female, 'CHECKED_IN');
  PERFORM update_reservation_status(98599, r_other, 'CHECKED_IN');
  v_candidates := list_room_assignment_candidates(98599, v_room);
  IF NOT v_candidates @> jsonb_build_array(jsonb_build_object('guestId', v_male))
     OR v_candidates @> jsonb_build_array(jsonb_build_object('guestId', v_female)) THEN
    RAISE EXCEPTION 'Room candidates did not respect gender: %', v_candidates;
  END IF;
  v_failed := false;
  BEGIN PERFORM assign_room_to_reservation(98599, r_female, v_room);
  EXCEPTION WHEN unique_violation THEN v_failed := true; END;
  IF NOT v_failed THEN RAISE EXCEPTION 'Gender-incompatible assignment succeeded'; END IF;
  PERFORM assign_room_to_reservation(98599, r_male, v_room);
  v_failed := false;
  BEGIN PERFORM assign_room_to_reservation(98599, r_other, v_room);
  EXCEPTION WHEN unique_violation THEN v_failed := true; END;
  IF NOT v_failed THEN RAISE EXCEPTION 'Room capacity was exceeded'; END IF;
  PERFORM assign_room_to_reservation(98599, r_male, NULL);
  PERFORM assign_room_to_reservation(98599, r_other, v_room);
  IF NOT EXISTS (SELECT 1 FROM reservations WHERE id = r_other AND room_id = v_room) THEN
    RAISE EXCEPTION 'Released room capacity was not reusable';
  END IF;
END;
$$;
ROLLBACK;
