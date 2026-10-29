-- A suspension bars a guest from a facility from starts_on until returns_on,
-- the earliest date they may call in or stay again. Lifting a suspension
-- early keeps the record for history instead of deleting it.
CREATE TABLE IF NOT EXISTS guest_suspensions (
    id BIGSERIAL PRIMARY KEY,
    guest_id BIGINT NOT NULL REFERENCES guests(id) ON DELETE CASCADE,
    facility_id BIGINT NOT NULL REFERENCES facility(id) ON DELETE CASCADE,
    reason VARCHAR(255) NOT NULL,
    notes TEXT,
    starts_on DATE NOT NULL,
    returns_on DATE NOT NULL,
    created_by VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    lifted_at TIMESTAMPTZ,
    lifted_by VARCHAR(255),
    CONSTRAINT chk_guest_suspension_dates CHECK (returns_on > starts_on)
);

CREATE INDEX IF NOT EXISTS idx_guest_suspensions_guest
    ON guest_suspensions (guest_id, facility_id, starts_on DESC);

ALTER TABLE guest_suspensions ENABLE ROW LEVEL SECURITY;
