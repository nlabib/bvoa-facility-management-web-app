-- Port of backend GuestSuspensionTests (issue #87): suspension dates, lifting,
-- validation, merging and blocking guest-list entries while suspended.

BEGIN;
\ir lib/helpers.sql

INSERT INTO facility (id, name) VALUES (92301, 'Suspension Facility'), (92302, 'Other Facility');
SELECT test.grant_permission('staff@example.org', f, code)
FROM unnest(ARRAY[92301, 92302]) AS f, unnest(ARRAY['GUEST_READ', 'GUEST_UPDATE', 'RESERVATION_CREATE']) AS code;
INSERT INTO guests (name, first_name, last_name) VALUES ('Sam Suspended', 'Sam', 'Suspended') RETURNING id AS guest_id \gset
INSERT INTO guests (name, first_name, last_name) VALUES ('Pat Suspended', 'Pat', 'Suspended') RETURNING id AS other_guest_id \gset
SELECT (now() AT TIME ZONE 'America/New_York')::date AS today \gset
SELECT bvoa_current_service_date() AS service_date \gset

-- A call shaped like the frontend's createSuspension (named arguments).
CREATE FUNCTION test.suspend(p_facility bigint, p_guest bigint, p_reason text, p_days integer,
                             p_starts date DEFAULT NULL, p_notes text DEFAULT NULL) RETURNS text
LANGUAGE sql AS $$
    SELECT format('SELECT create_suspension(p_facility_id => %s, p_guest_id => %s, p_reason => %L, p_duration_days => %s, p_starts_on => %L, p_notes => %L, p_duration_years => 0, p_duration_months => 0, p_indefinite => false)',
                  p_facility, p_guest, p_reason, p_days, p_starts, p_notes)
$$;
GRANT EXECUTE ON FUNCTION test.suspend TO authenticated;

SELECT test.sign_in('staff@example.org');

-- suspensionIsActiveUntilItsReturnDate
SELECT test.call(test.suspend(92301, :guest_id, '  Fighting ', 30, NULL, ' ')) AS created \gset
SELECT test.assert_equal(:'created'::jsonb ->> 'reason', 'Fighting', 'the reason is trimmed');
SELECT test.assert(:'created'::jsonb ->> 'notes' IS NULL, 'blank notes are not saved');
SELECT test.assert_equal((:'created'::jsonb ->> 'startsOn')::date, :'today'::date, 'a suspension starts today by default');
SELECT test.assert_equal((:'created'::jsonb ->> 'returnsOn')::date, :'today'::date + 30, 'the return date is start plus the duration');
SELECT test.assert_equal(
    test.call(format('SELECT list_active_suspensions(92301, ARRAY[%s, %s]::bigint[])', :guest_id, :other_guest_id)),
    jsonb_build_array(jsonb_build_object('guestId', :guest_id, 'reason', 'Fighting', 'returnsOn', (:'today'::date + 30)::text)),
    'only the suspended guest is listed as active, with the return date');

-- liftingEndsTheSuspensionAndCannotRepeat
SELECT test.assert((test.call(format('SELECT lift_suspension(92301, %s)', :'created'::jsonb ->> 'id')) ->> 'liftedAt') IS NOT NULL,
    'lifting records when the suspension ended');
SELECT test.assert_equal(test.call(format('SELECT list_active_suspensions(92301, ARRAY[%s]::bigint[])', :guest_id)), '[]'::jsonb,
    'a lifted suspension is no longer active');
SELECT test.expect_failure(format('SELECT lift_suspension(92301, %s)', :'created'::jsonb ->> 'id'), '409',
    'a suspension cannot be lifted twice');

-- endedFutureAndOtherFacilitySuspensionsAreNotActive
SELECT test.call(test.suspend(92301, :guest_id, 'Theft', 3, :'today'::date - 3));
SELECT test.call(test.suspend(92301, :guest_id, 'Curfew', 3, :'today'::date + 1));
SELECT test.call(test.suspend(92302, :guest_id, 'Theft', 30, :'today'::date));
SELECT test.assert_equal(test.call(format('SELECT list_active_suspensions(92301, ARRAY[%s]::bigint[])', :guest_id)), '[]'::jsonb,
    'ended, future and other-facility suspensions are not active here');

-- rejectsInvalidSuspensions
SELECT test.expect_failure(test.suspend(92301, :guest_id, ' ', 3), '400', 'a blank reason is rejected');
SELECT test.expect_failure(test.suspend(92301, :guest_id, 'Theft', 0), '400', 'a zero-day suspension is rejected');
SELECT test.expect_failure(test.suspend(92301, :guest_id, 'Theft', 3, (:'today'::date + interval '2 years')::date), '400',
    'a start date more than a year away is rejected');
SELECT test.expect_failure(test.suspend(92301, -1, 'Theft', 3), '404', 'an unknown guest is not found');

-- cannotReserveAGuestForADateCoveredByAnActiveSuspension
SELECT test.call(test.suspend(92301, :guest_id, 'Fighting', 30, :'service_date'::date));
SELECT test.expect_failure(
    format($q$SELECT create_reservation(92301, %L, 'Sam Suspended', %s, NULL, NULL, NULL)$q$, :'service_date', :guest_id),
    '409', 'a suspended guest cannot be added to the guest list');

-- mergingMovesSuspensionsToTheKeptProfile
SELECT merge_guest(92301, :guest_id, :other_guest_id);
SELECT test.assert_equal(
    jsonb_array_length(test.call(format('SELECT list_active_suspensions(92301, ARRAY[%s]::bigint[])', :other_guest_id))), 1,
    'merging moves the active suspension to the kept profile');
SELECT test.sign_out();

ROLLBACK;
