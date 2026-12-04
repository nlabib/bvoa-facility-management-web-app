-- Ports of backend CoreFlowRegressionTests, ReservationStatusTests and
-- ReservationBinAssignmentConcurrencyIT (issue #87): guest -> guest list ->
-- check-in -> storage bin -> activity, through the functions the app calls.
--
-- The Java flow confirmed check-in at a "front entrance" station first. The
-- Supabase app checks guests in by setting the guest-list status, so that is
-- what this test does.

BEGIN;
\ir lib/helpers.sql

INSERT INTO facility (id, name) VALUES (92503, 'Core Flow Regression Facility');
SELECT test.grant_permission('flow@example.org', 92503, code)
FROM unnest(ARRAY['GUEST_CREATE', 'GUEST_READ', 'RESERVATION_CREATE', 'RESERVATION_READ',
                  'RESERVATION_UPDATE', 'BIN_ASSIGN', 'ACTIVITY_CREATE']) AS code;
INSERT INTO storage_bin (facility_id, bin_number, linens_fresh) VALUES (92503, 1, TRUE) RETURNING id AS bin_id \gset
SELECT bvoa_current_service_date() AS service_date \gset

SELECT test.sign_in('flow@example.org');

-- guestReservationAssignmentAndActivityRemainLinked
SELECT create_guest(92503, '{"firstName": "Regression", "lastName": "Guest"}') ->> 'id' AS guest_id \gset
SELECT test.assert_equal(test.call('SELECT get_guest(92503, ' || :guest_id || ')') ->> 'firstName', 'Regression',
    'the new guest profile can be read back');

SELECT create_reservation(92503, :'service_date', 'Regression Guest', :guest_id, NULL, NULL, 'Automated regression test')
    ->> 'reservationId' AS reservation_id \gset
SELECT test.assert(:reservation_id IS NOT NULL, 'the guest is added to tonight''s guest list');

SELECT update_reservation_status(92503, :reservation_id, 'CHECKED_IN');
SELECT update_reservation_bin(92503, :reservation_id, :bin_id);
SELECT record_activity(92503, :guest_id, 'Dinner', NULL);

SELECT test.assert_equal(
    (SELECT r ->> 'status' FROM jsonb_array_elements(test.call(format('SELECT list_reservations(92503, %L)', :'service_date'))) AS r
     WHERE (r ->> 'reservationId')::bigint = :reservation_id),
    'CHECKED_IN', 'the guest list shows the guest as checked in');
SELECT test.assert(EXISTS (
    SELECT 1 FROM jsonb_array_elements(test.call('SELECT list_guest_activities(92503, ' || :guest_id || ')')) AS a
    WHERE a ->> 'activityType' = 'Dinner'), 'the activity is linked to the same guest');
SELECT test.sign_out();

SELECT test.assert_equal((SELECT listed_guest_id FROM reservations WHERE id = :reservation_id), :guest_id::bigint,
    'the guest-list entry is linked to the guest profile');
SELECT test.assert_equal(
    (SELECT count(*) FROM bin_assignments WHERE reservation_id = :reservation_id AND storage_bin_id = :bin_id AND released_at IS NULL),
    1::bigint, 'the bin is assigned to the checked-in guest');
SELECT test.assert_equal(
    (SELECT count(*) FROM check_in_confirmations WHERE reservation_id = :reservation_id AND station = 'STORAGE_AREA'),
    1::bigint, 'assigning the bin records the storage-area confirmation');

-- checkedOutIsNotAnOperationalStatus
SELECT test.sign_in('flow@example.org');
SELECT test.expect_failure('SELECT update_reservation_status(92503, ' || :reservation_id || ', ''CHECKED_OUT'')', '400',
    'CHECKED_OUT is not a status staff can set');

-- concurrentAssignmentsAllowOnlyOneReservationToClaimABin
-- (each call locks the bin row and a unique index allows one open assignment
-- per bin, so a second claim on the same bin is refused)
SELECT create_guest(92503, '{"firstName": "Second", "lastName": "Guest"}') ->> 'id' AS second_guest_id \gset
SELECT create_reservation(92503, :'service_date', 'Second Guest', :second_guest_id, NULL, NULL, NULL) ->> 'reservationId' AS second_id \gset
SELECT update_reservation_status(92503, :second_id, 'CHECKED_IN');
SELECT test.expect_failure(format('SELECT update_reservation_bin(92503, %s, %s)', :second_id, :bin_id), '409',
    'a bin already assigned tonight cannot be claimed by a second guest');
SELECT test.sign_out();
SELECT test.assert_equal(
    (SELECT count(*) FROM bin_assignments WHERE storage_bin_id = :bin_id AND released_at IS NULL), 1::bigint,
    'the bin still has exactly one open assignment');

ROLLBACK;
