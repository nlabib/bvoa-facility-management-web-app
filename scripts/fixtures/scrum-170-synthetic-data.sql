-- SCRUM-170: intentionally fictional data used to prove that a backup and
-- restore retain linked facility, guest, reservation, program, and room data.
-- Run only against a disposable local database.

DO $$
DECLARE
    v_facility_id bigint;
    v_staff_id bigint;
    v_guest_id bigint;
    v_second_guest_id bigint;
    v_room_id bigint;
    v_bin_id bigint;
    v_program_id bigint;
    v_request_id bigint;
    v_reservation_id bigint;
BEGIN
    INSERT INTO facility (name, address, bin_count, room_assignment_enabled)
    VALUES ('SCRUM-170 Synthetic Facility', '170 Example Avenue', 2, TRUE)
    RETURNING id INTO v_facility_id;

    INSERT INTO staff_users (email, enabled)
    VALUES ('scrum-170@example.test', TRUE)
    RETURNING id INTO v_staff_id;

    INSERT INTO guests (
        name, first_name, middle_names, last_name, preferred_name,
        date_of_birth, gender, disability_affects_movement,
        mobility_disability_details
    ) VALUES (
        'Avery Restore Fixture', 'Avery', 'Jordan', 'Restore', 'Aves',
        DATE '1990-01-15', 'Non-binary', TRUE,
        'Fictional mobility accommodation for restore verification.'
    ) RETURNING id INTO v_guest_id;

    INSERT INTO guests (name, first_name, last_name, date_of_birth, gender)
    VALUES ('Blake Restore Fixture', 'Blake', 'Restore', DATE '1988-06-02', 'Female')
    RETURNING id INTO v_second_guest_id;

    INSERT INTO guest_emergency_contact (guest_id, name, relationship, phone_number, is_primary)
    VALUES (v_guest_id, 'Morgan Fixture', 'Friend', '555-010-0170', TRUE);

    INSERT INTO guest_intake_survey (
        facility_id, guest_id, responses_json, submitted_by_staff_user_id
    ) VALUES (
        v_facility_id, v_guest_id,
        '{"fixture":"SCRUM-170","firstName":"Avery","preferredName":"Aves"}'::jsonb,
        v_staff_id
    );

    INSERT INTO room (name, gender, capacity, facility_id)
    VALUES ('Restore Room', 'All genders', 2, v_facility_id)
    RETURNING id INTO v_room_id;

    INSERT INTO bed (guest_type_allowed, reserved_cutoff_time, bed_number, room_id)
    VALUES ('ALL', '18:00', 1, v_room_id);

    INSERT INTO shelter_programs (
        facility_id, code, display_name, description, program_type,
        reserved_capacity, enabled
    ) VALUES (
        v_facility_id, 'RESTORE_FIXTURE', 'Restore Fixture Program',
        'Fictional program for backup verification.', 'INTERNAL', 1, TRUE
    ) RETURNING id INTO v_program_id;

    INSERT INTO storage_bin (facility_id, bin_number, linens_fresh, program_id)
    VALUES (v_facility_id, 1, TRUE, v_program_id)
    RETURNING id INTO v_bin_id;

    INSERT INTO program_participations (
        facility_id, program_id, guest_id, started_on, recorded_by_staff_user_id
    ) VALUES (v_facility_id, v_program_id, v_guest_id, DATE '2026-11-27', v_staff_id);

    INSERT INTO reservation_requests (
        facility_id, service_date, requested_name, requested_name_normalized,
        program_code, outcome, notes, created_by_staff_user_id
    ) VALUES (
        v_facility_id, DATE '2026-11-27', 'Avery Restore Fixture',
        'avery restore fixture', 'RESTORE_FIXTURE', 'ACCEPTED',
        'Fictional request for SCRUM-170 restore verification.', v_staff_id
    ) RETURNING id INTO v_request_id;

    INSERT INTO reservations (
        request_id, facility_id, service_date, status, listed_guest_id,
        checked_in_guest_id, room_id
    ) VALUES (
        v_request_id, v_facility_id, DATE '2026-11-27', 'CHECKED_IN',
        v_guest_id, v_guest_id, v_room_id
    ) RETURNING id INTO v_reservation_id;

    INSERT INTO bin_assignments (reservation_id, storage_bin_id, assigned_by_staff_user_id)
    VALUES (v_reservation_id, v_bin_id, v_staff_id);

    INSERT INTO check_in_confirmations (reservation_id, station, confirmed_by_staff_user_id)
    VALUES (v_reservation_id, 'FRONT_ENTRANCE', v_staff_id);

    INSERT INTO facility_events (
        facility_id, name, active, days_of_week, attendance_mode, scheduled_time
    ) VALUES (
        v_facility_id, 'Restore Fixture Dinner', TRUE, ARRAY[4]::smallint[],
        'AUTOMATIC', TIME '18:00'
    );

    INSERT INTO activities (guest_id, facility_id, activity_type, recorded_at)
    VALUES (
        v_guest_id, v_facility_id, 'Restore Fixture Dinner',
        TIMESTAMPTZ '2026-11-27 23:00:00+00'
    );
END;
$$;
