BEGIN;
INSERT INTO facility (id, name) VALUES (98971, 'Merge survey test');
INSERT INTO staff_users (id, email, enabled) VALUES (98971, 'merge-survey@example.test', true);
INSERT INTO roles (id, code, display_name, enabled) VALUES (98971, 'MERGE_SURVEY_TEST', 'Merge survey test', true);
INSERT INTO permissions (code) VALUES ('GUEST_UPDATE'), ('SURVEY_READ') ON CONFLICT (code) DO NOTHING;
INSERT INTO role_permissions (role_id, permission_id)
SELECT 98971, id FROM permissions WHERE code IN ('GUEST_UPDATE', 'SURVEY_READ');
INSERT INTO facility_staff_roles (staff_user_id, facility_id, role_id) VALUES (98971, 98971, 98971);
SELECT set_config('request.jwt.claims', '{"email":"merge-survey@example.test"}', true);

DO $$
DECLARE
    source_id bigint;
    target_id bigint;
    source_survey bigint;
    target_survey bigint;
    failed boolean;
    conflicts jsonb;
BEGIN
    INSERT INTO guests (name, first_name) VALUES ('Source', 'Source') RETURNING id INTO source_id;
    INSERT INTO guests (name, first_name, preferred_name) VALUES ('Target', 'Target', 'Kept') RETURNING id INTO target_id;
    INSERT INTO guest_intake_survey (facility_id, guest_id, responses_json)
    VALUES (98971, source_id, '{"firstName":"Survey","lastName":"Filled","preferredName":"Replace","dateOfBirth":"1990-01-02"}')
    RETURNING id INTO source_survey;
    INSERT INTO guest_intake_survey (facility_id, guest_id, responses_json)
    VALUES (98971, target_id, '{"lastName":"Other"}') RETURNING id INTO target_survey;
    INSERT INTO activities (guest_id, facility_id, activity_type)
    VALUES (source_id, 98971, 'Shower');
    conflicts := get_guest_merge_survey_conflicts(98971, source_id, target_id);
    IF jsonb_array_length(conflicts) <> 1 THEN RAISE EXCEPTION 'Expected survey conflict'; END IF;
    failed := false;
    BEGIN
        PERFORM merge_guest(98971, source_id, target_id);
    EXCEPTION WHEN unique_violation THEN failed := true;
    END;
    IF NOT failed OR (SELECT merged_into_guest_id FROM guests WHERE id = source_id) IS NOT NULL
       OR (SELECT count(*) FROM guest_intake_survey WHERE id IN (source_survey, target_survey)) <> 2
       OR NOT EXISTS (SELECT 1 FROM activities WHERE guest_id = source_id) THEN
        RAISE EXCEPTION 'Merge without a choice did not roll back';
    END IF;
    failed := false;
    BEGIN
        PERFORM merge_guest(98971, source_id, target_id, jsonb_build_object('98971', -1));
    EXCEPTION WHEN unique_violation THEN failed := true;
    END;
    IF NOT failed OR NOT EXISTS (SELECT 1 FROM activities WHERE guest_id = source_id) THEN
        RAISE EXCEPTION 'An invalid survey selection was accepted or moved records';
    END IF;
    INSERT INTO facility_staff_permission_overrides (staff_user_id, facility_id, permission_id, granted)
    SELECT 98971, 98971, id, false FROM permissions WHERE code = 'SURVEY_READ';
    failed := false;
    BEGIN
        PERFORM get_guest_merge_survey_conflicts(98971, source_id, target_id);
    EXCEPTION WHEN insufficient_privilege THEN failed := true;
    END;
    IF NOT failed THEN RAISE EXCEPTION 'Survey conflicts were disclosed without review permission'; END IF;
    failed := false;
    BEGIN
        PERFORM merge_guest(98971, source_id, target_id, jsonb_build_object('98971', source_survey));
    EXCEPTION WHEN insufficient_privilege THEN failed := true;
    END;
    IF NOT failed OR NOT EXISTS (SELECT 1 FROM activities WHERE guest_id = source_id)
       OR (SELECT count(*) FROM guest_intake_survey WHERE id IN (source_survey, target_survey)) <> 2 THEN
        RAISE EXCEPTION 'Merge without survey review permission did not roll back';
    END IF;
    DELETE FROM facility_staff_permission_overrides WHERE staff_user_id = 98971 AND facility_id = 98971;
    PERFORM merge_guest(98971, source_id, target_id, jsonb_build_object('98971', source_survey));
    IF EXISTS (SELECT 1 FROM guest_intake_survey WHERE id = target_survey)
       OR NOT EXISTS (SELECT 1 FROM guest_intake_survey WHERE id = source_survey AND guest_id = target_id)
       OR NOT EXISTS (SELECT 1 FROM guests WHERE id = source_id AND merged_into_guest_id = target_id)
       OR NOT EXISTS (SELECT 1 FROM guests WHERE id = target_id AND first_name = 'Target'
           AND last_name = 'Filled' AND preferred_name = 'Kept' AND date_of_birth = '1990-01-02') THEN
        RAISE EXCEPTION 'Source survey selection or profile fill failed';
    END IF;

    INSERT INTO guests (name, first_name) VALUES ('Second source', 'Second') RETURNING id INTO source_id;
    INSERT INTO guests (name, first_name) VALUES ('Second target', 'Second') RETURNING id INTO target_id;
    INSERT INTO guest_intake_survey (facility_id, guest_id, responses_json)
    VALUES (98971, source_id, '{"lastName":"Discard"}') RETURNING id INTO source_survey;
    INSERT INTO guest_intake_survey (facility_id, guest_id, responses_json)
    VALUES (98971, target_id, '{"lastName":"Retained"}') RETURNING id INTO target_survey;
    PERFORM merge_guest(98971, source_id, target_id, jsonb_build_object('98971', target_survey));
    IF EXISTS (SELECT 1 FROM guest_intake_survey WHERE id = source_survey)
       OR NOT EXISTS (SELECT 1 FROM guest_intake_survey WHERE id = target_survey AND guest_id = target_id)
       OR NOT EXISTS (SELECT 1 FROM guests WHERE id = target_id AND last_name = 'Retained') THEN
        RAISE EXCEPTION 'Target survey selection or profile fill failed';
    END IF;
END;
$$;
ROLLBACK;
