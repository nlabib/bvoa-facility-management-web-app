-- The permission codes the signed-in staff member holds at a facility
-- (issue #110), so the app can hide buttons and pages they can't use. This is
-- only a convenience for the UI: every database function still checks its own
-- permission, so a hidden button grants and protects nothing by itself.
CREATE OR REPLACE FUNCTION list_my_permissions(p_facility_id bigint)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    -- Refuses disabled accounts (401) and creates a first-time account.
    PERFORM bvoa_current_staff_id();
    RETURN COALESCE((
        SELECT jsonb_agg(p.code ORDER BY p.code)
        FROM permissions p
        WHERE bvoa_has_permission(p_facility_id, p.code)
    ), '[]'::jsonb);
END;
$$;

REVOKE ALL ON FUNCTION list_my_permissions(bigint) FROM PUBLIC;
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        REVOKE ALL ON FUNCTION list_my_permissions(bigint) FROM anon;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        GRANT EXECUTE ON FUNCTION list_my_permissions(bigint) TO authenticated;
    END IF;
END;
$$;
