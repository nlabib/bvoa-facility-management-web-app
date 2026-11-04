-- Distinguishes an untouched bin selector from an explicit staff choice of
-- "Unassigned" after front-door check-in.
ALTER TABLE reservations
    ADD COLUMN bin_selection_made_at TIMESTAMPTZ;
