-- Port of backend ActivityHistoryTests (issue #87): recording, listing and
-- removing activity attendance, scoped to one facility.

BEGIN;
\ir lib/helpers.sql

INSERT INTO facility (id, name) VALUES (92101, 'Attendance Facility'), (92102, 'Other Facility');
SELECT test.grant_permission('staff@example.org', f, code)
FROM unnest(ARRAY[92101, 92102]) AS f, unnest(ARRAY['ACTIVITY_CREATE', 'GUEST_READ']) AS code;
INSERT INTO guests (name, first_name, last_name) VALUES ('Avery Attendee', 'Avery', 'Attendee') RETURNING id AS guest_id \gset
SELECT bvoa_current_service_date() AS service_date \gset

SELECT test.sign_in('staff@example.org');

-- listsGuestActivitiesAtFacilityMostRecentFirst
-- (one transaction has a single now(), so the earlier activity uses the previous day)
SELECT record_activity(92101, :guest_id, 'Shower', :'service_date'::date - 1);
SELECT record_activity(92101, :guest_id, 'Laundry', :'service_date'::date);
SELECT record_activity(92102, :guest_id, 'Movie', :'service_date'::date);
SELECT test.assert_equal(
    (SELECT jsonb_agg(a -> 'activityType') FROM jsonb_array_elements(test.call(format('SELECT list_guest_activities(92101, %s)', :guest_id))) AS a),
    '["Laundry", "Shower"]'::jsonb, 'a guest''s activities list this facility only, most recent first');

-- listsFacilityActivitiesForOneDay
SELECT test.assert_equal(
    (SELECT jsonb_agg(a -> 'activityType') FROM jsonb_array_elements(test.call(format('SELECT list_activities_on(92101, %L)', :'service_date'))) AS a),
    '["Laundry"]'::jsonb, 'the day view lists only that day at this facility');
SELECT test.assert_equal(
    jsonb_array_length(test.call(format('SELECT list_activities_on(92101, %L)', :'service_date'::date - 2))), 0,
    'a day with no attendance lists nothing');

-- rejectsDuplicateAttendanceForTheSameGuestAndActivityToday
SELECT test.expect_failure(format($q$SELECT record_activity(92101, %s, 'laundry', %L)$q$, :guest_id, :'service_date'), '409',
    'the same activity cannot be recorded twice for a guest on one day, ignoring case');

-- removesAttendanceOnlyFromItsFacility
SELECT record_activity(92101, :guest_id, 'Art Night', :'service_date') ->> 'id' AS art_id \gset
SELECT test.expect_failure('SELECT remove_activity(92102, ' || :art_id || ')', '404',
    'attendance cannot be removed through another facility');
SELECT remove_activity(92101, :art_id);
SELECT test.assert(NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(test.call(format('SELECT list_activities_on(92101, %L)', :'service_date'))) AS a
    WHERE a ->> 'activityType' = 'Art Night'), 'removed attendance disappears from the day view');

-- rejectsAttendanceForAnUnavailableFutureGuestListDate
SELECT test.expect_failure(format($q$SELECT record_activity(92101, %s, 'Shower', %L)$q$, :guest_id, :'service_date'::date + 1), '400',
    'attendance cannot be recorded for a guest-list date that has not opened');

-- unknownGuestIsNotFound
SELECT test.expect_failure($q$SELECT record_activity(92101, -1, 'Shower', NULL)$q$, '404', 'attendance for an unknown guest is refused');
SELECT test.sign_out();

ROLLBACK;
