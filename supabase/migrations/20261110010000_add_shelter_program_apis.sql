-- SCRUM-154: facility-scoped shelter program and participation APIs.
-- All access stays behind SECURITY DEFINER RPCs; table RLS has no direct
-- policies, so a caller cannot bypass the facility and permission checks.

INSERT INTO permissions (code, description)
VALUES
    ('PROGRAM_MANAGE', 'Configure facility shelter programs'),
    ('PROGRAM_PARTICIPATION_MANAGE', 'Record facility program participation')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT role.id, permission.id
FROM roles role
JOIN permissions permission ON permission.code IN (
    'PROGRAM_MANAGE', 'PROGRAM_PARTICIPATION_MANAGE'
)
WHERE role.code = 'ADMIN'
ON CONFLICT (role_id, permission_id) DO NOTHING;

CREATE TABLE IF NOT EXISTS shelter_programs (
    id BIGSERIAL PRIMARY KEY,
    facility_id BIGINT NOT NULL REFERENCES facility(id) ON DELETE CASCADE,
    code VARCHAR(100) NOT NULL,
    display_name VARCHAR(255) NOT NULL,
    no_show_exempt BOOLEAN NOT NULL DEFAULT FALSE,
    reserved_capacity INTEGER NOT NULL DEFAULT 0 CHECK (reserved_capacity >= 0),
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_shelter_program_facility_code UNIQUE (facility_id, code),
    CONSTRAINT uq_shelter_program_id_facility UNIQUE (id, facility_id)
);

CREATE TABLE IF NOT EXISTS program_participations (
    id BIGSERIAL PRIMARY KEY,
    facility_id BIGINT NOT NULL,
    program_id BIGINT NOT NULL,
    guest_id BIGINT NOT NULL REFERENCES guests(id) ON DELETE CASCADE,
    started_on DATE NOT NULL DEFAULT CURRENT_DATE,
    ended_on DATE,
    recorded_by_staff_user_id BIGINT NOT NULL REFERENCES staff_users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_program_participation_facility
        FOREIGN KEY (program_id, facility_id) REFERENCES shelter_programs (id, facility_id),
    CONSTRAINT chk_program_participation_dates CHECK (ended_on IS NULL OR ended_on >= started_on)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_active_program_participation
    ON program_participations (program_id, guest_id)
    WHERE ended_on IS NULL;
CREATE INDEX IF NOT EXISTS idx_program_participations_facility_guest
    ON program_participations (facility_id, guest_id, started_on DESC);

ALTER TABLE shelter_programs ENABLE ROW LEVEL SECURITY;
ALTER TABLE program_participations ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION bvoa_normalize_program_code(p_code text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_code text := UPPER(COALESCE(bvoa_blank_to_null(p_code), ''));
BEGIN
    IF v_code !~ '^[A-Z][A-Z0-9_]{1,99}$' THEN
        PERFORM bvoa_error(400, 'Program code must use letters, numbers, and underscores and start with a letter');
    END IF;
    RETURN v_code;
END;
$$;

CREATE OR REPLACE FUNCTION list_shelter_programs(p_facility_id bigint)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'RESERVATION_READ');
    RETURN COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
            'id', program.id,
            'code', program.code,
            'displayName', program.display_name,
            'noShowExempt', program.no_show_exempt,
            'reservedCapacity', program.reserved_capacity,
            'enabled', program.enabled
        ) ORDER BY program.display_name, program.id)
        FROM shelter_programs program
        WHERE program.facility_id = p_facility_id
    ), '[]'::jsonb);
END;
$$;

CREATE OR REPLACE FUNCTION save_shelter_program(
    p_facility_id bigint,
    p_code text,
    p_display_name text,
    p_no_show_exempt boolean DEFAULT FALSE,
    p_reserved_capacity integer DEFAULT 0,
    p_enabled boolean DEFAULT TRUE
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_program shelter_programs%ROWTYPE;
    v_code text;
    v_name text;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'PROGRAM_MANAGE');
    v_code := bvoa_normalize_program_code(p_code);
    v_name := bvoa_blank_to_null(p_display_name);
    IF v_name IS NULL OR length(v_name) > 255 THEN
        PERFORM bvoa_error(400, 'Program display name is required and must be 255 characters or fewer');
    END IF;
    IF p_reserved_capacity IS NULL OR p_reserved_capacity < 0 THEN
        PERFORM bvoa_error(400, 'Reserved capacity must be zero or greater');
    END IF;

    INSERT INTO shelter_programs (
        facility_id, code, display_name, no_show_exempt, reserved_capacity, enabled
    ) VALUES (
        p_facility_id, v_code, v_name, COALESCE(p_no_show_exempt, FALSE), p_reserved_capacity, COALESCE(p_enabled, TRUE)
    )
    ON CONFLICT (facility_id, code) DO UPDATE SET
        display_name = EXCLUDED.display_name,
        no_show_exempt = EXCLUDED.no_show_exempt,
        reserved_capacity = EXCLUDED.reserved_capacity,
        enabled = EXCLUDED.enabled,
        updated_at = NOW()
    RETURNING * INTO v_program;

    RETURN jsonb_build_object(
        'id', v_program.id,
        'code', v_program.code,
        'displayName', v_program.display_name,
        'noShowExempt', v_program.no_show_exempt,
        'reservedCapacity', v_program.reserved_capacity,
        'enabled', v_program.enabled
    );
