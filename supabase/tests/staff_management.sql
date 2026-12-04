-- Port of backend StaffManagementTests (issue #87): roles are global, role
-- assignments are per facility, and the ADMIN role cannot be edited or deleted.

BEGIN;
\ir lib/helpers.sql

INSERT INTO facility (id, name) VALUES (92007, 'Staff Management Test'), (92008, 'Staff Management Other Test');
INSERT INTO permissions (code, description) VALUES
    ('TEST_PERMISSION', 'Test permission'), ('OTHER_TEST_PERMISSION', 'Another test permission')
ON CONFLICT (code) DO NOTHING;
SELECT test.grant_permission('manager@example.org', 92007, 'STAFF_ROLE_MANAGE');

SELECT test.sign_in('manager@example.org');

-- createsGlobalRoleAndAssignsItOnlyAtSelectedFacility
DO $$
DECLARE
    v_role jsonb := test.call($q$SELECT create_role(92007, 'test_staff', 'Test Staff', 'A test role', ARRAY['TEST_PERMISSION'])$q$);
    v_created jsonb;
    v_listed jsonb;
BEGIN
    PERFORM test.assert_equal(v_role ->> 'code', 'TEST_STAFF', 'role codes are normalized to upper case');
    PERFORM test.assert_equal(v_role -> 'permissions', '["TEST_PERMISSION"]'::jsonb, 'a new role has the chosen permissions');

    v_created := test.call($q$SELECT create_staff_member(92007, ' New.Staff@Example.org ', ARRAY['TEST_STAFF'])$q$);
    PERFORM test.assert_equal(v_created ->> 'email', 'new.staff@example.org', 'staff emails are trimmed and lower-cased');

    SELECT member INTO v_listed
    FROM jsonb_array_elements(test.call('SELECT get_staff_management(92007)') -> 'staff') AS member
    WHERE member ->> 'email' = 'new.staff@example.org';
    PERFORM test.assert_equal(v_listed -> 'roles', '["TEST_STAFF"]'::jsonb, 'the new staff member is listed with the role at this facility');
END $$;
SELECT test.sign_out();
SELECT test.assert(EXISTS (
    SELECT 1 FROM facility_staff_roles fsr
    JOIN staff_users s ON s.id = fsr.staff_user_id
    JOIN roles r ON r.id = fsr.role_id
    WHERE fsr.facility_id = 92007 AND s.email = 'new.staff@example.org' AND r.code = 'TEST_STAFF'),
    'the role is assigned at the selected facility');
SELECT test.assert(NOT EXISTS (
    SELECT 1 FROM facility_staff_roles fsr JOIN staff_users s ON s.id = fsr.staff_user_id
    WHERE s.email = 'new.staff@example.org' AND fsr.facility_id <> 92007),
    'the role is not assigned at any other facility');
SELECT test.assert((SELECT password_hash IS NULL FROM staff_users WHERE email = 'new.staff@example.org'),
    'staff added by an administrator have no stored password');

-- addingAnExistingSignedUpAccountApprovesItAtTheFacility
INSERT INTO staff_users (email, enabled) VALUES ('signed.up@example.org', TRUE);
SELECT test.sign_in('manager@example.org');
SELECT create_staff_member(92007, 'signed.up@example.org', ARRAY['TEST_STAFF']);
SELECT test.assert_equal(
    (SELECT member -> 'roles' FROM jsonb_array_elements(test.call('SELECT get_staff_management(92007)') -> 'staff') AS member
     WHERE member ->> 'email' = 'signed.up@example.org'),
    '["TEST_STAFF"]'::jsonb, 'adding an account that already signed up approves it at the facility');

-- updatesRolePermissionsToMatchTheSelectedActivities
SELECT test.assert_equal(
    test.call($q$SELECT update_role_permissions(92007, 'test_staff', ARRAY['OTHER_TEST_PERMISSION'])$q$) -> 'permissions',
    '["OTHER_TEST_PERMISSION"]'::jsonb, 'updating role permissions returns the new set');
SELECT test.sign_out();
SELECT test.assert_equal(
    (SELECT array_agg(p.code ORDER BY p.code) FROM role_permissions rp
     JOIN roles r ON r.id = rp.role_id JOIN permissions p ON p.id = rp.permission_id
     WHERE r.code = 'TEST_STAFF'),
    ARRAY['OTHER_TEST_PERMISSION']::varchar[], 'the old permission is removed and only the new one is stored');

-- updatesRoleNameAndDescriptionWithoutChangingItsPermissions
SELECT test.sign_in('manager@example.org');
DO $$
DECLARE v_role jsonb := test.call($q$SELECT update_role_details(92007, 'test_staff', 'Updated Staff', 'Updated description')$q$);
BEGIN
    PERFORM test.assert_equal(v_role ->> 'displayName', 'Updated Staff', 'the role name is updated');
    PERFORM test.assert_equal(v_role ->> 'description', 'Updated description', 'the role description is updated');
    PERFORM test.assert_equal(v_role -> 'permissions', '["OTHER_TEST_PERMISSION"]'::jsonb, 'renaming keeps the role permissions');
END $$;
SELECT test.sign_out();

-- preventsAdminRolePermissionsFromBeingChanged
INSERT INTO roles (code, display_name, description, enabled)
VALUES ('ADMIN', 'Administrator', 'Protected role', TRUE) ON CONFLICT (code) DO NOTHING;
DELETE FROM role_permissions WHERE role_id = (SELECT id FROM roles WHERE code = 'ADMIN');
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r, permissions p WHERE r.code = 'ADMIN' AND p.code = 'TEST_PERMISSION';
SELECT test.sign_in('manager@example.org');
SELECT test.expect_failure($q$SELECT update_role_permissions(92007, 'admin', ARRAY['OTHER_TEST_PERMISSION'])$q$, '403',
    'ADMIN role permissions cannot be changed');
SELECT test.expect_failure($q$SELECT delete_role(92007, 'ADMIN')$q$, '403', 'the ADMIN role cannot be deleted');
SELECT test.sign_out();
SELECT test.assert_equal(
    (SELECT array_agg(p.code ORDER BY p.code) FROM role_permissions rp
     JOIN roles r ON r.id = rp.role_id JOIN permissions p ON p.id = rp.permission_id WHERE r.code = 'ADMIN'),
    ARRAY['TEST_PERMISSION']::varchar[], 'ADMIN keeps its permissions after the refused change');

-- deletesRoleAndItsAssignmentsGlobally
SELECT test.sign_in('manager@example.org');
SELECT create_role(92007, 'test_delete', 'Delete Test', NULL, ARRAY['TEST_PERMISSION']);
SELECT test.sign_out();
INSERT INTO staff_users (email, enabled) VALUES ('role.delete@example.org', TRUE);
INSERT INTO facility_staff_roles (staff_user_id, facility_id, role_id)
SELECT s.id, f.id, r.id FROM staff_users s, roles r, (VALUES (92007), (92008)) AS f(id)
WHERE s.email = 'role.delete@example.org' AND r.code = 'TEST_DELETE';
SELECT id AS deleted_role_id FROM roles WHERE code = 'TEST_DELETE' \gset
SELECT test.sign_in('manager@example.org');
SELECT delete_role(92007, 'test_delete');
SELECT test.sign_out();
SELECT test.assert(NOT EXISTS (SELECT 1 FROM roles WHERE code = 'TEST_DELETE'), 'the deleted role is gone');
SELECT test.assert(NOT EXISTS (SELECT 1 FROM facility_staff_roles WHERE role_id = :deleted_role_id),
    'its assignments are removed at every facility');
SELECT test.assert(NOT EXISTS (SELECT 1 FROM role_permissions WHERE role_id = :deleted_role_id),
    'its permissions are removed');

-- updatesAndRemovesStaffRolesOnlyAtTheSelectedFacility
SELECT test.sign_in('manager@example.org');
SELECT create_role(92007, 'test_other', 'Other Test', NULL, ARRAY['OTHER_TEST_PERMISSION']);
SELECT test.sign_out();
INSERT INTO staff_users (email, enabled) VALUES ('facility.edit@example.org', TRUE);
INSERT INTO facility_staff_roles (staff_user_id, facility_id, role_id)
SELECT s.id, f.id, r.id FROM staff_users s, roles r, (VALUES (92007), (92008)) AS f(id)
WHERE s.email = 'facility.edit@example.org' AND r.code = 'TEST_STAFF';
SELECT test.grant_permission('facility.edit@example.org', 92007, 'TEST_PERMISSION');

SELECT test.sign_in('manager@example.org');
SELECT test.assert_equal(
    test.call($q$SELECT update_facility_staff_roles(92007, 'facility.edit@example.org', ARRAY['TEST_OTHER'])$q$) -> 'roles',
    '["TEST_OTHER"]'::jsonb, 'staff roles are replaced at the selected facility');
SELECT test.sign_out();
SELECT test.assert_equal(
    (SELECT array_agg(f.facility_id::text || ':' || r.code ORDER BY f.facility_id, r.code)
     FROM facility_staff_roles f JOIN roles r ON r.id = f.role_id JOIN staff_users s ON s.id = f.staff_user_id
     WHERE s.email = 'facility.edit@example.org'),
    ARRAY['92007:TEST_OTHER', '92008:TEST_STAFF'], 'roles at the other facility are untouched');

SELECT test.sign_in('manager@example.org');
SELECT remove_staff_from_facility(92007, 'facility.edit@example.org');
SELECT test.sign_out();
SELECT test.assert_equal(
    (SELECT array_agg(f.facility_id ORDER BY f.facility_id)
     FROM facility_staff_roles f JOIN staff_users s ON s.id = f.staff_user_id
     WHERE s.email = 'facility.edit@example.org'),
    ARRAY[92008]::bigint[], 'removing staff from a facility keeps their roles elsewhere');
SELECT test.assert(NOT EXISTS (
    SELECT 1 FROM facility_staff_permission_overrides o JOIN staff_users s ON s.id = o.staff_user_id
    WHERE s.email = 'facility.edit@example.org' AND o.facility_id = 92007),
    'removing staff from a facility also removes their permission overrides there');
SELECT test.assert(EXISTS (SELECT 1 FROM staff_users WHERE email = 'facility.edit@example.org'),
    'the staff account itself is kept');

ROLLBACK;
