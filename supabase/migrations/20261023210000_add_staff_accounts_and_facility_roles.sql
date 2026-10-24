-- Staff identities are global; role assignments are scoped to a facility.
-- This allows a person, for example, to be STAFF at one location and an
-- ADMIN or PROGRAM_MANAGER at another without granting either role globally.
CREATE TABLE staff_users (
    id BIGSERIAL PRIMARY KEY,
    email VARCHAR(320) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_staff_users_email UNIQUE (email)
);

CREATE TABLE facility_staff_roles (
    id BIGSERIAL PRIMARY KEY,
    staff_user_id BIGINT NOT NULL REFERENCES staff_users(id) ON DELETE CASCADE,
    facility_id INT NOT NULL REFERENCES facility(id) ON DELETE CASCADE,
    role VARCHAR(50) NOT NULL,
    CONSTRAINT ck_facility_staff_roles_role
        CHECK (role IN ('ADMIN', 'STAFF', 'PROGRAM_MANAGER', 'PARTNER_PROGRAM', 'REPORTER')),
    CONSTRAINT uq_facility_staff_role UNIQUE (staff_user_id, facility_id, role)
);

CREATE INDEX idx_facility_staff_roles_facility_user
    ON facility_staff_roles (facility_id, staff_user_id);

ALTER TABLE staff_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE facility_staff_roles ENABLE ROW LEVEL SECURITY;
