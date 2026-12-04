-- Issue #114: a freshly migrated database (production included) must already
-- have every permission the database functions check, plus an ADMIN role that
-- holds all of them. This runs after every migration in CI, on an empty
-- database with no seed data.

DO $$
DECLARE
    v_missing text;
    v_admin_missing text;
BEGIN
    -- Every permission code passed to the permission checks in a function body.
    WITH checked AS (
        SELECT DISTINCT m[1] AS code
        FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace AND n.nspname = 'public'
        CROSS JOIN LATERAL regexp_matches(
            p.prosrc,
            '(?:bvoa_require_permission|has_permission)\s*\([^;'']*?''([A-Z][A-Z_]+)''',
            'g'
        ) AS m
    )
    SELECT string_agg(code, ', ' ORDER BY code) INTO v_missing
    FROM checked
    WHERE code NOT IN (SELECT code FROM permissions);

    IF v_missing IS NOT NULL THEN
        RAISE EXCEPTION 'Permissions checked by functions but never created: %', v_missing;
    END IF;

    IF (SELECT count(*) FROM permissions) < 17 THEN
        RAISE EXCEPTION 'Expected at least the 17 default permissions, found %', (SELECT count(*) FROM permissions);
    END IF;

    IF NOT EXISTS (SELECT 1 FROM roles WHERE code = 'ADMIN' AND enabled) THEN
        RAISE EXCEPTION 'The default ADMIN role is missing or disabled';
    END IF;

    SELECT string_agg(p.code, ', ' ORDER BY p.code) INTO v_admin_missing
    FROM permissions p
    WHERE NOT EXISTS (
        SELECT 1
        FROM role_permissions rp
        JOIN roles r ON r.id = rp.role_id AND r.code = 'ADMIN'
        WHERE rp.permission_id = p.id
    );

    IF v_admin_missing IS NOT NULL THEN
        RAISE EXCEPTION 'ADMIN is missing permissions: %', v_admin_missing;
    END IF;

    RAISE NOTICE 'Default roles and permissions are present';
END;
$$;
