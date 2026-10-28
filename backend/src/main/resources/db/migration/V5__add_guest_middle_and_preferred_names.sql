-- Guests may give middle name(s) and a preferred name. Both are optional and
-- searchable alongside first and last name; neither changes the display name.
ALTER TABLE guests
    ADD COLUMN middle_name VARCHAR(255),
    ADD COLUMN preferred_name VARCHAR(100);
