BEGIN;
INSERT INTO facility (id, name) VALUES (98521, 'Suspension reservation test');
INSERT INTO staff_users (id, email, enabled) VALUES (98521, 'suspension-reservation@example.test', true);
INSERT INTO roles (id, code, display_name, enabled) VALUES (98521, 'SUSPENSION_RESERVATION_TEST', 'Suspension reservation test', true);
INSERT INTO permissions (code) VALUES ('GUEST_CREATE'), ('GUEST_UPDATE'), ('RESERVATION_CREATE') ON CONFLICT (code) DO NOTHING;
INSERT INTO role_permissions (role_id, permission_id) SELECT 98521, id FROM permissions WHERE code IN ('GUEST_CREATE', 'GUEST_UPDATE', 'RESERVATION_CREATE');
INSERT INTO facility_staff_roles (staff_user_id, facility_id, role_id) VALUES (98521, 98521, 98521);
SELECT set_config('request.jwt.claims', '{"email":"suspension-reservation@example.test"}', true);

DO $$
DECLARE
    v_guest bigint;
    v_suspension bigint;
    v_expired_guest bigint;
    v_timed_guest bigint;
    v_failed boolean := false;
    v_date date := bvoa_current_service_date();
BEGIN
    v_guest := (create_guest(98521, '{"firstName":"Indefinite","lastName":"Test"}')->>'id')::bigint;
    v_suspension := (create_suspension(98521::bigint, v_guest, 'Test'::text, 0, v_date, NULL::text, 0, 0, true)->>'id')::bigint;
    BEGIN
        PERFORM create_reservation(98521, v_date, 'Indefinite Test', v_guest);
    EXCEPTION WHEN unique_violation THEN v_failed := true;
    END;
    IF NOT v_failed OR EXISTS (SELECT 1 FROM reservations WHERE facility_id = 98521 AND listed_guest_id = v_guest) THEN
        RAISE EXCEPTION 'Indefinite suspension did not block reservation';
    END IF;
    PERFORM lift_suspension(98521, v_suspension);
    PERFORM create_reservation(98521, v_date, 'Indefinite Test', v_guest);
    IF NOT EXISTS (SELECT 1 FROM reservations WHERE facility_id = 98521 AND listed_guest_id = v_guest) THEN
        RAISE EXCEPTION 'Lifted suspension still blocked reservation';
    END IF;
    v_timed_guest := (create_guest(98521, '{"firstName":"Timed","lastName":"Test"}')->>'id')::bigint;
    PERFORM create_suspension(98521::bigint, v_timed_guest, 'Test'::text, 2, v_date, NULL::text, 0, 0, false);
    v_failed := false;
    BEGIN
        PERFORM create_reservation(98521, v_date, 'Timed Test', v_timed_guest);
    EXCEPTION WHEN unique_violation THEN v_failed := true;
    END;
    IF NOT v_failed THEN RAISE EXCEPTION 'Timed suspension did not block reservation'; END IF;
    v_expired_guest := (create_guest(98521, '{"firstName":"Expired","lastName":"Test"}')->>'id')::bigint;
    PERFORM create_suspension(98521::bigint, v_expired_guest, 'Test'::text, 1, v_date - 1, NULL::text, 0, 0, false);
    PERFORM create_reservation(98521, v_date, 'Expired Test', v_expired_guest);
END;
$$;
ROLLBACK;
