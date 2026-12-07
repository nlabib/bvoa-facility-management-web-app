BEGIN;
INSERT INTO facility (id, name) VALUES (98571, 'Survey status'), (98572, 'Other');
INSERT INTO staff_users (id, email, enabled) VALUES
    (98571, 'survey-status@example.test', true),
    (98572, 'survey-status-none@example.test', true);
INSERT INTO roles (id, code, display_name, enabled) VALUES
    (98571, 'SURVEY_STATUS_ADMIN', 'Survey administer only', true),
    (98572, 'SURVEY_STATUS_NONE', 'No survey access', true);
INSERT INTO permissions (code) VALUES ('GUEST_CREATE'), ('SURVEY_ADMINISTER') ON CONFLICT (code) DO NOTHING;
INSERT INTO role_permissions (role_id, permission_id)
    SELECT 98571, id FROM permissions WHERE code IN ('GUEST_CREATE', 'SURVEY_ADMINISTER');
INSERT INTO role_permissions (role_id, permission_id)
    SELECT 98572, id FROM permissions WHERE code = 'GUEST_CREATE';
INSERT INTO facility_staff_roles (staff_user_id, facility_id, role_id) VALUES
    (98571, 98571, 98571), (98572, 98571, 98572);
SELECT set_config('request.jwt.claims', '{"email":"survey-status@example.test"}', true);

DO $$
DECLARE
    v_done bigint;
    v_other_facility bigint;
    v_not_done bigint;
    v jsonb;
BEGIN
    v_done := (create_guest(98571, '{"firstName":"Done","lastName":"Survey"}')->>'id')::bigint;
    v_other_facility := (create_guest(98571, '{"firstName":"Elsewhere","lastName":"Survey"}')->>'id')::bigint;
    v_not_done := (create_guest(98571, '{"firstName":"Not","lastName":"Done"}')->>'id')::bigint;

    -- An administer-only staff member can submit a survey and then see it as done.
    PERFORM submit_intake_survey(98571, v_done, '{"veteran":"No"}'::jsonb, false);
    INSERT INTO guest_intake_survey (guest_id, facility_id, responses_json) VALUES (v_other_facility, 98572, '{"q":1}');

    v := list_intake_survey_status(98571, ARRAY[v_done, v_other_facility, v_not_done]);
    IF v <> jsonb_build_array(v_done) THEN
        RAISE EXCEPTION 'Unexpected survey status: %', v;
    END IF;
    IF list_intake_survey_status(98571, ARRAY[]::bigint[]) <> '[]'::jsonb THEN
        RAISE EXCEPTION 'Empty guest list should return []';
    END IF;
END;
$$;

SELECT set_config('request.jwt.claims', '{"email":"survey-status-none@example.test"}', true);
DO $$
BEGIN
    BEGIN
        PERFORM list_intake_survey_status(98571, ARRAY[1]::bigint[]);
    EXCEPTION WHEN OTHERS THEN
        RETURN;
    END;
    RAISE EXCEPTION 'Survey status should need survey permission';
END;
$$;
ROLLBACK;
