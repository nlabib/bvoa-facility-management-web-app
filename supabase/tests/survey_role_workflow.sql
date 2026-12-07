-- WF-10: separate administration and review, including blind submissions.
BEGIN;
INSERT INTO facility (id, name) VALUES (98596, 'Survey permissions');
INSERT INTO staff_users (id, email, enabled) VALUES
  (98596, 'survey-admin-only@example.test', true),
  (98597, 'survey-review-only@example.test', true),
  (98598, 'survey-no-access@example.test', true);
INSERT INTO roles (id, code, display_name, enabled) VALUES
  (98596, 'SURVEY_ADMIN_ONLY_TEST', 'Administer', true),
  (98597, 'SURVEY_REVIEW_ONLY_TEST', 'Review', true),
  (98598, 'SURVEY_NO_ACCESS_TEST', 'No survey access', true);
INSERT INTO role_permissions (role_id, permission_id)
  SELECT 98596, id FROM permissions WHERE code IN ('SURVEY_ADMINISTER', 'GUEST_CREATE');
INSERT INTO role_permissions (role_id, permission_id)
  SELECT 98597, id FROM permissions WHERE code = 'SURVEY_READ';
INSERT INTO facility_staff_roles (staff_user_id, facility_id, role_id) VALUES
  (98596, 98596, 98596), (98597, 98596, 98597), (98598, 98596, 98598);
SELECT set_config('request.jwt.claims', '{"email":"survey-admin-only@example.test"}', true);
DO $$
DECLARE v_guest bigint; v_responses jsonb; v_denied boolean := false;
BEGIN
  v_guest := (create_guest(98596, '{"firstName":"Survey","lastName":"Guest"}')->>'id')::bigint;
  PERFORM submit_intake_survey(98596, v_guest, '{"veteran":"Yes","militaryBranch":"Navy/Navy Reserves","gender":"Man","physicalDisability":"Yes","disabilityAffectsMovement":"Yes","mobilityDisabilityDetails":"Uses a cane","relationshipStatus":"Married","marriedGuestName":"A guest","childrenCount":"2","childrenRelationship":"I have custody","childrenAreGuests":"A child"}', true);
  BEGIN PERFORM get_intake_survey(98596, v_guest);
  EXCEPTION WHEN insufficient_privilege THEN v_denied := true; END;
  IF NOT v_denied THEN RAISE EXCEPTION 'Administer-only staff read confidential answers'; END IF;

  PERFORM set_config('request.jwt.claims', '{"email":"survey-review-only@example.test"}', true);
  IF get_survey_permissions(98596) <> '{"canAdminister":true,"canRead":true}'::jsonb THEN
    RAISE EXCEPTION 'Reviewer capabilities are incorrect';
  END IF;
  PERFORM submit_intake_survey(98596, v_guest, '{"gender":"Woman"}', false);
  v_responses := get_intake_survey(98596, v_guest)->'responses';
  IF v_responses->>'gender' <> 'Woman' OR v_responses->>'veteran' <> 'Yes' THEN
    RAISE EXCEPTION 'Reviewer correction did not preserve other answers: %', v_responses;
  END IF;

  PERFORM set_config('request.jwt.claims', '{"email":"survey-admin-only@example.test"}', true);
  PERFORM submit_intake_survey(98596, v_guest, '{"housing":"Temporary","veteran":"No","physicalDisability":"No","relationshipStatus":"Single","childrenCount":"0.0"}', true);
  PERFORM set_config('request.jwt.claims', '{"email":"survey-review-only@example.test"}', true);
  v_responses := get_intake_survey(98596, v_guest)->'responses';
  IF v_responses->>'gender' IS DISTINCT FROM 'Woman' OR v_responses->>'veteran' IS DISTINCT FROM 'No' OR v_responses->>'housing' IS DISTINCT FROM 'Temporary'
     OR v_responses->>'militaryBranch' IS DISTINCT FROM '' OR v_responses->>'disabilityAffectsMovement' IS DISTINCT FROM 'No'
     OR v_responses->>'mobilityDisabilityDetails' IS DISTINCT FROM '' OR v_responses->>'marriedGuestName' IS DISTINCT FROM ''
     OR v_responses->>'childrenRelationship' IS DISTINCT FROM '' OR v_responses->>'childrenAreGuests' IS DISTINCT FROM ''
     OR NOT EXISTS (SELECT 1 FROM guests WHERE id = v_guest AND NOT disability_affects_movement AND mobility_disability_details IS NULL) THEN
    RAISE EXCEPTION 'Blind submission lost earlier answers: %', v_responses;
  END IF;

  PERFORM set_config('request.jwt.claims', '{"email":"survey-no-access@example.test"}', true);
  v_denied := false;
  BEGIN PERFORM submit_intake_survey(98596, v_guest, '{"veteran":"No"}', false);
  EXCEPTION WHEN insufficient_privilege THEN v_denied := true; END;
  IF NOT v_denied THEN RAISE EXCEPTION 'Staff without survey access submitted answers'; END IF;
END;
$$;
ROLLBACK;
