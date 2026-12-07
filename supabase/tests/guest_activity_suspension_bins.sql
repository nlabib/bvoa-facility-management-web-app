-- Guest creation, activity attendance, suspension and storage-bin RPCs.

BEGIN;

INSERT INTO facility (id, name)
VALUES (92001, 'SQL Regression Facility'), (92002, 'Other SQL Facility')
ON CONFLICT (id) DO NOTHING;

INSERT INTO staff_users (id, email, password_hash, enabled)
VALUES (92001, 'sql-regression@example.test', 'test-only', TRUE)
ON CONFLICT (id) DO NOTHING;

INSERT INTO roles (id, code, display_name, enabled)
VALUES (92001, 'SQL_REGRESSION', 'SQL regression', TRUE)
ON CONFLICT (id) DO NOTHING;

-- CI applies migrations without the development seed, so this suite owns the
-- permission catalog entries it needs.
INSERT INTO permissions (code, description)
VALUES
    ('GUEST_CREATE', 'Test fixture: create guests'),
    ('GUEST_READ', 'Test fixture: view guests'),
    ('GUEST_UPDATE', 'Test fixture: update guests'),
    ('ACTIVITY_CREATE', 'Test fixture: record attendance'),
    ('RESERVATION_CREATE', 'Test fixture: create reservations'),
    ('STORAGE_BIN_MANAGE', 'Test fixture: manage storage bins')
ON CONFLICT (code) DO NOTHING;

-- Give the fixture only the permissions exercised below, at one facility.
INSERT INTO role_permissions (role_id, permission_id)
SELECT 92001, id
FROM permissions
WHERE code IN ('GUEST_CREATE', 'GUEST_READ', 'GUEST_UPDATE', 'ACTIVITY_CREATE',
               'RESERVATION_CREATE', 'STORAGE_BIN_MANAGE')
ON CONFLICT (role_id, permission_id) DO NOTHING;

INSERT INTO facility_staff_roles (staff_user_id, facility_id, role_id)
VALUES (92001, 92001, 92001)
ON CONFLICT (staff_user_id, facility_id, role_id) DO NOTHING;

SELECT set_config('request.jwt.claims', '{"email":"sql-regression@example.test"}', FALSE);

DO $$
DECLARE
    guest jsonb;
    activity jsonb;
    suspension jsonb;
    bin_id bigint;
    caught boolean;
BEGIN
    -- The RPCs must use the JWT's facility role.
    guest := create_guest(92001, '{"firstName":"Avery","lastName":"Regression"}'::jsonb);
    IF guest ->> 'firstName' <> 'Avery' THEN
        RAISE EXCEPTION 'Guest creation did not return the created profile: %', guest;
    END IF;

    activity := record_activity(92001, (guest ->> 'id')::bigint, 'Shower');
    IF activity ->> 'guestId' <> guest ->> 'id'
       OR activity ->> 'activityType' <> 'Shower' THEN
        RAISE EXCEPTION 'Activity was not linked to its guest: %', activity;
    END IF;

    caught := FALSE;
    BEGIN
        PERFORM record_activity(92001, (guest ->> 'id')::bigint, ' shower ');
    EXCEPTION WHEN unique_violation THEN
        caught := TRUE;
    END;
    IF NOT caught THEN
        RAISE EXCEPTION 'Duplicate same-day activity was accepted';
    END IF;

    -- A role at 92001 must not grant access at 92002.
    caught := FALSE;
    BEGIN
        PERFORM create_guest(92002, '{"firstName":"Blocked","lastName":"Guest"}'::jsonb);
    EXCEPTION WHEN insufficient_privilege THEN
        caught := SQLERRM LIKE '%permission%';
    END;
    IF NOT caught THEN
        RAISE EXCEPTION 'A facility role leaked across facility boundaries';
    END IF;

    -- Suspensions remain active until lifted.
    suspension := create_suspension(
        92001::bigint, (guest ->> 'id')::bigint, 'Fighting'::text,
        30::integer, NULL::date, NULL::text, 0::integer, 0::integer, FALSE
    );
    IF list_active_suspensions(92001, ARRAY[(guest ->> 'id')::bigint]) = '[]'::jsonb THEN
        RAISE EXCEPTION 'New suspension was not active';
    END IF;
    PERFORM lift_suspension(92001, (suspension ->> 'id')::bigint);
    IF list_active_suspensions(92001, ARRAY[(guest ->> 'id')::bigint]) <> '[]'::jsonb THEN
        RAISE EXCEPTION 'Lifted suspension remained active';
    END IF;
    caught := FALSE;
    BEGIN PERFORM lift_suspension(92001, (suspension ->> 'id')::bigint);
    EXCEPTION WHEN unique_violation THEN caught := TRUE; END;
    IF NOT caught THEN RAISE EXCEPTION 'Suspension could be lifted twice'; END IF;
    caught := FALSE;
    BEGIN PERFORM create_suspension(92001::bigint, (guest ->> 'id')::bigint, ' '::text, 3, NULL::date, NULL::text, 0, 0, false);
    EXCEPTION WHEN SQLSTATE 'P0001' THEN caught := TRUE; END;
    IF NOT caught THEN RAISE EXCEPTION 'Empty suspension reason accepted'; END IF;

    -- Storage-bin management must reject an assigned bin. Direct fixture data
    -- makes the assigned state stable.
    INSERT INTO storage_bin (facility_id, bin_number, linens_fresh)
    VALUES (92001, 1, FALSE)
    RETURNING id INTO bin_id;
    PERFORM mark_storage_bin_clean(92001, bin_id);
    IF NOT EXISTS (
        SELECT 1 FROM storage_bin
        WHERE id = bin_id AND linens_fresh AND last_washed_date = CURRENT_DATE
    ) THEN
        RAISE EXCEPTION 'Available bin was not marked clean';
    END IF;

    INSERT INTO reservation_requests (
        facility_id, service_date, requested_name, requested_name_normalized,
        outcome, created_by_staff_user_id
    ) VALUES (92001, CURRENT_DATE, 'Assigned fixture', 'assigned fixture', 'ACCEPTED', 92001)
    RETURNING id INTO bin_id;
    INSERT INTO reservations (request_id, facility_id, service_date, status)
    VALUES (bin_id, 92001, CURRENT_DATE, 'CHECKED_IN')
    RETURNING id INTO bin_id;
    INSERT INTO bin_assignments (reservation_id, storage_bin_id, assigned_by_staff_user_id)
    SELECT bin_id, id, 92001 FROM storage_bin WHERE facility_id = 92001 AND bin_number = 1;

    caught := FALSE;
    BEGIN
        PERFORM mark_storage_bin_clean(92001, (SELECT id FROM storage_bin WHERE facility_id = 92001 AND bin_number = 1));
    EXCEPTION WHEN unique_violation THEN
        caught := TRUE;
    END;
    IF NOT caught THEN
        RAISE EXCEPTION 'Assigned storage bin was incorrectly marked clean';
    END IF;
END;
$$;

ROLLBACK;
