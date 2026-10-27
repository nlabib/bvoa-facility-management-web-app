-- Removing a row hides it from the operational Guest list but retains the
-- reservation, status, and bin-assignment history for audit/reporting.
ALTER TABLE reservations
    ADD COLUMN removed_from_list_at TIMESTAMPTZ;

CREATE INDEX idx_reservations_active_guest_list
    ON reservations (facility_id, service_date)
    WHERE removed_from_list_at IS NULL;
