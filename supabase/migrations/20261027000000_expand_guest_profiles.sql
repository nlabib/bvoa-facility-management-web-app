-- Keep the Supabase-managed schema aligned with the guest-profile mappings
-- used by the application.  The backend development migration has the same
-- logical changes, but CI validates against this migration set.
ALTER TABLE guests
    ADD COLUMN IF NOT EXISTS first_name VARCHAR(100),
    ADD COLUMN IF NOT EXISTS last_name VARCHAR(100),
    ADD COLUMN IF NOT EXISTS date_of_birth DATE,
    ADD COLUMN IF NOT EXISTS gender VARCHAR(50),
    ADD COLUMN IF NOT EXISTS disability_affects_movement BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS profile_photo_url VARCHAR(2048),
    ADD COLUMN IF NOT EXISTS merged_into_guest_id BIGINT REFERENCES guests(id),
    ADD COLUMN IF NOT EXISTS merged_at TIMESTAMPTZ;

UPDATE guests
SET
    first_name = NULLIF(split_part(BTRIM(name), ' ', 1), ''),
    last_name = NULLIF(BTRIM(SUBSTRING(BTRIM(name) FROM LENGTH(split_part(BTRIM(name), ' ', 1)) + 1)), '')
WHERE first_name IS NULL AND last_name IS NULL;

CREATE INDEX IF NOT EXISTS idx_guests_active_name
    ON guests (LOWER(first_name), LOWER(last_name))
    WHERE merged_into_guest_id IS NULL;

CREATE TABLE IF NOT EXISTS guest_emergency_contact (
    id BIGSERIAL PRIMARY KEY,
    guest_id BIGINT NOT NULL REFERENCES guests(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    relationship VARCHAR(100),
    phone_number VARCHAR(50),
    email VARCHAR(255),
    is_primary BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_guest_primary_emergency_contact
    ON guest_emergency_contact (guest_id)
    WHERE is_primary;

CREATE TABLE IF NOT EXISTS guest_intake_survey (
    id BIGSERIAL PRIMARY KEY,
    guest_id BIGINT NOT NULL UNIQUE REFERENCES guests(id) ON DELETE CASCADE,
    responses_json JSONB NOT NULL,
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE reservations
    ADD COLUMN IF NOT EXISTS guest_profile_deleted BOOLEAN NOT NULL DEFAULT FALSE;
