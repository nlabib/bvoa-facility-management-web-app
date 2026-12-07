BEGIN;
INSERT INTO facility (id, name) VALUES (98541, 'Merge test');
INSERT INTO staff_users (id, email, enabled) VALUES (98541, 'merge-test@example.test', true);
INSERT INTO roles (id, code, display_name, enabled) VALUES (98541, 'MERGE_TEST', 'Merge test', true);
INSERT INTO permissions (code) VALUES ('GUEST_CREATE'), ('GUEST_READ'), ('GUEST_UPDATE'), ('RESERVATION_CREATE'), ('SURVEY_READ')
    ON CONFLICT (code) DO NOTHING;
INSERT INTO role_permissions (role_id, permission_id)
    SELECT 98541, id FROM permissions WHERE code IN ('GUEST_CREATE', 'GUEST_READ', 'GUEST_UPDATE', 'RESERVATION_CREATE', 'SURVEY_READ');
INSERT INTO facility_staff_roles (staff_user_id, facility_id, role_id) VALUES (98541, 98541, 98541);
INSERT INTO shelter_programs (id, facility_id, code, display_name) VALUES
    (98541, 98541, 'MERGE_A', 'Program A'), (98542, 98541, 'MERGE_B', 'Program B');
SELECT set_config('request.jwt.claims', '{"email":"merge-test@example.test"}', true);

DO $$
DECLARE
    v_date date := bvoa_current_service_date();
    v_source bigint;
    v_target bigint;
    v_other bigint;
    v_failed boolean := false;
    v_kept_survey bigint;
BEGIN
    v_source := (create_guest(98541, '{"firstName":"Dup","lastName":"Licate"}')->>'id')::bigint;
    v_target := (create_guest(98541, '{"firstName":"Dup","lastName":"Licate"}')->>'id')::bigint;

    -- The duplicate has tonight's stay, both programs (A also active on the
    -- kept profile) and an intake survey; the kept profile has none.
    PERFORM create_reservation(98541, v_date, 'Dup Licate', v_source);
    UPDATE reservations SET checked_in_guest_id = v_source, status = 'CHECKED_IN'
    WHERE facility_id = 98541 AND listed_guest_id = v_source;
    INSERT INTO program_participations (facility_id, program_id, guest_id, started_on, recorded_by_staff_user_id) VALUES
        (98541, 98541, v_source, v_date - 3, 98541),
        (98541, 98542, v_source, v_date - 3, 98541),
        (98541, 98541, v_target, v_date - 1, 98541);
    INSERT INTO guest_intake_survey (guest_id, facility_id, responses_json) VALUES (v_source, 98541, '{"q":"dup"}');
    UPDATE guests SET profile_photo_url = 'https://example.org/dup.jpg' WHERE id = v_source;

    PERFORM merge_guest(98541, v_source, v_target);

    IF EXISTS (SELECT 1 FROM reservations WHERE listed_guest_id = v_source OR checked_in_guest_id = v_source)
        OR NOT EXISTS (SELECT 1 FROM reservations WHERE listed_guest_id = v_target AND checked_in_guest_id = v_target) THEN
        RAISE EXCEPTION 'Stays did not follow the merged profile';
    END IF;
    IF EXISTS (SELECT 1 FROM program_participations WHERE guest_id = v_source) THEN
        RAISE EXCEPTION 'Program participation stayed on the merged-away profile';
    END IF;
    IF (SELECT count(*) FROM program_participations WHERE guest_id = v_target AND program_id = 98541 AND ended_on IS NULL) <> 1
        OR NOT EXISTS (SELECT 1 FROM program_participations WHERE guest_id = v_target AND program_id = 98541 AND ended_on = v_date)
        OR NOT EXISTS (SELECT 1 FROM program_participations WHERE guest_id = v_target AND program_id = 98542 AND ended_on IS NULL) THEN
        RAISE EXCEPTION 'Program participation was not merged correctly';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM guest_intake_survey WHERE guest_id = v_target AND responses_json->>'q' = 'dup') THEN
        RAISE EXCEPTION 'Intake survey did not follow the merged profile';
    END IF;
    IF (SELECT profile_photo_url FROM guests WHERE id = v_target) IS DISTINCT FROM 'https://example.org/dup.jpg' THEN
        RAISE EXCEPTION 'The duplicate''s photo link should fill in a kept profile that has none';
    END IF;
    IF (SELECT merged_into_guest_id FROM guests WHERE id = v_source) <> v_target THEN
        RAISE EXCEPTION 'Source profile was not marked merged';
    END IF;

    -- Both profiles have a survey at this facility: staff must choose which
    -- one to keep, and the chosen (kept profile's) survey is the one retained.
    v_source := (create_guest(98541, '{"firstName":"Second","lastName":"Dup"}')->>'id')::bigint;
    INSERT INTO guest_intake_survey (guest_id, facility_id, responses_json) VALUES (v_source, 98541, '{"q":"second"}');
    UPDATE guests SET profile_photo_url = 'https://example.org/second.jpg' WHERE id = v_source;
    SELECT id INTO v_kept_survey FROM guest_intake_survey WHERE guest_id = v_target AND facility_id = 98541;
    BEGIN
        PERFORM merge_guest(98541, v_source, v_target);
    EXCEPTION WHEN OTHERS THEN
        v_failed := SQLERRM LIKE 'Choose which survey to keep%';
    END;
    IF NOT v_failed OR (SELECT merged_into_guest_id FROM guests WHERE id = v_source) IS NOT NULL THEN
        RAISE EXCEPTION 'Merge with conflicting surveys and no choice should be refused';
    END IF;
    v_failed := false;
    PERFORM merge_guest(98541, v_source, v_target, jsonb_build_object('98541', v_kept_survey));
    IF NOT EXISTS (SELECT 1 FROM guest_intake_survey WHERE guest_id = v_target AND responses_json->>'q' = 'dup')
        OR (SELECT count(*) FROM guest_intake_survey WHERE guest_id = v_target) <> 1 THEN
        RAISE EXCEPTION 'Kept profile survey should win';
    END IF;
    IF (SELECT profile_photo_url FROM guests WHERE id = v_target) IS DISTINCT FROM 'https://example.org/dup.jpg' THEN
        RAISE EXCEPTION 'The kept profile''s photo link should not be replaced';
    END IF;

    -- Both profiles on the same night's list: refused, nothing changes.
    v_other := (create_guest(98541, '{"firstName":"Third","lastName":"Dup"}')->>'id')::bigint;
    PERFORM create_reservation(98541, v_date, 'Third Dup', v_other);
    BEGIN
        PERFORM merge_guest(98541, v_other, v_target);
    EXCEPTION WHEN OTHERS THEN
        v_failed := SQLERRM LIKE 'Both profiles are on the guest list%';
    END;
    IF NOT v_failed OR (SELECT merged_into_guest_id FROM guests WHERE id = v_other) IS NOT NULL THEN
        RAISE EXCEPTION 'Merge with a same-night list clash should be refused';
    END IF;
END;
$$;
ROLLBACK;
