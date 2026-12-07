-- Issue #111: roles and permissions.
--
-- Part 1 checks the rules every permission decision is built on
-- (bvoa_has_permission): roles grant permissions at one facility only, a
-- disabled role or staff account grants nothing, and a per-user override wins
-- over roles in both directions.
--
-- Part 2 is the permission matrix. It lists the permission each
-- facility-scoped RPC must require, then calls every RPC twice at the same
-- facility:
--   * as a staff member whose role holds every permission EXCEPT the listed
--     one(s), which must be refused with a 403, and
--   * as a staff member whose role holds ONLY the listed permission(s), which
--     must get past the permission check (other errors from the NULL test
--     arguments are fine).
-- A new RPC that is missing from the matrix fails the test, so each new
-- function gets an explicit decision about which permission guards it.
BEGIN;

INSERT INTO facility (id,name) VALUES (98601,'Permissions A'),(98602,'Permissions B');
INSERT INTO staff_users (id,email,enabled) VALUES
  (98601,'perm-front-desk@example.test',true),
  (98602,'perm-disabled@example.test',false),
  (98603,'perm-override@example.test',true),
  (98604,'perm-disabled-role@example.test',true),
  (98605,'perm-matrix-deny@example.test',true),
  (98606,'perm-matrix-allow@example.test',true);
INSERT INTO roles (id,code,display_name,enabled) VALUES
  (98601,'PERM_TEST_FRONT_DESK','Front desk',true),
  (98602,'PERM_TEST_RETIRED','Retired role',false),
  (98603,'PERM_TEST_MATRIX_DENY','Everything except the RPC''s permission',true),
  (98604,'PERM_TEST_MATRIX_ALLOW','Only the RPC''s permission',true);
INSERT INTO role_permissions (role_id,permission_id)
  SELECT 98601,id FROM permissions WHERE code IN ('GUEST_READ','RESERVATION_READ');
INSERT INTO role_permissions (role_id,permission_id)
  SELECT 98602,id FROM permissions WHERE code IN ('GUEST_READ');
INSERT INTO facility_staff_roles (staff_user_id,facility_id,role_id) VALUES
  (98601,98601,98601),
  (98602,98601,98601),
  (98603,98601,98601),
  (98604,98601,98602),
  (98605,98601,98603),
  (98606,98601,98604);
-- Override user: GUEST_READ taken away, STAFF_ROLE_MANAGE given without a role.
INSERT INTO facility_staff_permission_overrides (staff_user_id,facility_id,permission_id,granted)
  SELECT 98603,98601,id,false FROM permissions WHERE code='GUEST_READ';
INSERT INTO facility_staff_permission_overrides (staff_user_id,facility_id,permission_id,granted)
  SELECT 98603,98601,id,true FROM permissions WHERE code='STAFF_ROLE_MANAGE';

