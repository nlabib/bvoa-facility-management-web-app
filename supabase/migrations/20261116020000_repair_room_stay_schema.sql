-- This local database has legacy migrations recorded under the timestamp
-- versions used by the original room-stay migration. Add the missing schema
-- forward without altering existing reservation records.
ALTER TABLE reservations
    ADD COLUMN IF NOT EXISTS room_id BIGINT REFERENCES room(id);

CREATE INDEX IF NOT EXISTS idx_reservations_room_stays
    ON reservations (facility_id, service_date, room_id)
    WHERE room_id IS NOT NULL;

NOTIFY pgrst, 'reload schema';
