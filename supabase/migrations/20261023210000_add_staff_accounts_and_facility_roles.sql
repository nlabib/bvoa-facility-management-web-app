-- Staff identities are global; access grants are scoped to a facility.
-- Roles and permissions are data instead of enums so administrators can add
-- them through a future frontend without a source-code or schema change.
CREATE TABLE staff_users (
    id BIGSERIAL PRIMARY KEY,
    email VARCHAR(320) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_staff_users_email UNIQUE (email)
);

CREATE TABLE roles (
    id BIGSERIAL PRIMARY KEY,
    code VARCHAR(100) NOT NULL,
    display_name VARCHAR(100) NOT NULL,
    description TEXT,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    CONSTRAINT uq_roles_code UNIQUE (code)
);

CREATE TABLE permissions (
    id BIGSERIAL PRIMARY KEY,
    code VARCHAR(150) NOT NULL,
    description TEXT,
    CONSTRAINT uq_permissions_code UNIQUE (code)
);

CREATE TABLE role_permissions (
    id BIGSERIAL PRIMARY KEY,
    role_id BIGINT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    permission_id BIGINT NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
    CONSTRAINT uq_role_permission UNIQUE (role_id, permission_id)
);

CREATE TABLE facility_staff_roles (
    id BIGSERIAL PRIMARY KEY,
    staff_user_id BIGINT NOT NULL REFERENCES staff_users(id) ON DELETE CASCADE,
    facility_id INT NOT NULL REFERENCES facility(id) ON DELETE CASCADE,
    role_id BIGINT NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
    CONSTRAINT uq_facility_staff_role UNIQUE (staff_user_id, facility_id, role_id)
);

-- A direct grant/revocation takes precedence over a user's role-derived
-- permission at this facility. This provides an audited future path for
-- individual exceptions without cloning an entire role.
CREATE TABLE facility_staff_permission_overrides (
    id BIGSERIAL PRIMARY KEY,
    staff_user_id BIGINT NOT NULL REFERENCES staff_users(id) ON DELETE CASCADE,
    facility_id INT NOT NULL REFERENCES facility(id) ON DELETE CASCADE,
    permission_id BIGINT NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
    granted BOOLEAN NOT NULL,
    CONSTRAINT uq_facility_staff_permission_override
        UNIQUE (staff_user_id, facility_id, permission_id)
);

CREATE INDEX idx_facility_staff_roles_facility_user
    ON facility_staff_roles (facility_id, staff_user_id);

ALTER TABLE staff_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE facility_staff_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE facility_staff_permission_overrides ENABLE ROW LEVEL SECURITY;