-- Part 1: the permission rules.
DO $$
BEGIN
  PERFORM set_config('request.jwt.claims','{"email":"perm-front-desk@example.test"}',true);
  IF NOT bvoa_has_permission(98601,'GUEST_READ') THEN RAISE EXCEPTION 'A role did not grant its permission'; END IF;
  IF bvoa_has_permission(98601,'GUEST_UPDATE') THEN RAISE EXCEPTION 'A role granted a permission it does not hold'; END IF;
  IF bvoa_has_permission(98602,'GUEST_READ') THEN RAISE EXCEPTION 'A role at facility A granted access at facility B'; END IF;

  PERFORM set_config('request.jwt.claims','{"email":"PERM-Front-Desk@Example.Test"}',true);
  IF NOT bvoa_has_permission(98601,'GUEST_READ') THEN RAISE EXCEPTION 'Email matching is case-sensitive'; END IF;

  PERFORM set_config('request.jwt.claims','{"email":"perm-disabled@example.test"}',true);
  IF bvoa_has_permission(98601,'GUEST_READ') THEN RAISE EXCEPTION 'A disabled staff account kept its permissions'; END IF;

  PERFORM set_config('request.jwt.claims','{"email":"perm-disabled-role@example.test"}',true);
  IF bvoa_has_permission(98601,'GUEST_READ') THEN RAISE EXCEPTION 'A disabled role still granted permissions'; END IF;

  PERFORM set_config('request.jwt.claims','{"email":"perm-override@example.test"}',true);
  IF bvoa_has_permission(98601,'GUEST_READ') THEN RAISE EXCEPTION 'A deny override did not beat the role grant'; END IF;
  IF NOT bvoa_has_permission(98601,'RESERVATION_READ') THEN RAISE EXCEPTION 'A deny override removed an unrelated permission'; END IF;
  IF NOT bvoa_has_permission(98601,'STAFF_ROLE_MANAGE') THEN RAISE EXCEPTION 'A grant override did not add the permission'; END IF;
  IF bvoa_has_permission(98602,'STAFF_ROLE_MANAGE') THEN RAISE EXCEPTION 'An override at facility A applied at facility B'; END IF;

  PERFORM set_config('request.jwt.claims','{"email":"nobody-here@example.test"}',true);
  IF bvoa_has_permission(98601,'GUEST_READ') THEN RAISE EXCEPTION 'An unknown user was granted a permission'; END IF;

  PERFORM set_config('request.jwt.claims','',true);
  IF bvoa_has_permission(98601,'GUEST_READ') THEN RAISE EXCEPTION 'A signed-out caller was granted a permission'; END IF;

  -- The front desk role is refused by a real RPC that needs a permission it lacks.
  PERFORM set_config('request.jwt.claims','{"email":"perm-front-desk@example.test"}',true);
  BEGIN
    PERFORM create_guest(98601,'{"firstName":"Permission","lastName":"Test"}'::jsonb);
    RAISE EXCEPTION 'Front desk role created a guest without GUEST_CREATE';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END;
$$;

-- The six- and nine-argument suspension overloads have overlapping defaults.
-- Rename the shorter one inside this rolled-back test so each body can be
-- called on its own (the same trick as facility_rpc_authorization.sql).
ALTER FUNCTION create_suspension(bigint,bigint,text,integer,date,text) RENAME TO create_suspension_six_arg_matrix_test;

