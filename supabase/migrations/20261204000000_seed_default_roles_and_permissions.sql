-- Default roles and permissions for every database, including production
-- (issue #114).
--
-- Until now the base permissions and the ADMIN role only existed in
-- supabase/seed.sql, which runs on LOCAL databases only. A freshly migrated
-- hosted database therefore had no ADMIN role, and the later migrations that
-- grant new permissions "to ADMIN" granted nothing. This migration creates the
-- same defaults that local development gets:
--   * every permission the database functions check, and
--   * an ADMIN role that holds all of them.
--
-- It does NOT create a facility, staff accounts or role assignments; those
-- differ per deployment (see docs/DEPLOYMENT.md for bootstrapping the first
-- administrator). Everything here is idempotent: existing permissions, roles,
-- descriptions and custom roles are left as they are, and ADMIN only gains
-- permissions it is missing.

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
    ('STAFF_ROLE_MANAGE', 'Create staff accounts and manage facility role assignments'),
    ('REPORT_VIEW', 'View facility-scoped operational reports'),
    ('PROGRAM_MANAGE', 'Configure facility shelter programs'),
    ('PROGRAM_PARTICIPATION_MANAGE', 'Record facility program participation'),
    ('SURVEY_ADMINISTER', 'Administer and update intake survey responses'),
    ('SURVEY_READ', 'Review confidential intake survey responses')
ON CONFLICT (code) DO NOTHING;

INSERT INTO roles (code, display_name, description, enabled)
VALUES ('ADMIN', 'Administrator', 'Full access at the facilities where it is assigned.', TRUE)
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT role.id, permission.id
FROM roles role
CROSS JOIN permissions permission
WHERE role.code = 'ADMIN'
ON CONFLICT (role_id, permission_id) DO NOTHING;
