-- Seed two independent facilities for local development and integration testing.
-- Bigger Vision's address and nightly capacity are based on its public website.
-- Room names, room assignments, and the Test Annex are fixtures only.
INSERT INTO facility (name, address, dinner_cutoff_time, room_assignment_enabled, bin_count)
VALUES
    (
        'Bigger Vision of Athens Community Shelter',
        '95 North Avenue, Athens, GA 30601',
        NULL,
        TRUE,
        NULL
    ),
    (
        'BVoA Test Annex',
        'Test fixture only - no physical location',
        NULL,
        TRUE,
        8
    );

-- Each facility has its own enabled guest types.
INSERT INTO facility_guest_types_enabled (facility_id, guest_types_enabled)
SELECT facility.id, seed_type.guest_type
FROM facility
JOIN (
    VALUES
        ('Bigger Vision of Athens Community Shelter', 'Emergency'),
        ('Bigger Vision of Athens Community Shelter', 'CIP'),
        ('BVoA Test Annex', 'Emergency'),
        ('BVoA Test Annex', 'CIP'),
        ('BVoA Test Annex', 'Reserved')
) AS seed_type(facility_name, guest_type)
    ON facility.name = seed_type.facility_name;

-- Each facility receives its own configurable rules.
INSERT INTO facility_settings (
    dinner_cutoff_time,
    activity_schedule_json,
    no_show_rules_json,
    facility_id
)
SELECT
    settings.dinner_cutoff_time,
    settings.activity_schedule_json::jsonb,
    settings.no_show_rules_json::jsonb,
    facility.id
FROM facility
JOIN (
    VALUES
        (
            'Bigger Vision of Athens Community Shelter',
            NULL::VARCHAR(10),
            '{}',
            '{}'
        ),
        (
            'BVoA Test Annex',
            NULL::VARCHAR(10),
            '{}',
            '{}'
        )
) AS settings(facility_name, dinner_cutoff_time, activity_schedule_json, no_show_rules_json)
    ON facility.name = settings.facility_name;

-- Rooms remain tied to their own facility through facility_id.
INSERT INTO room (name, gender, capacity, facility_id)
SELECT room.name, room.gender, room.capacity, facility.id
FROM facility
JOIN (
    VALUES
        ('Bigger Vision of Athens Community Shelter', 'BVoA Fixture Room A', NULL, 18),
        ('Bigger Vision of Athens Community Shelter', 'BVoA Fixture Room B', NULL, 17),
        ('BVoA Test Annex', 'Test Annex Room A', NULL, 4),
        ('BVoA Test Annex', 'Test Annex Room B', NULL, 4)
) AS room(facility_name, name, gender, capacity)
    ON facility.name = room.facility_name;