-- Part 2: the permission matrix. Several codes on one row mean "any one of
-- them is enough". Rows for functions that do not exist yet (they arrive in
-- open pull requests) are skipped.
CREATE TEMP TABLE expected_rpc_permissions (proname text PRIMARY KEY, codes text[] NOT NULL) ON COMMIT DROP;
INSERT INTO expected_rpc_permissions VALUES
  -- Guests and profiles
  ('search_guests','{GUEST_READ}'), ('list_guests','{GUEST_READ}'), ('get_guest','{GUEST_READ}'),
  ('get_guest_stay_history','{GUEST_READ}'), ('list_potential_duplicates','{GUEST_READ}'),
  ('list_emergency_contacts','{GUEST_READ}'), ('list_guest_activities','{GUEST_READ}'),
  ('list_guest_suspensions','{GUEST_READ}'), ('list_active_suspensions','{GUEST_READ}'),
  ('list_suspension_rule_options','{GUEST_READ}'), ('list_active_manual_events','{GUEST_READ}'),
  ('list_activities_on','{GUEST_READ}'), ('list_guest_program_options','{GUEST_READ}'),
  ('list_guest_program_participations','{GUEST_READ}'), ('list_rooms','{GUEST_READ}'),
  ('get_room_details','{GUEST_READ}'), ('list_room_assignment_candidates','{GUEST_READ}'),
  ('list_suspended_guests','{GUEST_READ}'), ('search_suspended_guests','{GUEST_READ}'),
  ('get_verification_letter','{GUEST_READ}'),
  ('list_guest_documents','{GUEST_READ}'), ('list_rules_agreement_status','{GUEST_READ}'),
  ('create_guest','{GUEST_CREATE}'),
  ('update_guest','{GUEST_UPDATE}'), ('delete_guest','{GUEST_UPDATE}'), ('merge_guest','{GUEST_UPDATE}'),
  ('get_guest_merge_survey_conflicts','{GUEST_UPDATE}'),
  ('create_emergency_contact','{GUEST_UPDATE}'), ('update_emergency_contact','{GUEST_UPDATE}'),
  ('delete_emergency_contact','{GUEST_UPDATE}'), ('create_suspension','{GUEST_UPDATE}'),
  ('create_suspension_six_arg_matrix_test','{GUEST_UPDATE}'), ('lift_suspension','{GUEST_UPDATE}'),
  ('save_guest_document','{GUEST_UPDATE}'), ('delete_guest_document','{GUEST_UPDATE}'),
  -- Confidential survey data
  ('get_intake_survey','{SURVEY_READ}'),
  ('submit_intake_survey','{SURVEY_ADMINISTER,SURVEY_READ}'),
  ('list_intake_survey_status','{SURVEY_ADMINISTER,SURVEY_READ}'),
  -- Guest list (reservations) and bins
  ('list_reservations','{RESERVATION_READ}'), ('list_shelter_programs','{RESERVATION_READ}'),
  ('create_reservation','{RESERVATION_CREATE}'),
  ('update_reservation','{RESERVATION_UPDATE}'), ('update_reservation_status','{RESERVATION_UPDATE}'),
  ('remove_reservation','{RESERVATION_UPDATE}'),
  ('list_bin_options','{BIN_ASSIGN}'), ('update_reservation_bin','{BIN_ASSIGN}'),
  ('list_storage_bin_inventory','{STORAGE_BIN_MANAGE}'), ('mark_storage_bin_clean','{STORAGE_BIN_MANAGE}'),
  ('mark_all_available_storage_bins_clean','{STORAGE_BIN_MANAGE}'),
  ('assign_storage_bin_program','{STORAGE_BIN_MANAGE}'), ('list_bin_program_options','{STORAGE_BIN_MANAGE}'),
  ('set_partner_program_bin_allocations','{STORAGE_BIN_MANAGE}'),
  -- Activities
  ('record_activity','{ACTIVITY_CREATE}'), ('remove_activity','{ACTIVITY_CREATE}'),
  ('guest_has_attendance_presence','{ACTIVITY_CREATE}'),
  -- Programs
  ('create_partner_program','{PROGRAM_MANAGE}'), ('update_partner_program','{PROGRAM_MANAGE}'),
  ('delete_partner_program','{PROGRAM_MANAGE}'), ('save_partner_program_with_bins','{PROGRAM_MANAGE}'),
  ('save_shelter_program','{PROGRAM_MANAGE}'),
  ('list_program_participations','{PROGRAM_PARTICIPATION_MANAGE}'),
  ('record_program_participation','{PROGRAM_PARTICIPATION_MANAGE}'),
  ('end_program_participation','{PROGRAM_PARTICIPATION_MANAGE}'),
  -- Facility setup
  ('get_facility','{FACILITY_CONFIGURE}'), ('get_facility_configuration','{FACILITY_CONFIGURE}'),
  ('update_facility_configuration','{FACILITY_CONFIGURE}'),
  ('list_facility_events','{FACILITY_CONFIGURE}'), ('create_facility_event','{FACILITY_CONFIGURE}'),
  ('update_facility_event','{FACILITY_CONFIGURE}'), ('delete_facility_event','{FACILITY_CONFIGURE}'),
  ('create_room','{FACILITY_CONFIGURE}'), ('update_room','{FACILITY_CONFIGURE}'),
  ('delete_room','{FACILITY_CONFIGURE}'), ('assign_room_to_reservation','{FACILITY_CONFIGURE}'),
  -- Reports
  ('get_facility_reporting_summary','{REPORT_VIEW}'),
  -- Staff and roles (who may change which role is tested in staff_delegation.sql)
  ('get_staff_management','{STAFF_ROLE_MANAGE}'), ('create_staff_member','{STAFF_ROLE_MANAGE}'),
  ('update_facility_staff_access','{STAFF_ROLE_MANAGE}'), ('update_facility_staff_roles','{STAFF_ROLE_MANAGE}'),
  ('remove_staff_from_facility','{STAFF_ROLE_MANAGE}'), ('create_role','{STAFF_ROLE_MANAGE}'),
  ('update_role_details','{STAFF_ROLE_MANAGE}'), ('update_role_permissions','{STAFF_ROLE_MANAGE}'),
  ('delete_role','{STAFF_ROLE_MANAGE}');

