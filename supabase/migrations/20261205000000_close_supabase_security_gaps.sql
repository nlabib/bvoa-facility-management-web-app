-- Issue #116: make the Supabase setup at least as strict as the retired Java API.
--
-- The Java API exposed only /api/** to signed-in staff, and every endpoint
-- checked a facility permission before touching data. Internal helpers were
-- plain Java methods that no client could call. On Supabase the same rules
-- rely on three things: row-level security on every table (with no policies),
-- no function executable by the anonymous role, and signed-in users executing
-- only the endpoint functions that check permissions themselves.
--
-- A review against a database with Supabase's default privileges found:
--   1. facility_events was created without row-level security, so Supabase's
--      default table grants let anyone with the public API key read, add,
--      change or delete facility events through the REST API.
--   2. Functions added after 20261031000000 got Supabase's default EXECUTE
--      grant for anon, so 31 functions could be called without signing in.
--      Most still refuse (they check permissions first), but three internal
--      SECURITY DEFINER helpers that change data check nothing:
--      bvoa_release_completed_stays, bvoa_apply_automatic_event_attendance and
--      bvoa_set_partner_program_bin_allocation.
--   3. Signed-in users, including unapproved sign-ups with no role, could also
--      call those internal bvoa_* helpers directly for any facility.
--
-- This migration closes all three and stops new functions being granted to
-- anon automatically. supabase/tests/security_baseline.sql keeps them closed.

ALTER TABLE facility_events ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
    v_function regprocedure;
    v_has_api_roles boolean := EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
                           AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated');
BEGIN
    FOR v_function IN
        SELECT p.oid::regprocedure
        FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public'
    LOOP
        IF v_has_api_roles THEN
            IF v_function::text LIKE 'bvoa\_%'
               OR (SELECT prorettype FROM pg_proc WHERE oid = v_function) = 'trigger'::regtype THEN
                -- Internal helpers and trigger functions run inside the endpoint
                -- functions as their owner; no client needs to call them.
                EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM authenticated', v_function);
            ELSIF has_function_privilege('authenticated', v_function, 'EXECUTE') THEN
                -- Keep every endpoint signed-in users can call today, but as an
                -- explicit grant instead of one inherited from PUBLIC.
                EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', v_function);
            END IF;
            EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM anon', v_function);
        END IF;
        -- PostgreSQL grants EXECUTE to PUBLIC (which includes anon) on every
        -- new function; the 20261031000000 schema-level revoke did not stop that.
        EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC', v_function);
    END LOOP;

    -- Functions created by later migrations: no PUBLIC or anon grant. Signed-in
    -- users still get Supabase's default grant, and each new function must check
    -- permissions itself (supabase/tests/security_baseline.sql enforces this).
    -- Migrations run as postgres on Supabase (current_user), and as the CI
    -- database owner elsewhere.
    EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC', current_user);
    IF v_has_api_roles THEN
        EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM anon', current_user);
    END IF;
END;
$$;
