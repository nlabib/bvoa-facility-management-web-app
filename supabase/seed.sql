-- Local development data. `supabase start` and `supabase db reset` run this
-- file after the migrations, on the LOCAL database only. It is never applied
-- to the hosted Supabase project.
--
-- The migrations create the schema but no facility, roles or staff, so a
-- fresh database would have nobody who can approve sign-ups. This seeds:
--   * facility 1 (the default VITE_FACILITY_ID) with 30 storage bins,
--   * an ADMIN role holding every permission the database functions check,
--   * the staff account admin@example.com with ADMIN at facility 1.
-- Sign up in the app as admin@example.com (any password) to use that account:
-- the roles are already waiting for that email.

INSERT INTO facility (id, name, bin_count)
VALUES (1, 'Local Development Facility', 30)
ON CONFLICT (id) DO NOTHING;
SELECT setval(pg_get_serial_sequence('facility', 'id'), GREATEST((SELECT MAX(id) FROM facility), 1));

INSERT INTO storage_bin (facility_id, bin_number, linens_fresh)
SELECT 1, n, TRUE
FROM generate_series(1, 30) AS n
WHERE NOT EXISTS (SELECT 1 FROM storage_bin b WHERE b.facility_id = 1 AND b.bin_number = n);

INSERT INTO roles (code, display_name, description, enabled)
VALUES ('ADMIN', 'Administrator', 'Full access at the facilities where it is assigned.', TRUE)
ON CONFLICT (code) DO NOTHING;

INSERT INTO permissions (code, description)
VALUES
    ('GUEST_READ', 'View guests'),
    ('GUEST_CREATE', 'Create guests'),
    ('GUEST_UPDATE', 'Edit, merge, delete and suspend guests'),
    ('ACTIVITY_CREATE', 'Record activity attendance'),
    ('RESERVATION_CREATE', 'Add guests to the nightly list'),
    ('RESERVATION_READ', 'View the nightly list'),
    ('RESERVATION_UPDATE', 'Change nightly list status'),
    ('BIN_ASSIGN', 'Assign storage bins'),
    ('CHECK_IN_CONFIRM', 'Confirm check-in'),
    ('FACILITY_CONFIGURE', 'Edit facility configuration and suspension rules'),
    ('STORAGE_BIN_MANAGE', 'View and manage storage-bin cleaning status'),
    ('STAFF_ROLE_MANAGE', 'Create staff accounts and manage facility role assignments')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r CROSS JOIN permissions p
WHERE r.code = 'ADMIN'
ON CONFLICT (role_id, permission_id) DO NOTHING;

INSERT INTO staff_users (email, enabled)
VALUES ('admin@example.com', TRUE)
ON CONFLICT (email) DO NOTHING;

INSERT INTO facility_staff_roles (staff_user_id, facility_id, role_id)
SELECT s.id, 1, r.id
FROM staff_users s, roles r
WHERE s.email = 'admin@example.com' AND r.code = 'ADMIN'
ON CONFLICT (staff_user_id, facility_id, role_id) DO NOTHING;
