BEGIN;
INSERT INTO facility (id, name) VALUES (98972, 'Merged guest deletion test');
INSERT INTO staff_users (id, email, enabled) VALUES (98972, 'delete-merged@example.test', true);
INSERT INTO roles (id, code, display_name, enabled) VALUES (98972, 'DELETE_MERGED_TEST', 'Delete merged test', true);
INSERT INTO permissions (code) VALUES ('GUEST_UPDATE') ON CONFLICT (code) DO NOTHING;
INSERT INTO role_permissions (role_id, permission_id) SELECT 98972, id FROM permissions WHERE code = 'GUEST_UPDATE';
INSERT INTO facility_staff_roles (staff_user_id, facility_id, role_id) VALUES (98972, 98972, 98972);
SELECT set_config('request.jwt.claims', '{"email":"delete-merged@example.test"}', true);

DO $$
DECLARE
    kept bigint;
    retired bigint;
    older bigint;
    other_guest bigint;
    v_request_id bigint;
    v_other_request_id bigint;
    failed boolean := false;
BEGIN
    INSERT INTO guests (name) VALUES ('Retained guest') RETURNING id INTO kept;
    INSERT INTO guests (name, merged_into_guest_id) VALUES ('Retired guest', kept) RETURNING id INTO retired;
    INSERT INTO guests (name, merged_into_guest_id) VALUES ('Older retired guest', retired) RETURNING id INTO older;
    INSERT INTO guests (name) VALUES ('Other guest') RETURNING id INTO other_guest;
    INSERT INTO guest_intake_survey (guest_id, facility_id, responses_json)
        VALUES (retired, 98972, '{"name":"private"}');
    INSERT INTO guest_emergency_contact (guest_id, name) VALUES (older, 'Private contact');
    INSERT INTO activities (guest_id, facility_id, activity_type, recorded_at)
        VALUES (kept, 98972, 'Shower', now());
    INSERT INTO reservation_requests (facility_id, service_date, requested_name, requested_name_normalized,
        notes, late_arrival_reason, created_by_staff_user_id)
    VALUES (98972, current_date, 'Retired guest', 'retired guest', 'Private note', 'WORK', 98972)
    RETURNING id INTO v_request_id;
    INSERT INTO reservations (request_id, facility_id, service_date, listed_guest_id, checked_in_guest_id)
        VALUES (v_request_id, 98972, current_date, retired, kept);
    INSERT INTO reservation_requests (facility_id, service_date, requested_name, requested_name_normalized,
        notes, created_by_staff_user_id)
    VALUES (98972, current_date, 'Other guest', 'other guest', 'Other note', 98972)
    RETURNING id INTO v_other_request_id;
    INSERT INTO reservations (request_id, facility_id, service_date, listed_guest_id, checked_in_guest_id)
        VALUES (v_other_request_id, 98972, current_date, other_guest, kept);

    BEGIN
        PERFORM delete_guest(98972, retired);
    EXCEPTION WHEN unique_violation THEN failed := true;
    END;
    IF NOT failed OR NOT EXISTS (SELECT 1 FROM guests WHERE id = retired) THEN
        RAISE EXCEPTION 'Deleting a retired profile should require deleting its retained profile';
    END IF;
    PERFORM delete_guest(98972, kept);
    IF EXISTS (SELECT 1 FROM guests WHERE id IN (kept, retired, older))
       OR EXISTS (SELECT 1 FROM guest_intake_survey WHERE guest_id IN (kept, retired, older))
       OR EXISTS (SELECT 1 FROM guest_emergency_contact WHERE guest_id IN (kept, retired, older))
       OR EXISTS (SELECT 1 FROM activities WHERE guest_id IN (kept, retired, older))
       OR NOT EXISTS (SELECT 1 FROM guests WHERE id = other_guest) THEN
        RAISE EXCEPTION 'Merged profiles or associated records were not deleted correctly';
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM reservation_requests q JOIN reservations r ON r.request_id = q.id
        WHERE q.id = v_request_id AND q.requested_name = '[Deleted guest]'
          AND q.requested_name_normalized = '[deleted guest]' AND q.notes IS NULL
          AND q.late_arrival_reason IS NULL AND r.listed_guest_id IS NULL
          AND r.checked_in_guest_id IS NULL AND r.guest_profile_deleted
    ) THEN
        RAISE EXCEPTION 'Reservation was not anonymized';
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM reservation_requests q JOIN reservations r ON r.request_id = q.id
        WHERE q.id = v_other_request_id AND q.requested_name = 'Other guest'
          AND q.notes = 'Other note' AND r.listed_guest_id = other_guest
          AND r.checked_in_guest_id IS NULL
    ) THEN
        RAISE EXCEPTION 'Another guest reservation was modified incorrectly';
    END IF;
END;
$$;
ROLLBACK;
