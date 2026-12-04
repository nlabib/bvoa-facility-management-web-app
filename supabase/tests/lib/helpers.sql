-- Shared helpers for the database tests that replace the Java backend tests
-- (issue #87). Include with \ir inside a test file's transaction; the schema
-- disappears when the test rolls back.
--
-- Supabase's API calls functions as the "authenticated" role with the verified
-- token's claims in request.jwt.claims. test.sign_in() reproduces exactly that,
-- so the tests exercise the same permission checks a browser request would.

CREATE SCHEMA test;
GRANT USAGE ON SCHEMA test TO anon, authenticated;

-- Act as a signed-in Supabase user with this email.
CREATE FUNCTION test.sign_in(p_email text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claims',
        jsonb_build_object('email', p_email, 'role', 'authenticated', 'aud', 'authenticated')::text, true);
    EXECUTE 'SET LOCAL ROLE authenticated';
END;
$$;

-- Act as a visitor who has not signed in (the public API key only).
CREATE FUNCTION test.sign_in_anonymously() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claims', '{"role":"anon"}', true);
    EXECUTE 'SET LOCAL ROLE anon';
END;
$$;

-- Back to the database owner, to set up fixtures or inspect tables directly.
CREATE FUNCTION test.sign_out() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    EXECUTE 'RESET ROLE';
    PERFORM set_config('request.jwt.claims', '', true);
END;
$$;

-- Runs a statement as the current user and returns its single jsonb result.
CREATE FUNCTION test.call(p_sql text) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE
    v_result jsonb;
BEGIN
    EXECUTE p_sql INTO v_result;
    RETURN v_result;
END;
$$;

-- Expects p_sql to fail the way the Java API's HTTP status did:
-- '400', '401', '403', '404' or '409' (from bvoa_error), or 'denied' when the
-- role may not execute the function at all (what anonymous callers get).
-- Changes made before the failure are rolled back.
CREATE FUNCTION test.expect_failure(p_sql text, p_expected text, p_label text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
    v_detail text;
    v_message text;
    v_state text;
    v_actual text;
BEGIN
    BEGIN
        EXECUTE p_sql;
    EXCEPTION WHEN OTHERS THEN
        GET STACKED DIAGNOSTICS v_detail = PG_EXCEPTION_DETAIL, v_message = MESSAGE_TEXT, v_state = RETURNED_SQLSTATE;
        v_actual := CASE
            WHEN v_detail LIKE 'status=%' THEN substring(v_detail FROM 8)
            WHEN v_state = '42501' AND v_message LIKE 'permission denied%' THEN 'denied'
            ELSE 'error ' || v_state || ': ' || v_message
        END;
        IF v_actual IS DISTINCT FROM p_expected THEN
            RAISE EXCEPTION '%: expected %, got %', p_label, p_expected, v_actual;
        END IF;
        RAISE NOTICE 'ok: %', p_label;
        RETURN;
    END;
    RAISE EXCEPTION '%: expected %, but it succeeded', p_label, p_expected;
END;
$$;

CREATE FUNCTION test.assert(p_condition boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF p_condition IS NOT TRUE THEN
        RAISE EXCEPTION 'failed: %', p_label;
    END IF;
    RAISE NOTICE 'ok: %', p_label;
END;
$$;

CREATE FUNCTION test.assert_equal(p_actual anyelement, p_expected anyelement, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF p_actual IS DISTINCT FROM p_expected THEN
        RAISE EXCEPTION 'failed: % (expected %, got %)', p_label, p_expected, p_actual;
    END IF;
    RAISE NOTICE 'ok: %', p_label;
END;
$$;

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA test TO anon, authenticated;

-- Fixtures: give a staff account a permission at a facility, the same direct
-- override the Java tests used. Creates the permission if this database
-- does not have it yet.
CREATE FUNCTION test.grant_permission(p_email text, p_facility_id bigint, p_code text) RETURNS void LANGUAGE sql AS $$
    INSERT INTO permissions (code) VALUES (p_code) ON CONFLICT (code) DO NOTHING;
    INSERT INTO staff_users (email, enabled) VALUES (lower(p_email), TRUE) ON CONFLICT (email) DO NOTHING;
    INSERT INTO facility_staff_permission_overrides (staff_user_id, facility_id, permission_id, granted)
    SELECT s.id, p_facility_id, p.id, TRUE
    FROM staff_users s, permissions p
    WHERE s.email = lower(p_email) AND p.code = p_code
    ON CONFLICT DO NOTHING;
$$;
