INSERT INTO permissions (code, description)
VALUES ('STAFF_ROLE_MANAGE', 'Create staff accounts and manage facility role assignments')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT role.id, permission.id
FROM roles role
JOIN permissions permission ON permission.code = 'STAFF_ROLE_MANAGE'
WHERE role.code = 'ADMIN'
ON CONFLICT (role_id, permission_id) DO NOTHING;
