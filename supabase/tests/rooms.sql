-- Port of the room checks in backend FacilityManagementTests (issue #87).
--
-- Not ported: creating a facility. The Supabase app has no create-facility
-- function (facilities are added by a database owner), so the "creator becomes
-- administrator" cases no longer apply.

BEGIN;
\ir lib/helpers.sql

INSERT INTO facility (id, name) VALUES (92601, 'Worker Facility');
SELECT test.grant_permission('facility.worker@example.test', 92601, code)
FROM unnest(ARRAY['FACILITY_CONFIGURE', 'GUEST_READ']) AS code;
SELECT test.sign_in('facility.worker@example.test');

-- workerWithFacilityConfigurePermissionCanChangeFacilityAndRoomCapacity
SELECT test.assert_equal(
    test.call($q$SELECT update_facility_configuration(92601, '{"name": "Worker Updated Facility", "binCount": 5}')$q$) ->> 'name',
    'Worker Updated Facility', 'staff with FACILITY_CONFIGURE can rename the facility');
SELECT create_room(92601, 'A', 'Female', 12) ->> 'id' AS room_a \gset
SELECT test.assert_equal((test.call($q$SELECT create_room(92601, 'B', NULL, 8)$q$) ->> 'capacity')::int, 8,
    'staff with FACILITY_CONFIGURE can add a room with a capacity');

-- createsFacilityGrantsCreatorAdminAccessAndTracksRoomCapacity (room part)
SELECT test.assert_equal(
    (SELECT sum((r ->> 'capacity')::int) FROM jsonb_array_elements(test.call('SELECT list_rooms(92601)')) AS r), 20::bigint,
    'total room capacity is the sum of the rooms');
SELECT update_room(92601, :room_a, 'A', 'All', 15);
SELECT test.assert_equal(
    (SELECT sum((r ->> 'capacity')::int) FROM jsonb_array_elements(test.call('SELECT list_rooms(92601)')) AS r), 23::bigint,
    'changing a room''s capacity changes the total');

-- rejectsDuplicateRoomNamesAndInvalidCapacity
SELECT test.expect_failure($q$SELECT create_room(92601, ' a ', NULL, 10)$q$, '409',
    'a room name already used at the facility is refused, ignoring case and spaces');
SELECT test.expect_failure(format($q$SELECT update_room(92601, %s, 'b', 'All', 15)$q$, :room_a), '409',
    'a room cannot be renamed to another room''s name');
SELECT test.assert_equal((test.call(format($q$SELECT update_room(92601, %s, ' A ', 'All', 15)$q$, :room_a)) ->> 'name'), 'A',
    'a room can keep its own name when edited');
SELECT test.expect_failure($q$SELECT create_room(92601, 'C', NULL, 0)$q$, '400', 'a room with no capacity is refused');
SELECT test.sign_out();

ROLLBACK;
