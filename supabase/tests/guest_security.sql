-- Port of backend GuestSecurityTests (issue #87): sign-in, approval, disabled
-- accounts, facility-scoped permissions and guest profile basics, run against
-- the Supabase functions the app now calls.
--
-- Not ported: invalidTokenIsRejected. Supabase's API gateway rejects a forged
-- or expired token before any database function runs, so there is nothing to
-- test in SQL.

BEGIN;
\ir lib/helpers.sql

INSERT INTO facility (id, name) VALUES (92001, 'Facility A'), (92002, 'Facility B');
SELECT test.grant_permission('staff@example.org', 92001, code)
FROM unnest(ARRAY['GUEST_READ', 'GUEST_CREATE', 'GUEST_UPDATE', 'RESERVATION_READ',
                  'STORAGE_BIN_MANAGE', 'FACILITY_CONFIGURE', 'STAFF_ROLE_MANAGE']) AS code;

-- unauthenticatedGuestLookupIsRejected
SELECT test.sign_in_anonymously();
SELECT test.expect_failure('SELECT list_guests(92001, 0, 20)', 'denied',
    'a visitor who is not signed in cannot list guests');
SELECT test.sign_out();

-- authenticatedStaffCanReadGuests / verifiedSupabaseTokenReachesTheApiAsTheStaffMember
-- (the token's email is matched case-insensitively)
SELECT test.sign_in('Staff@Example.org');
SELECT test.assert(test.call('SELECT list_guests(92001, 0, 20)') ? 'content',
    'staff with GUEST_READ can list guests at their facility');

-- staffPermissionAtOneFacilityDoesNotAuthorizeAnotherFacility
SELECT test.expect_failure('SELECT list_guests(92002, 0, 20)', '403',
    'GUEST_READ at Facility A does not allow listing at Facility B');

-- everyPermissionFamilyRejectsCrossFacilityAccess
SELECT test.expect_failure(format('SELECT %s', call), '403', 'cross-facility ' || family || ' is refused')
FROM (VALUES
    ('guests', 'list_guests(92002, 0, 20)'),
    ('reservations', 'list_reservations(92002, ''2026-11-08'')'),
    ('storage bins', 'list_storage_bin_inventory(92002)'),
    ('activities', 'list_activities_on(92002, ''2026-11-08'')'),
    ('configuration', 'get_facility_configuration(92002)'),
    ('staff management', 'get_staff_management(92002)'),
    ('suspension rules', 'list_suspension_rule_options(92002)')
) AS requests(family, call);
SELECT test.sign_out();

-- staffWithPermissionCanReadFacilityBGuests
SELECT test.grant_permission('staff@example.org', 92002, 'GUEST_READ');
SELECT test.sign_in('staff@example.org');
SELECT test.assert(test.call('SELECT list_guests(92002, 0, 20)') ? 'content',
    'a GUEST_READ override at Facility B allows listing there');
SELECT test.sign_out();

-- authorizedFacilityCannotMutateAnotherFacilityStorageBin
SELECT test.grant_permission('staff@example.org', 92002, 'STORAGE_BIN_MANAGE');
INSERT INTO storage_bin (bin_number, facility_id, linens_fresh) VALUES (7, 92001, FALSE)
RETURNING id AS facility_a_bin_id \gset
SELECT test.sign_in('staff@example.org');
SELECT test.expect_failure('SELECT mark_storage_bin_clean(92002, ' || :facility_a_bin_id || ')',
    '404', 'STORAGE_BIN_MANAGE at Facility B cannot clean a Facility A bin');

-- authenticatedStaffCanCreateGuest
DO $$
DECLARE v_guest jsonb := test.call($q$SELECT create_guest(92001, '{"firstName":"Casey","middleNames":"Taylor","lastName":"Guest"}')$q$);
BEGIN
    PERFORM test.assert_equal(v_guest ->> 'name', 'Casey Taylor Guest', 'a created guest gets a full display name');
    PERFORM test.assert_equal(v_guest ->> 'lastName', 'Guest', 'a created guest keeps the last name');
END $$;

-- authenticatedStaffCanCreateNameOnlyGuestFromGuestList
SELECT test.assert_equal(
    test.call($q$SELECT create_guest(92001, '{"firstName":"Alice","lastName":""}')$q$) ->> 'name', 'Alice',
    'a first-name-only guest can be created from the guest list');

-- staffCanUpdateProfilesAndSearchByEverySupportedName
DO $$
DECLARE
    v_id bigint := (test.call($q$SELECT create_guest(92001, '{"firstName":"Morgan","lastName":"Smith"}')$q$) ->> 'id')::bigint;
    v_guest jsonb;
    v_name text;
BEGIN
    v_guest := test.call(format($q$SELECT update_guest(92001, %s, '{"firstName":"Morgan","preferredName":"MJ","middleNames":"Jordan","lastName":"Smith","dateOfBirth":"1990-01-02","gender":"Non-binary","disabilityAffectsMovement":true,"mobilityDisabilityDetails":"Uses a cane","profilePhotoUrl":"https://example.org/morgan.jpg"}')$q$, v_id));
    PERFORM test.assert_equal(v_guest ->> 'name', 'Morgan Jordan Smith', 'update keeps the display name in sync');
    PERFORM test.assert_equal(v_guest ->> 'preferredName', 'MJ', 'update saves the preferred name');
    PERFORM test.assert_equal(v_guest ->> 'middleNames', 'Jordan', 'update saves middle names');
    PERFORM test.assert_equal(v_guest ->> 'dateOfBirth', '1990-01-02', 'update saves the date of birth');
    PERFORM test.assert_equal(v_guest ->> 'gender', 'Non-binary', 'update saves gender');
    PERFORM test.assert_equal((v_guest ->> 'disabilityAffectsMovement')::boolean, TRUE, 'update saves the mobility flag');
    PERFORM test.assert_equal(v_guest ->> 'mobilityDisabilityDetails', 'Uses a cane', 'update saves mobility details');
    PERFORM test.assert_equal(v_guest ->> 'profilePhotoUrl', 'https://example.org/morgan.jpg', 'update saves the photo link');

    FOREACH v_name IN ARRAY ARRAY['Morgan', 'MJ', 'Jordan', 'Smith', 'Morgan Smith', 'MJ Smith',
                                  'MJ Morgan Jordan Smith', 'Smith Jordan Morgan MJ'] LOOP
        PERFORM test.assert_equal(
            (test.call(format('SELECT search_guests(92001, %L, 0, 20)', v_name)) -> 'content' -> 0 ->> 'id')::bigint,
            v_id, 'search finds the guest by "' || v_name || '"');
    END LOOP;
END $$;

-- staffCanChangeALastNameWhenTheEditPayloadIncludesTheOldDisplayName
DO $$
DECLARE
    v_id bigint := (test.call($q$SELECT create_guest(92001, '{"firstName":"Morgan","middleNames":"Jordan","lastName":"Smith"}')$q$) ->> 'id')::bigint;
    v_guest jsonb;
BEGIN
    v_guest := test.call(format($q$SELECT update_guest(92001, %s, '{"id":%s,"name":"Morgan Jordan Smith","firstName":"Morgan","middleNames":"Jordan","lastName":"Jones","disabilityAffectsMovement":false}')$q$, v_id, v_id));
    PERFORM test.assert_equal(v_guest ->> 'lastName', 'Jones', 'a last-name change is saved even with the old name in the payload');
    PERFORM test.assert_equal(v_guest ->> 'name', 'Morgan Jordan Jones', 'the display name follows the new last name');
END $$;

-- potentialDuplicateLookupWorksWhenDateOfBirthIsMissing
DO $$
DECLARE
    v_original bigint := (test.call($q$SELECT create_guest(92001, '{"firstName":"Casey","lastName":"Duplicate"}')$q$) ->> 'id')::bigint;
    v_duplicate bigint := (test.call($q$SELECT create_guest(92001, '{"firstName":"Casey","lastName":"Duplicate"}')$q$) ->> 'id')::bigint;
BEGIN
    PERFORM test.assert_equal(
        (test.call(format('SELECT list_potential_duplicates(92001, %s)', v_original)) -> 0 ->> 'id')::bigint,
        v_duplicate, 'duplicates are found when neither profile has a date of birth');
END $$;

-- approvedStaffIsReportedAsApproved
SELECT test.assert_equal((test.call('SELECT current_staff_member()') ->> 'approved')::boolean, TRUE,
    'staff with a permission are reported as approved');
SELECT test.sign_out();

-- firstSignInCreatesAnAccountWithNoAccessUntilApproved
SELECT test.sign_in('New.Signup@example.org');
DO $$
DECLARE v_me jsonb := test.call('SELECT current_staff_member()');
BEGIN
    PERFORM test.assert_equal(v_me ->> 'email', 'new.signup@example.org', 'first sign-in creates the account by email');
    PERFORM test.assert_equal((v_me ->> 'approved')::boolean, FALSE, 'a new sign-up is not approved');
END $$;
SELECT test.expect_failure('SELECT list_guests(92001, 0, 20)', '403', 'a new sign-up cannot list guests');
SELECT test.sign_out();
SELECT test.assert((SELECT password_hash IS NULL FROM staff_users WHERE email = 'new.signup@example.org'),
    'a Supabase sign-up stores no password');

-- disabledStaffAccountIsRejected
UPDATE staff_users SET enabled = FALSE WHERE email = 'staff@example.org';
SELECT test.sign_in('staff@example.org');
SELECT test.expect_failure('SELECT list_guests(92001, 0, 20)', '401', 'a disabled account is rejected');
SELECT test.sign_out();

ROLLBACK;
