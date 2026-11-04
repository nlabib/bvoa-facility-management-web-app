INSERT INTO permissions (code, description)
VALUES ('STORAGE_BIN_MANAGE', 'View and manage storage-bin cleaning status')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT role.id, permission.id
FROM roles role
JOIN permissions permission ON permission.code = 'STORAGE_BIN_MANAGE'
WHERE role.code = 'ADMIN'
ON CONFLICT (role_id, permission_id) DO NOTHING;
