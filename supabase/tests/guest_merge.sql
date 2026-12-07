BEGIN;
INSERT INTO facility (id, name) VALUES (98973, 'Guest merge test');
INSERT INTO staff_users (id, email, enabled) VALUES
    (98973, 'guest-merge@example.test', true),
    (98974, 'guest-merge-no-permission@example.test', true);
INSERT INTO roles (id, code, display_name, enabled) VALUES
    (98973, 'GUEST_MERGE_TEST', 'Guest merge test', true),
    (98974, 'GUEST_MERGE_NO_PERMISSION', 'Guest merge no permission', true);
INSERT INTO permissions (code) VALUES ('GUEST_UPDATE') ON CONFLICT (code) DO NOTHING;
INSERT INTO role_permissions (role_id, permission_id)
    SELECT 98973, id FROM permissions WHERE code = 'GUEST_UPDATE';
INSERT INTO facility_staff_roles (staff_user_id, facility_id, role_id) VALUES
    (98973, 98973, 98973), (98974, 98973, 98974);
SELECT set_config('request.jwt.claims', '{"email":"guest-merge@example.test"}', true);

DO $$
DECLARE
    source_id bigint;
    target_id bigint;
    source_request bigint;
    target_request bigint;
    source_reservation bigint;
    target_reservation bigint;
    program_id bigint;
    source_participation bigint;
    target_participation bigint;
    result jsonb;
    failed boolean;
BEGIN
    INSERT INTO guests (name, first_name, last_name)
        VALUES ('Source Person', 'Source', 'Person') RETURNING id INTO source_id;
    INSERT INTO guests (name, first_name, last_name)
        VALUES ('Target Person', 'Target', 'Person') RETURNING id INTO target_id;
    INSERT INTO guest_emergency_contact (guest_id, name, is_primary) VALUES
        (source_id, 'Source contact', true), (target_id, 'Target contact', true);
    INSERT INTO activities (guest_id, facility_id, activity_type)
        VALUES (source_id, 98973, 'Shower');
    INSERT INTO guest_suspensions (guest_id, facility_id, reason, starts_on, returns_on, created_by)
        VALUES (source_id, 98973, 'Test', current_date, current_date + 1, 'Test staff');
    INSERT INTO shelter_programs (facility_id, code, display_name)
        VALUES (98973, 'MERGE_TEST', 'Merge test program') RETURNING id INTO program_id;
    INSERT INTO program_participations (facility_id, program_id, guest_id, recorded_by_staff_user_id)
        VALUES (98973, program_id, source_id, 98973) RETURNING id INTO source_participation;
    INSERT INTO program_participations (facility_id, program_id, guest_id, recorded_by_staff_user_id)
        VALUES (98973, program_id, target_id, 98973) RETURNING id INTO target_participation;
    INSERT INTO reservation_requests (facility_id, service_date, requested_name, requested_name_normalized, created_by_staff_user_id)
        VALUES (98973, current_date, 'Source Person', 'source person', 98973) RETURNING id INTO source_request;
    INSERT INTO reservation_requests (facility_id, service_date, requested_name, requested_name_normalized, created_by_staff_user_id)
        VALUES (98973, current_date, 'Target Person', 'target person', 98973) RETURNING id INTO target_request;
    INSERT INTO reservations (facility_id, service_date, request_id, listed_guest_id, checked_in_guest_id)
        VALUES (98973, current_date, source_request, source_id, source_id) RETURNING id INTO source_reservation;
    INSERT INTO reservations (facility_id, service_date, request_id, listed_guest_id)
        VALUES (98973, current_date, target_request, target_id) RETURNING id INTO target_reservation;

    failed := false;
    BEGIN PERFORM merge_guest(98973, source_id, source_id);
    EXCEPTION WHEN SQLSTATE 'P0001' THEN failed := true; END;
    IF NOT failed THEN RAISE EXCEPTION 'A guest was merged into itself'; END IF;

    failed := false;
    BEGIN PERFORM merge_guest(98973, source_id, -1);
    EXCEPTION WHEN SQLSTATE 'P0001' THEN failed := true; END;
    IF NOT failed THEN RAISE EXCEPTION 'A nonexistent target was accepted'; END IF;

    PERFORM set_config('request.jwt.claims', '{"email":"guest-merge-no-permission@example.test"}', true);
    failed := false;
    BEGIN PERFORM merge_guest(98973, source_id, target_id);
    EXCEPTION WHEN insufficient_privilege THEN failed := true; END;
    IF NOT failed THEN RAISE EXCEPTION 'Merge succeeded without guest update permission'; END IF;
    PERFORM set_config('request.jwt.claims', '{"email":"guest-merge@example.test"}', true);

    failed := false;
    BEGIN PERFORM merge_guest(98973, source_id, target_id);
    EXCEPTION WHEN unique_violation THEN failed := true; END;
    IF NOT failed
       OR NOT EXISTS (SELECT 1 FROM guests WHERE id = source_id AND merged_into_guest_id IS NULL)
       OR NOT EXISTS (SELECT 1 FROM reservations WHERE id = source_reservation AND listed_guest_id = source_id)
       OR NOT EXISTS (SELECT 1 FROM activities WHERE guest_id = source_id)
       OR NOT EXISTS (SELECT 1 FROM program_participations WHERE id = source_participation AND guest_id = source_id AND ended_on IS NULL)
    THEN RAISE EXCEPTION 'Conflicting guest-list entries did not leave the profiles unchanged'; END IF;

    UPDATE reservations SET removed_from_list_at = now() WHERE id = target_reservation;
    result := merge_guest(98973, source_id, target_id);
    IF (result->>'id')::bigint <> target_id OR result->>'firstName' <> 'Target'
       OR NOT EXISTS (SELECT 1 FROM guests WHERE id = source_id AND merged_into_guest_id = target_id AND merged_at IS NOT NULL)
       OR NOT EXISTS (SELECT 1 FROM reservations WHERE id = source_reservation AND listed_guest_id = target_id AND checked_in_guest_id = target_id)
       OR NOT EXISTS (SELECT 1 FROM activities WHERE guest_id = target_id)
       OR NOT EXISTS (SELECT 1 FROM guest_suspensions WHERE guest_id = target_id)
       OR NOT EXISTS (SELECT 1 FROM guest_emergency_contact WHERE guest_id = target_id AND name = 'Target contact' AND is_primary)
       OR NOT EXISTS (SELECT 1 FROM guest_emergency_contact WHERE guest_id = target_id AND name = 'Source contact' AND NOT is_primary)
       OR NOT EXISTS (SELECT 1 FROM program_participations WHERE id = target_participation AND guest_id = target_id AND ended_on IS NULL)
       OR NOT EXISTS (SELECT 1 FROM program_participations WHERE id = source_participation AND guest_id = target_id AND ended_on IS NOT NULL)
    THEN RAISE EXCEPTION 'Successful merge did not retain the target and move all related records'; END IF;

    failed := false;
    BEGIN PERFORM merge_guest(98973, source_id, target_id);
    EXCEPTION WHEN unique_violation THEN failed := true; END;
    IF NOT failed THEN RAISE EXCEPTION 'A retired profile was merged again'; END IF;
END;
$$;
ROLLBACK;
