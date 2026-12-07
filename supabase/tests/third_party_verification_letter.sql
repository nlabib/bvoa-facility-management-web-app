BEGIN;
INSERT INTO facility (id, name, address) VALUES (98551, 'Letter test shelter', '1 Main St, Athens, GA'), (98552, 'Other shelter', NULL);
INSERT INTO staff_users (id, email, enabled) VALUES
    (98551, 'letter-test@example.test', true),
    (98552, 'letter-noread@example.test', true);
INSERT INTO roles (id, code, display_name, enabled) VALUES
    (98551, 'LETTER_TEST', 'Letter test', true), (98552, 'LETTER_NOREAD', 'Letter no read', true);
INSERT INTO permissions (code) VALUES ('GUEST_CREATE'), ('GUEST_READ') ON CONFLICT (code) DO NOTHING;
INSERT INTO role_permissions (role_id, permission_id)
    SELECT 98551, id FROM permissions WHERE code IN ('GUEST_CREATE', 'GUEST_READ');
INSERT INTO role_permissions (role_id, permission_id)
    SELECT 98552, id FROM permissions WHERE code = 'GUEST_CREATE';
INSERT INTO facility_staff_roles (staff_user_id, facility_id, role_id) VALUES
    (98551, 98551, 98551), (98552, 98551, 98552);
SELECT set_config('request.jwt.claims', '{"email":"letter-test@example.test"}', true);

DO $$
DECLARE
    v_guest bigint;
    v_letter jsonb;
BEGIN
    v_guest := (create_guest(98551, '{"firstName":"Lena","middleNames":"Rae","lastName":"Moss"}')->>'id')::bigint;
    UPDATE guests SET date_of_birth = '1975-06-01' WHERE id = v_guest;

    -- Nov 1-3 and Nov 10 stayed; Nov 5 no-show; Nov 7 at another facility.
    WITH v(f, d, s) AS (VALUES
        (98551, date '2026-11-01', 'CHECKED_IN'),
        (98551, date '2026-11-02', 'LEFT_EARLY'),
        (98551, date '2026-11-03', 'CHECKED_IN'),
        (98551, date '2026-11-05', 'NO_SHOW'),
        (98552, date '2026-11-07', 'CHECKED_IN'),
        (98551, date '2026-11-10', 'CHECKED_IN')
    ), req AS (
        INSERT INTO reservation_requests (facility_id, service_date, requested_name, requested_name_normalized, created_by_staff_user_id)
        SELECT f, d, 'Lena Moss', 'lena moss', 98551 FROM v
        RETURNING id, facility_id, service_date
    )
    INSERT INTO reservations (request_id, facility_id, service_date, status, checked_in_guest_id, listed_guest_id)
    SELECT req.id, req.facility_id, req.service_date, v.s, v_guest, v_guest
    FROM req JOIN v ON v.f = req.facility_id AND v.d = req.service_date;

    v_letter := get_verification_letter(98551, v_guest, NULL, date '2026-11-30');
    IF v_letter->>'guestName' <> 'Lena Rae Moss'
        OR v_letter->>'dateOfBirth' <> '1975-06-01'
        OR v_letter->>'facilityName' <> 'Letter test shelter'
        OR v_letter->>'facilityAddress' <> '1 Main St, Athens, GA'
        OR v_letter->>'issuedBy' <> 'letter-test@example.test'
        OR (v_letter->>'totalNights')::int <> 4
        OR v_letter->>'firstNight' <> '2026-11-01'
        OR v_letter->>'lastNight' <> '2026-11-10' THEN
        RAISE EXCEPTION 'Unexpected letter: %', v_letter;
    END IF;
    IF v_letter->'periods' <> '[{"from":"2026-11-01","to":"2026-11-03","nights":3},{"from":"2026-11-10","to":"2026-11-10","nights":1}]'::jsonb THEN
        RAISE EXCEPTION 'Unexpected periods: %', v_letter->'periods';
    END IF;

    v_letter := get_verification_letter(98551, v_guest, date '2026-11-03', date '2026-11-09');
    IF (v_letter->>'totalNights')::int <> 1 OR v_letter->>'from' <> '2026-11-03' THEN
        RAISE EXCEPTION 'Date range not applied: %', v_letter;
    END IF;

    BEGIN
        PERFORM get_verification_letter(98551, v_guest, date '2026-12-01', date '2026-11-01');
        RAISE EXCEPTION 'Reversed range should fail';
    EXCEPTION WHEN OTHERS THEN
        IF SQLERRM NOT LIKE 'The start date%' THEN RAISE; END IF;
    END;
END;
$$;

SELECT set_config('request.jwt.claims', '{"email":"letter-noread@example.test"}', true);
DO $$
BEGIN
    BEGIN
        PERFORM get_verification_letter(98551, (SELECT max(id) FROM guests), NULL, NULL);
    EXCEPTION WHEN OTHERS THEN
        RETURN;
    END;
    RAISE EXCEPTION 'get_verification_letter should require GUEST_READ';
END;
$$;
ROLLBACK;