DO $$
DECLARE
  fn record;
  v_codes text[];
  v_args text;
  v_denied boolean;
  v_message text;
  v_unlisted text;
  v_checked integer := 0;
BEGIN
  -- Capability probes report what the caller may do instead of refusing, so
  -- they are not in the matrix.
  SELECT string_agg(DISTINCT p.proname, ', ') INTO v_unlisted
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.prokind = 'f' AND p.prosecdef
    AND 'p_facility_id' = ANY(p.proargnames)
    AND p.proname NOT LIKE 'bvoa\_%' ESCAPE '\'
    AND p.proname NOT IN ('get_admin_access','get_survey_permissions','list_my_permissions')
    AND p.proname NOT IN (SELECT proname FROM expected_rpc_permissions);
  IF v_unlisted IS NOT NULL THEN
    RAISE EXCEPTION 'Add these RPCs to the permission matrix in roles_and_permissions_matrix.sql: %', v_unlisted;
  END IF;

  FOR fn IN
    SELECT p.oid, p.proname, p.pronargs, p.proargtypes, p.proargnames, e.codes
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace AND n.nspname = 'public'
    JOIN expected_rpc_permissions e ON e.proname = p.proname
    WHERE p.prokind = 'f' AND p.prosecdef AND 'p_facility_id' = ANY(p.proargnames)
  LOOP
    SELECT string_agg(CASE WHEN fn.proargnames[i] = 'p_facility_id' THEN '98601::bigint'
                           ELSE 'NULL::' || format_type(fn.proargtypes[i-1], NULL) END, ', ' ORDER BY i)
      INTO v_args FROM generate_series(1, fn.pronargs) i;

    -- Deny: a role with every permission except the listed ones.
    DELETE FROM role_permissions WHERE role_id IN (98603, 98604);
    INSERT INTO role_permissions (role_id, permission_id)
      SELECT 98603, id FROM permissions WHERE code <> ALL (fn.codes);
    INSERT INTO role_permissions (role_id, permission_id)
      SELECT 98604, id FROM permissions WHERE code = ANY (fn.codes);

    PERFORM set_config('request.jwt.claims', '{"email":"perm-matrix-deny@example.test"}', true);
    v_denied := false;
    BEGIN
      EXECUTE format('SELECT public.%I(%s)', fn.proname, v_args);
    EXCEPTION WHEN insufficient_privilege THEN
      v_denied := true;
    END;
    IF NOT v_denied THEN
      RAISE EXCEPTION '% ran for a staff member without %', fn.oid::regprocedure, array_to_string(fn.codes, ' or ');
    END IF;

    -- Allow: a role with only the listed permissions gets past the check.
    PERFORM set_config('request.jwt.claims', '{"email":"perm-matrix-allow@example.test"}', true);
    BEGIN
      EXECUTE format('SELECT public.%I(%s)', fn.proname, v_args);
    EXCEPTION
      WHEN insufficient_privilege THEN
        GET STACKED DIAGNOSTICS v_message = MESSAGE_TEXT;
        RAISE EXCEPTION '% refused a staff member who has %: %', fn.oid::regprocedure, array_to_string(fn.codes, ' or '), v_message;
      WHEN OTHERS THEN
        NULL; -- NULL test arguments may fail validation after the permission check.
    END;

    v_checked := v_checked + 1;
  END LOOP;

  IF v_checked < 75 THEN
    RAISE EXCEPTION 'Permission matrix checked only % RPCs', v_checked;
  END IF;
  RAISE NOTICE 'Permission matrix: % RPCs checked', v_checked;
END;
$$;

-- Survey answers are confidential: staff who may only administer the survey
-- cannot read a past survey back.
DO $$
BEGIN
  PERFORM set_config('request.jwt.claims', '{"email":"perm-matrix-allow@example.test"}', true);
  DELETE FROM role_permissions WHERE role_id = 98604;
  INSERT INTO role_permissions (role_id, permission_id) SELECT 98604, id FROM permissions WHERE code = 'SURVEY_ADMINISTER';
  BEGIN
    PERFORM get_intake_survey(98601, NULL::bigint);
    RAISE EXCEPTION 'SURVEY_ADMINISTER alone could read a past survey';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END;
$$;

ROLLBACK;
