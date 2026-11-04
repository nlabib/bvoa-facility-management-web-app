-- A guest-list entry may be created from a selected existing profile. This is
-- a staff-selected list link, not proof that the person has checked in.
ALTER TABLE reservations
    ADD COLUMN listed_guest_id INTEGER REFERENCES guests(id);

CREATE INDEX idx_reservations_listed_guest_id ON reservations (listed_guest_id);
