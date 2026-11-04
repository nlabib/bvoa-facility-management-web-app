CREATE TABLE activities (
    id BIGSERIAL PRIMARY KEY,
    guest_id INTEGER NOT NULL REFERENCES guests(id),
    facility_id INTEGER NOT NULL REFERENCES facility(id),
    activity_type VARCHAR(100) NOT NULL,
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_activities_facility_recorded_at ON activities (facility_id, recorded_at);
CREATE INDEX idx_activities_guest_recorded_at ON activities (guest_id, recorded_at);
ALTER TABLE activities ENABLE ROW LEVEL SECURITY;
