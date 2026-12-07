BEGIN;
INSERT INTO facility (id, name) VALUES (98561, 'My permissions'), (98562, 'Other');
INSERT INTO staff_users (id, email, enabled) VALUES
    (98561, 'my-perms@example.test', true),
    (98562, 'my-perms-disabled@example.test', false);
INSERT INTO roles (id, code, display_name, enabled) VALUES
    (98561, 'MY_PERMS_TEST', 'My perms', true),
    (98562, 'MY_PERMS_OFF', 'Disabled role', false);
INSERT INTO permissions (code) VALUES ('GUEST_READ'), ('GUEST_UPDATE'), ('REPORT_VIEW'), ('RESERVATION_READ')
    ON CONFLICT (code) DO NOTHING;
INSERT INTO role_permissions (role_id, permission_id)
    SELECT 98561, id FROM permissions WHERE code IN ('GUEST_READ', 'GUEST_UPDATE');
INSERT INTO role_permissions (role_id, permission_id)
    SELECT 98562, id FROM permissions WHERE code = 'RESERVATION_READ';
INSERT INTO facility_staff_roles (staff_user_id, facility_id, role_id) VALUES
    (98561, 98561, 98561), (98561, 98561, 98562), (98561, 98562, 98561), (98562, 98561, 98561);
-- Overrides: REPORT_VIEW granted, GUEST_UPDATE revoked at this facility only.
INSERT INTO facility_staff_permission_overrides (staff_user_id, facility_id, permission_id, granted)
    SELECT 98561, 98561, id, code = 'REPORT_VIEW' FROM permissions WHERE code IN ('REPORT_VIEW', 'GUEST_UPDATE');
SELECT set_config('request.jwt.claims', '{"email":"my-perms@example.test"}', true);

DO $$
DECLARE
    v jsonb := list_my_permissions(98561);
BEGIN
    IF NOT v @> '["GUEST_READ", "REPORT_VIEW"]'::jsonb
        OR v @> '["GUEST_UPDATE"]'::jsonb
        OR v @> '["RESERVATION_READ"]'::jsonb THEN
        RAISE EXCEPTION 'Unexpected permissions at facility: %', v;
    END IF;
    v := list_my_permissions(98562);
    IF NOT v @> '["GUEST_READ", "GUEST_UPDATE"]'::jsonb OR v @> '["REPORT_VIEW"]'::jsonb THEN
        RAISE EXCEPTION 'Overrides leaked to another facility: %', v;
    END IF;
    IF list_my_permissions(1234567) <> '[]'::jsonb THEN
        RAISE EXCEPTION 'Expected no permissions at an unassigned facility';
    END IF;
END;
$$;

SELECT set_config('request.jwt.claims', '{"email":"my-perms-disabled@example.test"}', true);
DO $$
BEGIN
    BEGIN
        PERFORM list_my_permissions(98561);
    EXCEPTION WHEN OTHERS THEN
        RETURN;
    END;
    RAISE EXCEPTION 'Disabled accounts should be refused';
END;
$$;
ROLLBACK;
