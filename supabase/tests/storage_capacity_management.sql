-- Capacity changes preserve history and do not remove active/program bins.
BEGIN;
INSERT INTO facility (id, name) VALUES (98611, 'Capacity test'), (98612, 'Other facility');
INSERT INTO staff_users (id, email, enabled) VALUES (98611, 'capacity-admin@example.test', true), (98612, 'capacity-reader@example.test', true);
INSERT INTO roles (id, code, display_name, enabled) VALUES (98611, 'CAPACITY_ADMIN_TEST', 'Capacity admin', true), (98612, 'CAPACITY_READER_TEST', 'Reader', true);
INSERT INTO role_permissions (role_id, permission_id) SELECT 98611, id FROM permissions WHERE code IN ('FACILITY_CONFIGURE', 'GUEST_CREATE', 'RESERVATION_CREATE', 'RESERVATION_UPDATE', 'BIN_ASSIGN', 'STORAGE_BIN_MANAGE');
INSERT INTO role_permissions (role_id, permission_id) SELECT 98612, id FROM permissions WHERE code = 'GUEST_READ';
INSERT INTO facility_staff_roles (staff_user_id, facility_id, role_id) VALUES (98611, 98611, 98611), (98612, 98611, 98612);
INSERT INTO storage_bin (facility_id, bin_number, linens_fresh) VALUES (98612, 1, true);
INSERT INTO shelter_programs (id, facility_id, code, display_name, allocated_bins) VALUES (98611, 98611, 'CAPACITY_PROGRAM', 'Capacity program', 1);
SELECT set_config('request.jwt.claims', '{"email":"capacity-admin@example.test"}', true);
DO $$
DECLARE v_bin1 bigint; v_bin2 bigint; v_bin3 bigint; v_guest bigint; v_reservation bigint; v_failed boolean;
BEGIN
  PERFORM update_facility_configuration(98611, '{"name":"Capacity test","binCount":3}');
  SELECT id INTO v_bin1 FROM storage_bin WHERE facility_id = 98611 AND bin_number = 1;
  SELECT id INTO v_bin2 FROM storage_bin WHERE facility_id = 98611 AND bin_number = 2;
  SELECT id INTO v_bin3 FROM storage_bin WHERE facility_id = 98611 AND bin_number = 3;
  IF v_bin1 IS NULL OR v_bin2 IS NULL OR v_bin3 IS NULL OR jsonb_array_length(list_bin_options(98611)) <> 3 THEN
    RAISE EXCEPTION 'Capacity increase did not create three selectable bins';
  END IF;
  PERFORM update_facility_configuration(98611, '{"name":"Capacity test","binCount":3}');
  IF (SELECT count(*) FROM storage_bin WHERE facility_id = 98611) <> 3 THEN RAISE EXCEPTION 'Repeated save duplicated bins'; END IF;
  v_guest := (create_guest(98611, '{"firstName":"Capacity"}')->>'id')::bigint;
  v_reservation := (create_reservation(98611, bvoa_current_service_date(), 'Capacity', v_guest)->>'reservationId')::bigint;
  PERFORM update_reservation_status(98611, v_reservation, 'CHECKED_IN');
  PERFORM update_reservation_bin(98611, v_reservation, v_bin1);
  UPDATE storage_bin SET program_id = 98611 WHERE id = v_bin2;

  v_failed := false;
  BEGIN PERFORM update_facility_configuration(98611, '{"name":"Changed","binCount":1}');
  EXCEPTION WHEN unique_violation THEN v_failed := true; END;
  IF NOT v_failed OR (SELECT name FROM facility WHERE id = 98611) <> 'Capacity test'
     OR (SELECT count(*) FROM storage_bin WHERE facility_id = 98611 AND retired_at IS NULL) <> 3 THEN
    RAISE EXCEPTION 'Unsafe reduction should fail atomically';
  END IF;
  PERFORM update_facility_configuration(98611, '{"name":"Capacity test","binCount":2}');
  IF NOT EXISTS (SELECT 1 FROM storage_bin WHERE id = v_bin3 AND retired_at IS NOT NULL)
     OR jsonb_array_length(list_storage_bin_inventory(98611)) <> 2 THEN
    RAISE EXCEPTION 'Unused bin was not retired and hidden';
  END IF;
  v_failed := false;
  BEGIN PERFORM update_reservation_bin(98611, v_reservation, v_bin3);
  EXCEPTION WHEN unique_violation THEN v_failed := true; END;
  IF NOT v_failed OR NOT EXISTS (SELECT 1 FROM bin_assignments WHERE reservation_id = v_reservation AND storage_bin_id = v_bin1 AND released_at IS NULL) THEN
    RAISE EXCEPTION 'Retired bin was assignable or previous assignment was lost';
  END IF;
  PERFORM update_facility_configuration(98611, '{"name":"Capacity test","binCount":3}');
  IF NOT EXISTS (SELECT 1 FROM storage_bin WHERE id = v_bin3 AND retired_at IS NULL) THEN
    RAISE EXCEPTION 'Capacity increase did not restore the retired bin';
  END IF;
  PERFORM update_reservation_status(98611, v_reservation, 'NO_SHOW');
  PERFORM update_facility_configuration(98611, '{"name":"Capacity test","binCount":1}');
  IF NOT EXISTS (SELECT 1 FROM storage_bin WHERE id = v_bin1 AND retired_at IS NOT NULL)
     OR NOT EXISTS (SELECT 1 FROM bin_assignments WHERE storage_bin_id = v_bin1 AND released_at IS NOT NULL)
     OR (get_facility_configuration(98611)->>'binCount')::int <> 1
     OR (SELECT count(*) FROM storage_bin WHERE facility_id = 98612 AND retired_at IS NULL) <> 1 THEN
    RAISE EXCEPTION 'Retirement did not preserve history or facility isolation';
  END IF;
  PERFORM set_config('request.jwt.claims', '{"email":"capacity-reader@example.test"}', true);
  v_failed := false;
  BEGIN PERFORM update_facility_configuration(98611, '{"name":"Capacity test","binCount":5}');
  EXCEPTION WHEN insufficient_privilege THEN v_failed := true; END;
  IF NOT v_failed THEN RAISE EXCEPTION 'Unauthorized staff changed capacity'; END IF;
END;
$$;
ROLLBACK;
