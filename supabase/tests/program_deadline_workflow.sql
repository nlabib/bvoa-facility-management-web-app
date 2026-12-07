-- WF-05: an expired program hold releases the bin without marking a no-show.
BEGIN;
INSERT INTO facility (id, name) VALUES (98595, 'Program deadline');
INSERT INTO staff_users (id, email, enabled) VALUES (98595, 'deadline-workflow@example.test', true);
INSERT INTO roles (id, code, display_name, enabled) VALUES (98595, 'DEADLINE_WORKFLOW', 'Deadline workflow', true);
INSERT INTO role_permissions (role_id, permission_id)
  SELECT 98595, id FROM permissions WHERE code IN ('GUEST_CREATE', 'RESERVATION_CREATE', 'PROGRAM_MANAGE', 'PROGRAM_PARTICIPATION_MANAGE');
INSERT INTO facility_staff_roles (staff_user_id, facility_id, role_id) VALUES (98595, 98595, 98595);
INSERT INTO storage_bin (facility_id, bin_number) VALUES (98595, 1);
SELECT set_config('request.jwt.claims', '{"email":"deadline-workflow@example.test"}', true);
DO $$
DECLARE v_program bigint; v_guest bigint; v_reservation bigint; v_bin bigint; v_date date := bvoa_current_service_date();
BEGIN
  v_program := (create_partner_program(98595, 'DEADLINE_TEST', 'Deadline program', '', 'INTERNAL', 1)->>'id')::bigint;
  v_guest := (create_guest(98595, '{"firstName":"Deadline","lastName":"Guest"}')->>'id')::bigint;
  PERFORM record_program_participation(98595, v_program, v_guest, v_date);
  v_reservation := (create_reservation(98595, v_date, 'Deadline Guest', v_guest, 'DEADLINE_TEST')->>'reservationId')::bigint;
  SELECT id INTO v_bin FROM storage_bin WHERE facility_id = 98595 AND program_id = v_program;
  INSERT INTO bin_assignments (reservation_id, storage_bin_id, assigned_by_staff_user_id) VALUES (v_reservation, v_bin, 98595);
  PERFORM bvoa_release_completed_stays(98595);
  IF NOT EXISTS (SELECT 1 FROM bin_assignments WHERE reservation_id = v_reservation AND released_at IS NULL) THEN
    RAISE EXCEPTION 'A program without a deadline lost its bin hold';
  END IF;
  UPDATE shelter_programs SET check_in_deadline = TIME '00:00' WHERE id = v_program;
  PERFORM bvoa_release_completed_stays(98595);
  IF NOT EXISTS (SELECT 1 FROM bin_assignments WHERE reservation_id = v_reservation AND released_at IS NOT NULL AND release_reason = 'PROGRAM_CHECK_IN_DEADLINE')
     OR NOT EXISTS (SELECT 1 FROM reservations WHERE id = v_reservation AND status = 'CALLED_IN') THEN
    RAISE EXCEPTION 'Expired program hold did not release while retaining call-in status';
  END IF;
END;
$$;
ROLLBACK;
