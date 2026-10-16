-- Facility table stores basic facility info
CREATE TABLE facility (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    address VARCHAR(255),
    dinner_cutoff_time VARCHAR(10),
    room_assignment_enabled BOOLEAN,
    bin_count INT
);

-- Facility settings (1-to-1 with facility)
CREATE TABLE facility_settings (
    id SERIAL PRIMARY KEY,
    dinner_cutoff_time VARCHAR(10),
    activity_schedule_json JSONB, -- shower/laundry/art/movie nights
    no_show_rules_json JSONB, -- CIP rules, reserved bed rules
    facility_id INT UNIQUE REFERENCES facility(id)
);

-- Rooms inside a facility
CREATE TABLE room (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255),
    gender VARCHAR(50),
    capacity INT,
    facility_id INT REFERENCES facility(id)
);

-- Beds inside rooms
CREATE TABLE bed (
    id SERIAL PRIMARY KEY,
    guest_type_allowed VARCHAR(50),
    reserved_cutoff_time VARCHAR(10),
    room_id INT REFERENCES room(id)
);

-- Storage bins (assigned to guests)
CREATE TABLE storage_bin (
    id SERIAL PRIMARY KEY,
    last_used_date DATE,
    last_washed_date DATE,
    linens_fresh BOOLEAN,
    facility_id INT REFERENCES facility(id)
);
