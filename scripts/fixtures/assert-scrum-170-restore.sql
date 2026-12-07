-- SCRUM-170: assert that the synthetic graph survived a restore.
-- This exits non-zero on the first missing relationship or unsafe sequence.

DO $$
DECLARE
    v_facility_id bigint;
    v_guest_id bigint;
    v_next_guest_id bigint;
BEGIN
    SELECT id INTO v_facility_id
    FROM facility
    WHERE name = 'SCRUM-170 Synthetic Facility';

    IF v_facility_id IS NULL THEN
        RAISE EXCEPTION 'SCRUM-170 fixture facility is missing after restore';
    END IF;

    SELECT id INTO v_guest_id
    FROM guests
    WHERE first_name = 'Avery' AND last_name = 'Restore' AND merged_into_guest_id IS NULL;

    IF v_guest_id IS NULL THEN
        RAISE EXCEPTION 'SCRUM-170 fixture guest is missing after restore';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM reservation_requests request
        JOIN reservations reservation ON reservation.request_id = request.id
        JOIN bin_assignments assignment ON assignment.reservation_id = reservation.id
        JOIN storage_bin bin ON bin.id = assignment.storage_bin_id
        JOIN room ON room.id = reservation.room_id
        WHERE request.facility_id = v_facility_id
          AND request.program_code = 'RESTORE_FIXTURE'
          AND reservation.checked_in_guest_id = v_guest_id
          AND reservation.status = 'CHECKED_IN'
          AND assignment.released_at IS NULL
          AND bin.program_id = (
              SELECT id FROM shelter_programs
              WHERE facility_id = v_facility_id AND code = 'RESTORE_FIXTURE'
          )
          AND room.facility_id = v_facility_id
    ) THEN
        RAISE EXCEPTION 'SCRUM-170 reservation, room, bin, and program links did not survive restore';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM guest_intake_survey
        WHERE facility_id = v_facility_id
          AND guest_id = v_guest_id
          AND responses_json ->> 'fixture' = 'SCRUM-170'
    ) OR NOT EXISTS (
        SELECT 1 FROM guest_emergency_contact
        WHERE guest_id = v_guest_id AND is_primary
    ) OR NOT EXISTS (
        SELECT 1 FROM program_participations participation
        JOIN shelter_programs program ON program.id = participation.program_id
        WHERE participation.facility_id = v_facility_id
          AND participation.guest_id = v_guest_id
          AND program.code = 'RESTORE_FIXTURE'
    ) OR NOT EXISTS (
        SELECT 1 FROM facility_events event
        JOIN activities activity
          ON activity.facility_id = event.facility_id AND activity.activity_type = event.name
        WHERE event.facility_id = v_facility_id AND event.name = 'Restore Fixture Dinner'
    ) THEN
        RAISE EXCEPTION 'SCRUM-170 survey, contact, participation, or activity data is missing after restore';
    END IF;

    INSERT INTO guests (name, first_name, last_name)
    VALUES ('SCRUM-170 Sequence Probe', 'Sequence', 'Probe')
    RETURNING id INTO v_next_guest_id;

    IF v_next_guest_id <= v_guest_id THEN
        RAISE EXCEPTION 'Guest ID sequence was not advanced by the restored data';
    END IF;
END;
$$;
