-- Administrators set a standard suspension length per kind of incident on the
-- Admin page. Rules belong to one facility and keep the order staff gave them.
CREATE TABLE IF NOT EXISTS suspension_rules (
    id BIGSERIAL PRIMARY KEY,
    facility_id BIGINT NOT NULL REFERENCES facility(id) ON DELETE CASCADE,
    reason VARCHAR(255) NOT NULL,
    duration_days INTEGER NOT NULL CHECK (duration_days BETWEEN 0 AND 3650),
    sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_suspension_rules_facility
    ON suspension_rules (facility_id, sort_order);

ALTER TABLE suspension_rules ENABLE ROW LEVEL SECURITY;

-- Editing facility configuration is its own permission so it can be granted
-- to administrators without giving every staff member access.
INSERT INTO permissions (code, description)
VALUES ('FACILITY_CONFIGURE', 'Edit facility configuration and suspension rules')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT role.id, permission.id
FROM roles role
JOIN permissions permission ON permission.code = 'FACILITY_CONFIGURE'
WHERE role.code = 'ADMIN'
ON CONFLICT (role_id, permission_id) DO NOTHING;
