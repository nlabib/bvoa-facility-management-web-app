-- SCRUM-163: deterministic fixtures for get_facility_reporting_summary.
--
-- This runs after every migration in CI. It validates both the totals shown on
-- the reporting dashboard and the facility boundary enforced by the RPC.

BEGIN;

INSERT INTO facility (id, name)
VALUES
    (91001, 'Reporting Fixture Facility'),
    (91002, 'Other Facility')
ON CONFLICT (id) DO NOTHING;

INSERT INTO staff_users (id, email, password_hash, enabled)
VALUES (91001, 'reporting-fixture@example.test', 'test-only', TRUE)
ON CONFLICT (id) DO NOTHING;

INSERT INTO roles (id, code, display_name, enabled)
VALUES (91001, 'REPORTING_FIXTURE', 'Reporting fixture', TRUE)
ON CONFLICT (id) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT 91001, id
FROM permissions
WHERE code = 'REPORT_VIEW'
ON CONFLICT (role_id, permission_id) DO NOTHING;

INSERT INTO facility_staff_roles (staff_user_id, facility_id, role_id)
VALUES (91001, 91001, 91001)
ON CONFLICT (staff_user_id, facility_id, role_id) DO NOTHING;

INSERT INTO guests (id, name)
VALUES
    (91001, 'Alex Fixture'),
    (91002, 'Blair Fixture'),
    (91003, 'Casey Fixture'),
    (91004, 'Drew Other Facility')
ON CONFLICT (id) DO NOTHING;

INSERT INTO reservation_requests (
    id, facility_id, service_date, requested_name, requested_name_normalized,
    outcome, created_by_staff_user_id
)
VALUES
    (91001, 91001, DATE '2026-01-01', 'Alex Fixture', 'alex fixture', 'ACCEPTED', 91001),
    (91002, 91001, DATE '2026-01-01', 'Blair Fixture', 'blair fixture', 'ACCEPTED', 91001),
    (91003, 91001, DATE '2026-01-02', 'Alex Fixture', 'alex fixture', 'WAITLISTED', 91001),
    (91004, 91001, DATE '2026-01-03', 'Casey Fixture', 'casey fixture', 'ACCEPTED', 91001),
    (91005, 91001, DATE '2025-12-31', 'Alex Fixture', 'alex fixture', 'ACCEPTED', 91001),
    (91006, 91002, DATE '2026-01-02', 'Drew Other Facility', 'drew other facility', 'ACCEPTED', 91001)
ON CONFLICT (id) DO NOTHING;

INSERT INTO reservations (
    id, request_id, facility_id, service_date, status, listed_guest_id, checked_in_guest_id
)
VALUES
    (91001, 91001, 91001, DATE '2026-01-01', 'CHECKED_IN', 91001, 91001),
    (91002, 91002, 91001, DATE '2026-01-01', 'NO_SHOW', 91002, NULL),
    (91003, 91003, 91001, DATE '2026-01-02', 'CANCELLED_EARLY', 91001, NULL),
    (91004, 91004, 91001, DATE '2026-01-03', 'CHECKED_IN', 91003, 91003),
    (91005, 91005, 91001, DATE '2025-12-31', 'CHECKED_IN', 91001, 91001),
    (91006, 91006, 91002, DATE '2026-01-02', 'CHECKED_IN', 91004, 91004)
ON CONFLICT (id) DO NOTHING;

INSERT INTO activities (id, guest_id, facility_id, activity_type, recorded_at)
VALUES
    (91001, 91001, 91001, 'Shower',  TIMESTAMPTZ '2026-01-01 15:00:00+00'),
    (91002, 91002, 91001, 'Laundry', TIMESTAMPTZ '2026-01-01 16:00:00+00'),
    (91003, 91003, 91001, 'Shower',  TIMESTAMPTZ '2026-01-03 17:00:00+00'),
    (91004, 91001, 91001, 'Shower',  TIMESTAMPTZ '2025-12-31 15:00:00+00'),
    (91005, 91004, 91002, 'Shower',  TIMESTAMPTZ '2026-01-02 15:00:00+00')
ON CONFLICT (id) DO NOTHING;

SELECT set_config(
    'request.jwt.claims',
    '{"email":"reporting-fixture@example.test"}',
    FALSE
);

DO $$
DECLARE
    report jsonb;
BEGIN
    report := get_facility_reporting_summary(91001, DATE '2026-01-01', DATE '2026-01-03');

    IF report ->> 'facilityId' <> '91001'
       OR report ->> 'startDate' <> '2026-01-01'
       OR report ->> 'endDate' <> '2026-01-03' THEN
        RAISE EXCEPTION 'Report range metadata was %, expected facility 91001 from 2026-01-01 through 2026-01-03', report;
    END IF;

    IF report ->> 'reservationCount' <> '4'
       OR report ->> 'acceptedCallInCount' <> '3'
       OR report ->> 'checkedInCount' <> '2'
       OR report ->> 'noShowCount' <> '1'
       OR report ->> 'cancelledCount' <> '1'
       OR report ->> 'uniqueGuestCount' <> '3'
       OR report ->> 'stayCount' <> '2' THEN
        RAISE EXCEPTION 'Reservation totals did not match the fixture: %', report;
    END IF;

    IF report #>> '{reservationCountsByStatus,CHECKED_IN}' <> '2'
       OR report #>> '{reservationCountsByStatus,NO_SHOW}' <> '1'
       OR report #>> '{reservationCountsByStatus,CANCELLED_EARLY}' <> '1'
       OR (SELECT COUNT(*) FROM jsonb_object_keys(report -> 'reservationCountsByStatus')) <> 3 THEN
        RAISE EXCEPTION 'Reservation status breakdown did not match the fixture: %', report -> 'reservationCountsByStatus';
    END IF;

    IF report ->> 'activityCount' <> '3'
       OR report #>> '{activityCountsByType,Shower}' <> '2'
       OR report #>> '{activityCountsByType,Laundry}' <> '1'
       OR (SELECT COUNT(*) FROM jsonb_object_keys(report -> 'activityCountsByType')) <> 2 THEN
        RAISE EXCEPTION 'Activity totals did not match the fixture: %', report -> 'activityCountsByType';
    END IF;

    IF report -> 'days' <> jsonb_build_array(
        jsonb_build_object('date', '2026-01-01', 'reservations', 2, 'checkedIn', 1, 'noShows', 1),
        jsonb_build_object('date', '2026-01-02', 'reservations', 1, 'checkedIn', 0, 'noShows', 0),
        jsonb_build_object('date', '2026-01-03', 'reservations', 1, 'checkedIn', 1, 'noShows', 0)
    ) THEN
        RAISE EXCEPTION 'Daily totals did not match the fixture: %', report -> 'days';
    END IF;
END;
$$;

ROLLBACK;
