BEGIN;
INSERT INTO facility (id, name) VALUES (98511, 'Contact test');
INSERT INTO staff_users (id, email, enabled) VALUES (98511, 'contact-test@example.test', true);
INSERT INTO roles (id, code, display_name, enabled) VALUES (98511, 'CONTACT_TEST', 'Contact test', true);
INSERT INTO permissions (code) VALUES ('GUEST_CREATE'), ('GUEST_UPDATE'), ('GUEST_READ') ON CONFLICT (code) DO NOTHING;
INSERT INTO role_permissions (role_id, permission_id) SELECT 98511, id FROM permissions WHERE code IN ('GUEST_CREATE', 'GUEST_UPDATE', 'GUEST_READ');
INSERT INTO facility_staff_roles (staff_user_id, facility_id, role_id) VALUES (98511, 98511, 98511);
INSERT INTO staff_users (id, email, enabled) VALUES (98512, 'contact-reader@example.test', true);
INSERT INTO roles (id, code, display_name, enabled) VALUES (98512, 'CONTACT_READER_TEST', 'Contact reader', true);
INSERT INTO role_permissions (role_id, permission_id) SELECT 98512, id FROM permissions WHERE code = 'GUEST_READ';
INSERT INTO facility_staff_roles (staff_user_id, facility_id, role_id) VALUES (98512, 98511, 98512);
SELECT set_config('request.jwt.claims', '{"email":"contact-test@example.test"}', true);

DO $$
DECLARE
    v_guest bigint;
    v_other bigint;
    v_first bigint;
    v_second bigint;
    v_failed boolean := false;
BEGIN
    v_guest := (create_guest(98511, '{"firstName":"Contact","lastName":"Guest"}')->>'id')::bigint;
    v_other := (create_guest(98511, '{"firstName":"Other","lastName":"Guest"}')->>'id')::bigint;
    v_first := (create_emergency_contact(98511, v_guest, '{"name":"First","primary":true}')->>'id')::bigint;
    v_second := (create_emergency_contact(98511, v_guest, '{"name":"Second"}')->>'id')::bigint;
    PERFORM update_emergency_contact(98511, v_guest, v_second, '{"name":" Updated ","phoneNumber":"123","primary":true}');
    IF NOT EXISTS (SELECT 1 FROM guest_emergency_contact WHERE id = v_second AND name = 'Updated' AND phone_number = '123' AND is_primary)
       OR EXISTS (SELECT 1 FROM guest_emergency_contact WHERE id = v_first AND is_primary) THEN
        RAISE EXCEPTION 'Editing contact or changing primary failed';
    END IF;
    BEGIN
        PERFORM delete_emergency_contact(98511, v_other, v_second);
    EXCEPTION WHEN SQLSTATE 'P0001' THEN v_failed := true;
    END;
    IF NOT v_failed OR NOT EXISTS (SELECT 1 FROM guest_emergency_contact WHERE id = v_second) THEN
        RAISE EXCEPTION 'Cross-guest delete was not rejected';
    END IF;
    PERFORM delete_emergency_contact(98511, v_guest, v_second);
    IF EXISTS (SELECT 1 FROM guest_emergency_contact WHERE id = v_second) THEN
        RAISE EXCEPTION 'Contact was not deleted';
    END IF;
    PERFORM set_config('request.jwt.claims', '{"email":"contact-reader@example.test"}', true);
    v_failed := false;
    BEGIN
        PERFORM update_emergency_contact(98511, v_guest, v_first, '{"name":"Unauthorized"}');
    EXCEPTION WHEN SQLSTATE '42501' THEN v_failed := true;
    END;
    IF NOT v_failed THEN RAISE EXCEPTION 'Update without GUEST_UPDATE was allowed'; END IF;
    v_failed := false;
    BEGIN
        PERFORM delete_emergency_contact(98511, v_guest, v_first);
    EXCEPTION WHEN SQLSTATE '42501' THEN v_failed := true;
    END;
    IF NOT v_failed OR NOT EXISTS (SELECT 1 FROM guest_emergency_contact WHERE id = v_first AND name = 'First') THEN
        RAISE EXCEPTION 'Delete without GUEST_UPDATE was allowed';
    END IF;
END;
$$;
ROLLBACK;
