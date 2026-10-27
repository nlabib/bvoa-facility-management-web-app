-- A reservation keeps its recorded name after the linked guest profile is
-- deleted. This flag lets the operational list distinguish that case from a
-- name-only reservation that never had a profile.
ALTER TABLE reservations
    ADD COLUMN IF NOT EXISTS guest_profile_deleted BOOLEAN NOT NULL DEFAULT FALSE;
