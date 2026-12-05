BEGIN;
INSERT INTO facility (id, name) VALUES (98531, 'Attendance presence test'), (98532, 'Other facility');
INSERT INTO staff_users (id, email, enabled) VALUES (98531, 'attendance-presence@example.test', true);
INSERT INTO roles (id, code, display_name, enabled) VALUES (98531, 'ATTENDANCE_PRESENCE_TEST', 'Attendance presence test', true);
INSERT INTO permissions (code) VALUES ('ACTIVITY_CREATE'), ('GUEST_CREATE'), ('RESERVATION_CREATE') ON CONFLICT (code) DO NOTHING;
INSERT INTO role_permissions (role_id, permission_id) SELECT 98531, id FROM permissions WHERE code IN ('ACTIVITY_CREATE', 'GUEST_CREATE', 'RESERVATION_CREATE');
INSERT INTO facility_staff_roles (staff_user_id, facility_id, role_id) VALUES (98531, 98531, 98531);
SELECT set_config('request.jwt.claims', '{"email":"attendance-presence@example.test"}', true);
DO $$
DECLARE v_guest bigint; v_reservation bigint; v_date date := bvoa_current_service_date();
BEGIN
    v_guest := (create_guest(98531, '{"firstName":"Attendance","lastName":"Presence"}')->>'id')::bigint;
    IF guest_has_attendance_presence(98531, v_guest, v_date) THEN RAISE EXCEPTION 'Unlisted guest matched'; END IF;
    v_reservation := (create_reservation(98531, v_date, 'Attendance Presence', v_guest)->>'reservationId')::bigint;
    IF NOT guest_has_attendance_presence(98531, v_guest, v_date) OR guest_has_attendance_presence(98531, v_guest, v_date - 1) THEN
        RAISE EXCEPTION 'Guest list date check failed';
    END IF;
    UPDATE reservations SET removed_from_list_at = now() WHERE id = v_reservation;
    IF guest_has_attendance_presence(98531, v_guest, v_date) THEN RAISE EXCEPTION 'Removed guest matched'; END IF;
    UPDATE reservations SET checked_in_guest_id = v_guest WHERE id = v_reservation;
    IF NOT guest_has_attendance_presence(98531, v_guest, v_date) THEN RAISE EXCEPTION 'Recorded check-in not recognized'; END IF;
END;
$$;
ROLLBACK;
