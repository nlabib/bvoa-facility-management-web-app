-- Local-development fixture: 24 entirely fictional guest profiles, their
-- Guest List history, and attendance at the facility events already configured
-- for each date. It is safe to rerun: existing profiles with these names are
-- reused and duplicate active Guest List entries/attendance are skipped.
DO $$
DECLARE
  v_facility_id bigint;
  v_staff_id bigint;
  v_guest_id bigint;
  v_request_id bigint;
  v_service_dates date[];
  v_service_date date;
  v_status text;
  v_event record;
  v_seed record;
  v_date_index integer;
BEGIN
  SELECT id INTO v_facility_id FROM facility ORDER BY id LIMIT 1;
  SELECT id INTO v_staff_id FROM staff_users ORDER BY id LIMIT 1;
  IF v_facility_id IS NULL OR v_staff_id IS NULL THEN
    RAISE EXCEPTION 'A facility and staff user are required before loading demo guests';
  END IF;

  -- The last item is the current Guest List date. The earlier dates cover
  -- multiple weekdays so every configured recurring event can have attendance.
  v_service_dates := ARRAY[
    bvoa_current_service_date() - 14,
    bvoa_current_service_date() - 7,
    bvoa_current_service_date() - 5,
    bvoa_current_service_date() - 3,
    bvoa_current_service_date() - 1,
    bvoa_current_service_date()
  ];

  FOR v_seed IN
    SELECT * FROM (VALUES
      (1,  'Amelia',  'Bennett',  'Rose',   '1988-04-12'::date, 'Female',     NULL::text, false),
      (2,  'Marcus',  'Hale',     'James',  '1979-11-03'::date, 'Male',       'Marc',    false),
      (3,  'Sofia',   'Nguyen',   NULL,     '1993-07-28'::date, 'Female',     NULL,      false),
      (4,  'Daniel',  'Reed',     'Thomas', '1985-02-16'::date, 'Male',       'Dan',     true),
      (5,  'Olivia',  'Carter',   NULL,     '1990-09-05'::date, 'Female',     'Liv',     false),
      (6,  'Jordan',  'Ellis',    'Ray',    '1982-12-20'::date, 'Non-binary', NULL,      false),
      (7,  'Ethan',   'Brooks',   NULL,     '1976-06-14'::date, 'Male',       NULL,      false),
      (8,  'Maya',    'Patel',    'Anika',  '1995-01-31'::date, 'Female',     NULL,      false),
      (9,  'Caleb',   'Foster',   NULL,     '1987-03-09'::date, 'Male',       'Cal',     true),
      (10, 'Hannah',  'Wells',    'Marie',  '1981-08-22'::date, 'Female',     NULL,      false),
      (11, 'Isaac',   'Morgan',   NULL,     '1992-05-17'::date, 'Male',       NULL,      false),
      (12, 'Grace',   'Turner',   'Elaine', '1984-10-11'::date, 'Female',     'Gracie',  false),
      (13, 'Noah',    'Parker',   NULL,     '1978-01-25'::date, 'Male',       NULL,      false),
      (14, 'Leah',    'Simmons',  'Jane',   '1996-06-08'::date, 'Female',     NULL,      false),
      (15, 'Owen',    'Price',    NULL,     '1989-09-30'::date, 'Male',       NULL,      false),
      (16, 'Ruby',    'Adams',    'Claire', '1983-02-07'::date, 'Female',     NULL,      true),
      (17, 'Henry',   'Collins',  NULL,     '1975-07-19'::date, 'Male',       'Hank',    false),
      (18, 'Zoe',     'Mitchell', 'Anne',   '1994-12-02'::date, 'Female',     NULL,      false),
      (19, 'Miles',   'Rivera',   NULL,     '1986-04-26'::date, 'Male',       NULL,      false),
      (20, 'Claire',  'Dawson',   'Louise', '1980-11-15'::date, 'Female',     NULL,      false),
      (21, 'Adrian',  'Fisher',   NULL,     '1991-03-18'::date, 'Male',       NULL,      false),
      (22, 'Natalie', 'Ross',     'June',   '1982-08-09'::date, 'Female',     'Nat',     false),
      (23, 'Samuel',  'Jenkins',  NULL,     '1977-05-24'::date, 'Male',       'Sam',     true),
      (24, 'Elena',   'Ward',     'Marie',  '1993-01-13'::date, 'Female',     NULL,      false)
    ) AS seed(ordinal, first_name, last_name, middle_names, date_of_birth, gender, preferred_name, mobility_needs)
  LOOP
    SELECT id INTO v_guest_id
    FROM guests
    WHERE first_name = v_seed.first_name
      AND last_name = v_seed.last_name
      AND merged_into_guest_id IS NULL
    ORDER BY id
    LIMIT 1;

    IF v_guest_id IS NULL THEN
      INSERT INTO guests (
        name, first_name, last_name, middle_names, preferred_name,
        date_of_birth, gender, disability_affects_movement, mobility_disability_details
      ) VALUES (
        v_seed.first_name || ' ' || v_seed.last_name,
        v_seed.first_name, v_seed.last_name, v_seed.middle_names, v_seed.preferred_name,
        v_seed.date_of_birth, v_seed.gender, v_seed.mobility_needs,
        CASE WHEN v_seed.mobility_needs THEN 'Fictional demo profile: uses mobility accommodations.' ELSE NULL END
      ) RETURNING id INTO v_guest_id;
    END IF;

    FOR v_date_index IN 1..array_length(v_service_dates, 1) LOOP
      v_service_date := v_service_dates[v_date_index];
      v_status := CASE
        WHEN v_date_index = array_length(v_service_dates, 1) AND mod(v_seed.ordinal, 6) = 0 THEN 'OVERFLOW'
        WHEN v_date_index = array_length(v_service_dates, 1) AND mod(v_seed.ordinal, 5) = 0 THEN 'CALLED_IN'
        WHEN v_date_index < array_length(v_service_dates, 1) AND mod(v_seed.ordinal + v_date_index, 7) = 0 THEN 'NO_SHOW'
        WHEN v_date_index < array_length(v_service_dates, 1) AND mod(v_seed.ordinal + v_date_index, 5) = 0 THEN 'LEFT_EARLY'
        ELSE 'CHECKED_IN'
      END;

      IF NOT EXISTS (
        SELECT 1 FROM reservations
        WHERE facility_id = v_facility_id
          AND service_date = v_service_date
          AND listed_guest_id = v_guest_id
          AND removed_from_list_at IS NULL
      ) THEN
        INSERT INTO reservation_requests (
          facility_id, service_date, requested_name, requested_name_normalized,
          program_code, outcome, notes, created_at, created_by_staff_user_id
        ) VALUES (
          v_facility_id, v_service_date,
          v_seed.first_name || ' ' || v_seed.last_name,
          lower(v_seed.first_name || ' ' || v_seed.last_name),
          'EMERGENCY_SHELTER', 'ACCEPTED',
          'Fictional local-development demo history.',
          (v_service_date + time '16:00') AT TIME ZONE 'America/New_York',
          v_staff_id
        ) RETURNING id INTO v_request_id;

        INSERT INTO reservations (
          request_id, facility_id, service_date, status, listed_guest_id,
          checked_in_guest_id, created_at
        ) VALUES (
          v_request_id, v_facility_id, v_service_date, v_status, v_guest_id,
          CASE WHEN v_status IN ('CHECKED_IN', 'OVERFLOW', 'LEFT_EARLY') THEN v_guest_id ELSE NULL END,
          (v_service_date + time '16:05') AT TIME ZONE 'America/New_York'
        );
      END IF;

      -- Record a varied subset of only the active events scheduled on this
      -- particular day. This includes past and current Guest List dates.
      IF v_status IN ('CHECKED_IN', 'OVERFLOW', 'LEFT_EARLY') THEN
        FOR v_event IN
          SELECT id, name, scheduled_time
          FROM facility_events
          WHERE facility_id = v_facility_id
            AND active
            AND extract(dow FROM v_service_date)::smallint = ANY(days_of_week)
        LOOP
          IF mod(v_seed.ordinal * 5 + v_date_index * 3 + v_event.id, 4) = 0 THEN
            INSERT INTO activities (guest_id, facility_id, activity_type, recorded_at)
            SELECT v_guest_id, v_facility_id, v_event.name,
              (v_service_date + COALESCE(v_event.scheduled_time, time '15:00')) AT TIME ZONE 'America/New_York'
            WHERE NOT EXISTS (
              SELECT 1 FROM activities
              WHERE guest_id = v_guest_id
                AND facility_id = v_facility_id
                AND activity_type = v_event.name
                AND (recorded_at AT TIME ZONE 'America/New_York')::date = v_service_date
            );
          END IF;
        END LOOP;
      END IF;
    END LOOP;
  END LOOP;
END;
$$;
