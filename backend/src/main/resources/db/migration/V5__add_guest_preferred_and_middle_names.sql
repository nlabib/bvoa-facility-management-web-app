ALTER TABLE guests
    ADD COLUMN preferred_name VARCHAR(100),
    ADD COLUMN middle_names VARCHAR(255);

CREATE INDEX idx_guests_active_preferred_name
    ON guests (LOWER(preferred_name))
    WHERE merged_into_guest_id IS NULL;

CREATE INDEX idx_guests_active_middle_names
    ON guests (LOWER(middle_names))
    WHERE merged_into_guest_id IS NULL;
