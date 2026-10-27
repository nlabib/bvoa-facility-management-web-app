-- Preserve existing display names while allowing fast first/last-name intake.
ALTER TABLE guests
    ADD COLUMN first_name VARCHAR(100),
    ADD COLUMN last_name VARCHAR(100),
    ADD COLUMN date_of_birth DATE,
    ADD COLUMN gender VARCHAR(50),
    ADD COLUMN disability_affects_movement BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN profile_photo_url VARCHAR(2048),
    ADD COLUMN merged_into_guest_id INT REFERENCES guests(id),
    ADD COLUMN merged_at TIMESTAMPTZ;

UPDATE guests
SET
    first_name = NULLIF(split_part(BTRIM(name), ' ', 1), ''),
    last_name = NULLIF(BTRIM(SUBSTRING(BTRIM(name) FROM LENGTH(split_part(BTRIM(name), ' ', 1)) + 1)), '');

CREATE INDEX idx_guests_active_name
    ON guests (LOWER(first_name), LOWER(last_name))
    WHERE merged_into_guest_id IS NULL;

CREATE TABLE guest_emergency_contact (
    id BIGSERIAL PRIMARY KEY,
    guest_id INT NOT NULL REFERENCES guests(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    relationship VARCHAR(100),
    phone_number VARCHAR(50),
    email VARCHAR(255),
    is_primary BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE UNIQUE INDEX uq_guest_primary_emergency_contact
    ON guest_emergency_contact (guest_id)
    WHERE is_primary;

-- Intake-survey answers are deliberately separate from profile data. Profile
-- reads cannot include these confidential answers by accident.
CREATE TABLE guest_intake_survey (
    id BIGSERIAL PRIMARY KEY,
    guest_id INT NOT NULL UNIQUE REFERENCES guests(id) ON DELETE CASCADE,
    responses_json JSONB NOT NULL,
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
