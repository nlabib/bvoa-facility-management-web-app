-- A reservation is a nightly operational record, not a guest profile.  A caller
-- may use a name that does not yet have (or should not be matched to) a profile.
-- PostgreSQL is the final authority for active-bin exclusivity.

ALTER TABLE storage_bin
    DROP CONSTRAINT IF EXISTS fk_storage_bin_assigned_guest;

ALTER TABLE storage_bin
    DROP COLUMN IF EXISTS assigned_guest_id,
    ADD COLUMN IF NOT EXISTS linen_cleaning_count INTEGER NOT NULL DEFAULT 0;

CREATE TABLE reservation_requests (
    id BIGSERIAL PRIMARY KEY,
    facility_id INTEGER NOT NULL REFERENCES facility(id),
    service_date DATE NOT NULL,
    requested_name VARCHAR(255) NOT NULL,
    requested_name_normalized VARCHAR(255) NOT NULL,
    program_code VARCHAR(100) NOT NULL DEFAULT 'EMERGENCY_SHELTER',
    late_arrival_reason VARCHAR(30),
    outcome VARCHAR(30) NOT NULL DEFAULT 'ACCEPTED',
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_by_staff_user_id BIGINT NOT NULL REFERENCES staff_users(id),
    CONSTRAINT chk_reservation_request_outcome CHECK
        (outcome IN ('ACCEPTED', 'WAITLISTED', 'DECLINED', 'CANCELLED')),
    CONSTRAINT chk_late_arrival_reason CHECK
        (late_arrival_reason IS NULL OR late_arrival_reason IN ('EDUCATION', 'RELIGION', 'WORK'))
);

CREATE INDEX idx_reservation_requests_facility_date
    ON reservation_requests (facility_id, service_date, requested_name_normalized);

CREATE TABLE reservations (
    id BIGSERIAL PRIMARY KEY,
    request_id BIGINT NOT NULL UNIQUE REFERENCES reservation_requests(id),
    facility_id INTEGER NOT NULL REFERENCES facility(id),
    service_date DATE NOT NULL,
    -- A call is recorded even when no bin remains.  Bin allocation is a
    -- separate later step, not the meaning of a caller being on the list.
    status VARCHAR(30) NOT NULL DEFAULT 'CALLED_IN',
    checked_in_guest_id INTEGER REFERENCES guests(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    cancelled_or_released_at TIMESTAMPTZ,
    CONSTRAINT chk_reservation_status CHECK
        (status IN ('CALLED_IN', 'BIN_ASSIGNED', 'CHECKED_IN', 'NO_SHOW',
                    'CANCELLED_EARLY', 'CANCELLED_LATE', 'LEFT_EARLY', 'LEFT_LATE'))
);

CREATE INDEX idx_reservations_facility_date_status
    ON reservations (facility_id, service_date, status);

CREATE TABLE bin_assignments (
    id BIGSERIAL PRIMARY KEY,
    reservation_id BIGINT NOT NULL REFERENCES reservations(id),
    storage_bin_id INTEGER NOT NULL REFERENCES storage_bin(id),
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    assigned_by_staff_user_id BIGINT NOT NULL REFERENCES staff_users(id),
    released_at TIMESTAMPTZ,
    release_reason VARCHAR(30)
);

-- Only one current occupant per bin, and one current bin per nightly reservation.
CREATE UNIQUE INDEX uq_active_bin_assignment
    ON bin_assignments (storage_bin_id) WHERE released_at IS NULL;
CREATE UNIQUE INDEX uq_active_reservation_bin_assignment
    ON bin_assignments (reservation_id) WHERE released_at IS NULL;

CREATE TABLE check_in_confirmations (
    id BIGSERIAL PRIMARY KEY,
    reservation_id BIGINT NOT NULL REFERENCES reservations(id),
    station VARCHAR(30) NOT NULL,
    confirmed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    confirmed_by_staff_user_id BIGINT NOT NULL REFERENCES staff_users(id),
    CONSTRAINT chk_check_in_station CHECK (station IN ('FRONT_ENTRANCE', 'STORAGE_AREA')),
    CONSTRAINT uq_reservation_station_confirmation UNIQUE (reservation_id, station)
);

-- Application code scopes every lookup by facility; retain that invariant for
-- direct SQL and future code paths too.
CREATE OR REPLACE FUNCTION verify_bin_assignment_facility()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM reservations r
        JOIN storage_bin b ON b.id = NEW.storage_bin_id
        WHERE r.id = NEW.reservation_id AND r.facility_id = b.facility_id
    ) THEN
        RAISE EXCEPTION 'Bin and reservation must belong to the same facility';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_verify_bin_assignment_facility
BEFORE INSERT OR UPDATE OF reservation_id, storage_bin_id ON bin_assignments
FOR EACH ROW EXECUTE FUNCTION verify_bin_assignment_facility();

ALTER TABLE reservation_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE bin_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE check_in_confirmations ENABLE ROW LEVEL SECURITY;
