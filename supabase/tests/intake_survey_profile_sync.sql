-- Profile sync uses merged survey answers, including explicit clears.
BEGIN;
INSERT INTO facility (id, name) VALUES (98591, 'Survey profile sync');
INSERT INTO staff_users (id, email, enabled) VALUES (98591, 'survey-sync@example.test', true);
INSERT INTO roles (id, code, display_name, enabled) VALUES (98591, 'SURVEY_SYNC_TEST', 'Survey sync', true);
INSERT INTO role_permissions (role_id, permission_id)
  SELECT 98591, id FROM permissions WHERE code IN ('GUEST_CREATE', 'SURVEY_ADMINISTER');
INSERT INTO facility_staff_roles (staff_user_id, facility_id, role_id) VALUES (98591, 98591, 98591);
SELECT set_config('request.jwt.claims', '{"email":"survey-sync@example.test"}', true);

DO $$
DECLARE v_guest bigint; v_custom bigint;
BEGIN
  v_guest := (create_guest(98591, '{"firstName":"Pat","middleNames":"Lee","lastName":"Smith","preferredName":"P"}')->>'id')::bigint;
  PERFORM submit_intake_survey(98591, v_guest, '{"middleNames":"Lee","preferredName":"P","gender":"Man"}', false);
  UPDATE guests SET gender = 'Woman' WHERE id = v_guest;
  PERFORM submit_intake_survey(98591, v_guest, '{"middleNames":"","preferredName":"","veteran":"Yes"}', true);
  IF NOT EXISTS (SELECT 1 FROM guests WHERE id = v_guest AND first_name = 'Pat'
      AND last_name = 'Smith' AND middle_names IS NULL AND preferred_name IS NULL AND gender = 'Man') THEN
    RAISE EXCEPTION 'Explicit name clears or merged survey profile sync failed';
  END IF;
  v_custom := (create_guest(98591, '{"firstName":"Custom","gender":"Female"}')->>'id')::bigint;
  PERFORM submit_intake_survey(98591, v_custom, '{"gender":"Another Identity Not Listed"}', true);
  IF NOT EXISTS (SELECT 1 FROM guests WHERE id = v_custom AND gender = 'Female') THEN
    RAISE EXCEPTION 'A blank custom identity overwrote the existing profile gender';
  END IF;
  PERFORM submit_intake_survey(98591, v_custom, '{"gender":"Another Identity Not Listed","genderOther":"Two-Spirit"}', true);
  IF NOT EXISTS (SELECT 1 FROM guests WHERE id = v_custom AND gender = 'Two-Spirit') THEN
    RAISE EXCEPTION 'Survey custom identity did not update the profile';
  END IF;
  PERFORM submit_intake_survey(98591, v_custom, '{"gender":"Another identity not listed","genderOther":"Genderqueer"}', true);
  IF NOT EXISTS (SELECT 1 FROM guests WHERE id = v_custom AND gender = 'Genderqueer') THEN
    RAISE EXCEPTION 'Historical capitalization did not update the profile';
  END IF;
END;
$$;
ROLLBACK;