END;
$$;

CREATE OR REPLACE FUNCTION record_program_participation(
    p_facility_id bigint,
    p_program_id bigint,
    p_guest_id bigint,
    p_started_on date DEFAULT CURRENT_DATE
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_participation program_participations%ROWTYPE;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'PROGRAM_PARTICIPATION_MANAGE');
    IF p_started_on IS NULL THEN
        PERFORM bvoa_error(400, 'Participation start date is required');
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM shelter_programs
        WHERE id = p_program_id AND facility_id = p_facility_id AND enabled
    ) THEN
        PERFORM bvoa_error(404, 'Enabled program not found at this facility');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM guests WHERE id = p_guest_id AND merged_into_guest_id IS NULL) THEN
        PERFORM bvoa_error(404, 'Active guest profile not found');
    END IF;
    IF EXISTS (
        SELECT 1 FROM program_participations
        WHERE program_id = p_program_id AND guest_id = p_guest_id AND ended_on IS NULL
    ) THEN
        PERFORM bvoa_error(409, 'Guest is already an active participant in this program');
    END IF;

    INSERT INTO program_participations (
        facility_id, program_id, guest_id, started_on, recorded_by_staff_user_id
    ) VALUES (
        p_facility_id, p_program_id, p_guest_id, p_started_on, v_staff_id
    ) RETURNING * INTO v_participation;

    RETURN jsonb_build_object(
        'id', v_participation.id,
        'programId', v_participation.program_id,
        'guestId', v_participation.guest_id,
        'startedOn', v_participation.started_on,
        'endedOn', v_participation.ended_on
    );
END;
$$;

CREATE OR REPLACE FUNCTION end_program_participation(
    p_facility_id bigint,
    p_participation_id bigint,
    p_ended_on date DEFAULT CURRENT_DATE
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_participation program_participations%ROWTYPE;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'PROGRAM_PARTICIPATION_MANAGE');
    IF p_ended_on IS NULL THEN
        PERFORM bvoa_error(400, 'Participation end date is required');
    END IF;

    UPDATE program_participations
    SET ended_on = p_ended_on
    WHERE id = p_participation_id
      AND facility_id = p_facility_id
      AND ended_on IS NULL
      AND p_ended_on >= started_on
    RETURNING * INTO v_participation;

    IF NOT FOUND THEN
        PERFORM bvoa_error(404, 'Active program participation not found');
    END IF;
    RETURN jsonb_build_object(
        'id', v_participation.id,
        'programId', v_participation.program_id,
        'guestId', v_participation.guest_id,
        'startedOn', v_participation.started_on,
        'endedOn', v_participation.ended_on
    );
END;
$$;

CREATE OR REPLACE FUNCTION list_program_participations(
    p_facility_id bigint,
    p_program_id bigint,
    p_as_of date DEFAULT CURRENT_DATE
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'PROGRAM_PARTICIPATION_MANAGE');
    IF p_as_of IS NULL THEN
        PERFORM bvoa_error(400, 'As-of date is required');
    END IF;
    RETURN COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
            'id', participation.id,
            'programId', participation.program_id,
            'guestId', participation.guest_id,
            'guestName', guest.name,
            'startedOn', participation.started_on,
            'endedOn', participation.ended_on
        ) ORDER BY guest.name, participation.id)
        FROM program_participations participation
        JOIN guests guest ON guest.id = participation.guest_id
        WHERE participation.facility_id = p_facility_id
          AND participation.program_id = p_program_id
          AND participation.started_on <= p_as_of
          AND (participation.ended_on IS NULL OR participation.ended_on >= p_as_of)
    ), '[]'::jsonb);
END;
$$;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        GRANT EXECUTE ON FUNCTION list_shelter_programs(bigint) TO authenticated;
        GRANT EXECUTE ON FUNCTION save_shelter_program(bigint, text, text, boolean, integer, boolean) TO authenticated;
        GRANT EXECUTE ON FUNCTION record_program_participation(bigint, bigint, bigint, date) TO authenticated;
        GRANT EXECUTE ON FUNCTION end_program_participation(bigint, bigint, date) TO authenticated;
        GRANT EXECUTE ON FUNCTION list_program_participations(bigint, bigint, date) TO authenticated;
    END IF;
END;
$$;
