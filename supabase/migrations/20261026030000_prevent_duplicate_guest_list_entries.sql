-- A linked guest profile may have one active entry per facility-night. Caller-only
-- entries remain unrestricted because they intentionally have no guest profile.
CREATE UNIQUE INDEX uq_active_guest_list_profile
    ON reservations (facility_id, service_date, listed_guest_id)
    WHERE listed_guest_id IS NOT NULL AND removed_from_list_at IS NULL;
