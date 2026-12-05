-- Issue #116: the Supabase security rules that replace the Java API's.
--
-- The checks need Supabase's API roles (anon, authenticated) and their default
-- privileges, so CI runs this file in the "gateway" job against a real local
-- Supabase. On plain PostgreSQL (the "validate" job) it skips itself. Each
-- check names the Java behaviour it replaces; docs/SECURITY_REVIEW.md has the
-- full comparison.

DO $$
DECLARE
    v_problem text;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
       OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        RAISE NOTICE 'Skipped: no Supabase API roles in this database (runs in the gateway job)';
        RETURN;
    END IF;

    -- Java: clients could not query tables at all. Supabase: every table has
    -- row-level security and no policies, so the REST API returns nothing.
    SELECT string_agg(c.relname, ', ' ORDER BY c.relname) INTO v_problem
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND NOT c.relrowsecurity;
    IF v_problem IS NOT NULL THEN
        RAISE EXCEPTION 'Tables without row-level security: %', v_problem;
    END IF;

    SELECT string_agg(tablename || '.' || policyname, ', ') INTO v_problem
    FROM pg_policies WHERE schemaname = 'public';
    IF v_problem IS NOT NULL THEN
        RAISE EXCEPTION 'Row-level security policies open tables to the REST API: %', v_problem;
    END IF;

    -- Views run with their owner's rights and skip row-level security.
    SELECT string_agg(c.relname, ', ') INTO v_problem
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('v', 'm')
      AND (has_table_privilege('anon', c.oid, 'SELECT') OR has_table_privilege('authenticated', c.oid, 'SELECT'));
    IF v_problem IS NOT NULL THEN
        RAISE EXCEPTION 'Views readable through the REST API: %', v_problem;
    END IF;

    -- Java: only /actuator/health was public; everything else needed sign-in.
    SELECT string_agg(p.proname, ', ' ORDER BY p.proname) INTO v_problem
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND has_function_privilege('anon', p.oid, 'EXECUTE');
    IF v_problem IS NOT NULL THEN
        RAISE EXCEPTION 'Functions callable without signing in: %', v_problem;
    END IF;

    -- Java: internal service methods were not endpoints.
    SELECT string_agg(p.proname, ', ' ORDER BY p.proname) INTO v_problem
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND (p.proname LIKE 'bvoa\_%' OR p.prorettype = 'trigger'::regtype)
      AND has_function_privilege('authenticated', p.oid, 'EXECUTE');
    IF v_problem IS NOT NULL THEN
        RAISE EXCEPTION 'Internal helpers callable by signed-in users: %', v_problem;
    END IF;

    -- Java: every endpoint resolved the signed-in staff member and checked a
    -- facility permission first. Supabase: every function a signed-in user can
    -- call runs as SECURITY DEFINER with a fixed search_path and does the same.
    SELECT string_agg(p.proname, ', ' ORDER BY p.proname) INTO v_problem
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND has_function_privilege('authenticated', p.oid, 'EXECUTE')
      AND NOT (p.prosecdef
               AND EXISTS (SELECT 1 FROM unnest(p.proconfig) c WHERE c LIKE 'search_path=%')
               AND p.prosrc ~ '(bvoa_require_permission|bvoa_has_permission|bvoa_current_staff_id)\s*\(');
    IF v_problem IS NOT NULL THEN
        RAISE EXCEPTION 'Callable functions that skip the staff or permission check: %', v_problem;
    END IF;

    -- Any SECURITY DEFINER function without a fixed search_path can be
    -- hijacked by objects in another schema.
    SELECT string_agg(p.proname, ', ' ORDER BY p.proname) INTO v_problem
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.prosecdef
      AND NOT EXISTS (SELECT 1 FROM unnest(p.proconfig) c WHERE c LIKE 'search_path=%');
    IF v_problem IS NOT NULL THEN
        RAISE EXCEPTION 'SECURITY DEFINER functions without a fixed search_path: %', v_problem;
    END IF;

    -- Java @PreAuthorize permission for each endpoint, and the function that
    -- replaced it. Every overload must check the same permission.
    WITH java(function_name, permission_code) AS (VALUES
        ('record_activity', 'ACTIVITY_CREATE'), ('remove_activity', 'ACTIVITY_CREATE'),
        ('list_activities_on', 'GUEST_READ'), ('list_guest_activities', 'GUEST_READ'),
        ('get_facility_configuration', 'FACILITY_CONFIGURE'), ('update_facility_configuration', 'FACILITY_CONFIGURE'),
        ('create_guest', 'GUEST_CREATE'),
        ('list_guests', 'GUEST_READ'), ('get_guest', 'GUEST_READ'), ('search_guests', 'GUEST_READ'),
        ('list_potential_duplicates', 'GUEST_READ'), ('list_emergency_contacts', 'GUEST_READ'),
        ('update_guest', 'GUEST_UPDATE'), ('delete_guest', 'GUEST_UPDATE'),
        ('create_emergency_contact', 'GUEST_UPDATE'), ('merge_guest', 'GUEST_UPDATE'),
        ('list_guest_suspensions', 'GUEST_READ'), ('list_active_suspensions', 'GUEST_READ'),
        ('list_suspension_rule_options', 'GUEST_READ'),
        ('create_suspension', 'GUEST_UPDATE'), ('lift_suspension', 'GUEST_UPDATE'),
        ('create_reservation', 'RESERVATION_CREATE'), ('list_reservations', 'RESERVATION_READ'),
        ('update_reservation', 'RESERVATION_UPDATE'), ('update_reservation_status', 'RESERVATION_UPDATE'),
        ('remove_reservation', 'RESERVATION_UPDATE'),
        ('list_bin_options', 'BIN_ASSIGN'), ('update_reservation_bin', 'BIN_ASSIGN'),
        ('get_staff_management', 'STAFF_ROLE_MANAGE'), ('create_staff_member', 'STAFF_ROLE_MANAGE'),
        ('create_role', 'STAFF_ROLE_MANAGE'), ('update_role_permissions', 'STAFF_ROLE_MANAGE'),
        ('update_role_details', 'STAFF_ROLE_MANAGE'), ('delete_role', 'STAFF_ROLE_MANAGE'),
        ('update_facility_staff_roles', 'STAFF_ROLE_MANAGE'), ('remove_staff_from_facility', 'STAFF_ROLE_MANAGE'),
        ('list_storage_bin_inventory', 'STORAGE_BIN_MANAGE'), ('mark_storage_bin_clean', 'STORAGE_BIN_MANAGE')
    )
    SELECT string_agg(java.function_name || ' (' || java.permission_code || ')', ', ' ORDER BY java.function_name)
    INTO v_problem
    FROM java
    WHERE NOT EXISTS (SELECT 1 FROM pg_proc p WHERE p.proname = java.function_name)
       OR EXISTS (
            SELECT 1 FROM pg_proc p
            WHERE p.proname = java.function_name
              AND p.prosrc !~ ('(bvoa_require_permission|bvoa_has_permission)\s*\([^;]*''' || java.permission_code || ''''));
    IF v_problem IS NOT NULL THEN
        RAISE EXCEPTION 'Functions missing or not checking the Java endpoint permission: %', v_problem;
    END IF;

    -- Functions added by later migrations must not become callable without
    -- signing in either.
    CREATE FUNCTION security_baseline_probe() RETURNS integer LANGUAGE sql AS 'SELECT 1';
    IF has_function_privilege('anon', 'security_baseline_probe()', 'EXECUTE') THEN
        DROP FUNCTION security_baseline_probe();
        RAISE EXCEPTION 'New functions are callable without signing in by default';
    END IF;
    DROP FUNCTION security_baseline_probe();

    RAISE NOTICE 'Supabase security baseline holds';
END;
$$;
