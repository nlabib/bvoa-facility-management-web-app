-- Returns only facilities the signed-in staff member may access. The browser
-- uses this before choosing which facility ID to send to facility-scoped APIs.
CREATE OR REPLACE FUNCTION list_accessible_facilities()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint := bvoa_current_staff_id();
BEGIN
    RETURN COALESCE((
        SELECT jsonb_agg(
            jsonb_build_object('id', facility.id, 'name', facility.name, 'address', facility.address)
            ORDER BY facility.name, facility.id
        )
        FROM facility
        WHERE EXISTS (
            SELECT 1
            FROM facility_staff_roles assignment
            JOIN roles assigned_role ON assigned_role.id = assignment.role_id AND assigned_role.enabled
            WHERE assignment.staff_user_id = v_staff_id
              AND assignment.facility_id = facility.id
        )
        OR EXISTS (
            SELECT 1
            FROM facility_staff_permission_overrides permission_override
            WHERE permission_override.staff_user_id = v_staff_id
              AND permission_override.facility_id = facility.id
              AND permission_override.granted
        )
    ), '[]'::jsonb);
END;
$$;

REVOKE EXECUTE ON FUNCTION list_accessible_facilities() FROM PUBLIC;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        REVOKE EXECUTE ON FUNCTION list_accessible_facilities() FROM anon;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        GRANT EXECUTE ON FUNCTION list_accessible_facilities() TO authenticated;
    END IF;
END;
$$;

NOTIFY pgrst, 'reload schema';
