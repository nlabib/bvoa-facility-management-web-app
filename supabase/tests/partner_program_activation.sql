BEGIN;

INSERT INTO facility (id, name) VALUES (98501, 'Program activation test');
INSERT INTO staff_users (id, email, enabled) VALUES (98501, 'program-activation@example.test', true);
INSERT INTO roles (id, code, display_name, enabled) VALUES (98501, 'PROGRAM_ACTIVATION_TEST', 'Program activation test', true);
INSERT INTO permissions (code) VALUES ('PROGRAM_MANAGE'), ('STORAGE_BIN_MANAGE') ON CONFLICT (code) DO NOTHING;
INSERT INTO role_permissions (role_id, permission_id)
SELECT 98501, id FROM permissions WHERE code IN ('PROGRAM_MANAGE', 'STORAGE_BIN_MANAGE');
INSERT INTO facility_staff_roles (staff_user_id, facility_id, role_id) VALUES (98501, 98501, 98501);
SELECT set_config('request.jwt.claims', '{"email":"program-activation@example.test"}', true);

DO $$
DECLARE
    v_program_id bigint;
    v_bin_id bigint;
    v_failed boolean := false;
BEGIN
    INSERT INTO shelter_programs (facility_id, code, display_name, enabled)
    VALUES (98501, 'ACTIVATION_TEST', 'Inactive program', false)
    RETURNING id INTO v_program_id;
    INSERT INTO storage_bin (facility_id, bin_number) VALUES (98501, 1) RETURNING id INTO v_bin_id;

    PERFORM save_partner_program_with_bins(98501, v_program_id, 'Activated', '', 'INTERNAL', 1, true, NULL, ARRAY[v_bin_id]);
    IF NOT EXISTS (SELECT 1 FROM shelter_programs WHERE id = v_program_id AND enabled AND allocated_bins = 1 AND display_name = 'Activated')
       OR NOT EXISTS (SELECT 1 FROM storage_bin WHERE id = v_bin_id AND program_id = v_program_id) THEN
        RAISE EXCEPTION 'Program activation or bin allocation failed';
    END IF;

    PERFORM save_partner_program_with_bins(98501, v_program_id, 'Inactive', '', 'INTERNAL', 1, false, NULL, ARRAY[v_bin_id]);
    BEGIN
        PERFORM save_partner_program_with_bins(98501, v_program_id, '', '', 'INTERNAL', 0, true, NULL, ARRAY[]::bigint[]);
    EXCEPTION WHEN SQLSTATE 'P0001' THEN
        v_failed := true;
    END;
    IF NOT v_failed OR NOT EXISTS (SELECT 1 FROM shelter_programs WHERE id = v_program_id AND NOT enabled AND allocated_bins = 1 AND display_name = 'Inactive')
       OR NOT EXISTS (SELECT 1 FROM storage_bin WHERE id = v_bin_id AND program_id = v_program_id) THEN
        RAISE EXCEPTION 'Failed edit did not roll back activation and bin changes';
    END IF;
END;
$$;

ROLLBACK;
