-- Make direct, facility-specific permission exceptions manageable through the
-- Supabase API.  Overrides remain an exception to a role; absence means the
-- permission is inherited from the member's enabled roles.

CREATE OR REPLACE FUNCTION bvoa_normalize_permission_overrides(p_overrides jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_overrides jsonb := COALESCE(p_overrides, '{}'::jsonb);
    v_count integer;
BEGIN
    IF jsonb_typeof(v_overrides) <> 'object' THEN
        PERFORM bvoa_error(400, 'Permission overrides must be an object of permission codes and true or false values');
    END IF;

    IF EXISTS (
        SELECT 1
        FROM jsonb_each(v_overrides) AS override_entry(code, granted)
        WHERE jsonb_typeof(granted) <> 'boolean'
    ) THEN
        PERFORM bvoa_error(400, 'Each permission override must be true or false');
    END IF;

    SELECT count(*) INTO v_count FROM jsonb_object_keys(v_overrides);
    IF v_count <> (SELECT count(*) FROM permissions WHERE code IN (SELECT jsonb_object_keys(v_overrides))) THEN
        PERFORM bvoa_error(400, 'One or more permission overrides are unavailable');
    END IF;

    RETURN v_overrides;
END;
$$;

CREATE OR REPLACE FUNCTION get_staff_management(p_facility_id bigint)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_staff jsonb;
    v_roles jsonb;
    v_permissions jsonb;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'STAFF_ROLE_MANAGE');

    IF NOT EXISTS (SELECT 1 FROM facility WHERE id = p_facility_id) THEN
        PERFORM bvoa_error(404, 'Facility not found');
    END IF;

    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'email', staff.email,
            'roles', to_jsonb(staff.roles),
            'permissionOverrides', staff.permission_overrides
        ) ORDER BY lower(staff.email)
    ), '[]'::jsonb)
    INTO v_staff
    FROM (
        SELECT s.email,
               COALESCE((
                   SELECT array_agg(r.code ORDER BY r.display_name, r.code)
                   FROM facility_staff_roles fsr
                   JOIN roles r ON r.id = fsr.role_id
                   WHERE fsr.staff_user_id = s.id AND fsr.facility_id = p_facility_id
               ), ARRAY[]::text[]) AS roles,
               COALESCE((
                   SELECT jsonb_object_agg(p.code, override.granted ORDER BY p.code)
                   FROM facility_staff_permission_overrides override
                   JOIN permissions p ON p.id = override.permission_id
                   WHERE override.staff_user_id = s.id AND override.facility_id = p_facility_id
               ), '{}'::jsonb) AS permission_overrides
        FROM staff_users s
        WHERE s.enabled = TRUE
          AND (
              EXISTS (SELECT 1 FROM facility_staff_roles fsr WHERE fsr.staff_user_id = s.id AND fsr.facility_id = p_facility_id)
              OR EXISTS (SELECT 1 FROM facility_staff_permission_overrides override WHERE override.staff_user_id = s.id AND override.facility_id = p_facility_id)
          )
    ) staff;

    SELECT COALESCE(jsonb_agg(
        jsonb_build_object('code', code, 'displayName', display_name, 'description', description, 'permissions', to_jsonb(permissions))
        ORDER BY display_name
    ), '[]'::jsonb)
    INTO v_roles
    FROM (
        SELECT r.code, r.display_name, r.description,
               COALESCE(array_agg(p.code ORDER BY p.code) FILTER (WHERE p.code IS NOT NULL), ARRAY[]::text[]) AS permissions
        FROM roles r
        LEFT JOIN role_permissions rp ON rp.role_id = r.id
        LEFT JOIN permissions p ON p.id = rp.permission_id
        WHERE r.enabled = TRUE
        GROUP BY r.code, r.display_name, r.description
    ) role_definition;

    SELECT COALESCE(jsonb_agg(jsonb_build_object('code', code, 'description', description) ORDER BY code), '[]'::jsonb)
    INTO v_permissions
    FROM permissions;

    RETURN jsonb_build_object('staff', v_staff, 'roles', v_roles, 'permissions', v_permissions);
END;
$$;

CREATE OR REPLACE FUNCTION update_facility_staff_access(
    p_facility_id bigint,
    p_email text,
    p_role_codes text[],
    p_permission_overrides jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_email text;
    v_role_codes text[];
    v_permission_overrides jsonb;
    v_role_ids bigint[] := ARRAY[]::bigint[];
    v_staff_user_id bigint;
    v_code text;
    v_role_id bigint;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'STAFF_ROLE_MANAGE');
    IF NOT EXISTS (SELECT 1 FROM facility WHERE id = p_facility_id) THEN
        PERFORM bvoa_error(404, 'Facility not found');
    END IF;

    v_email := bvoa_normalize_staff_email(p_email);
    v_role_codes := bvoa_normalize_role_codes(p_role_codes);
    v_permission_overrides := bvoa_normalize_permission_overrides(p_permission_overrides);

    IF array_length(v_role_codes, 1) IS NULL
       AND NOT EXISTS (SELECT 1 FROM jsonb_each(v_permission_overrides) AS override_entry(code, granted) WHERE granted = 'true'::jsonb) THEN
        PERFORM bvoa_error(400, 'Select at least one role or grant at least one direct permission');
    END IF;

    SELECT s.id INTO v_staff_user_id
    FROM staff_users s
    WHERE lower(s.email) = v_email AND s.enabled = TRUE
      AND (
          EXISTS (SELECT 1 FROM facility_staff_roles fsr WHERE fsr.staff_user_id = s.id AND fsr.facility_id = p_facility_id)
          OR EXISTS (SELECT 1 FROM facility_staff_permission_overrides override WHERE override.staff_user_id = s.id AND override.facility_id = p_facility_id)
      );
    IF v_staff_user_id IS NULL THEN
        PERFORM bvoa_error(404, 'Staff member not found at this facility');
    END IF;

    FOR v_code IN SELECT * FROM unnest(COALESCE(v_role_codes, ARRAY[]::text[]))
    LOOP
        SELECT id INTO v_role_id FROM roles WHERE code = v_code AND enabled = TRUE;
        IF v_role_id IS NULL THEN
            PERFORM bvoa_error(400, 'One or more selected roles are unavailable');
        END IF;
        v_role_ids := v_role_ids || v_role_id;
    END LOOP;

    DELETE FROM facility_staff_roles WHERE staff_user_id = v_staff_user_id AND facility_id = p_facility_id;
    INSERT INTO facility_staff_roles (staff_user_id, facility_id, role_id)
    SELECT v_staff_user_id, p_facility_id, role_id FROM unnest(v_role_ids) AS role_id;

    DELETE FROM facility_staff_permission_overrides WHERE staff_user_id = v_staff_user_id AND facility_id = p_facility_id;
    INSERT INTO facility_staff_permission_overrides (staff_user_id, facility_id, permission_id, granted)
    SELECT v_staff_user_id, p_facility_id, permission.id, (override_entry.granted #>> '{}')::boolean
    FROM jsonb_each(v_permission_overrides) AS override_entry(code, granted)
    JOIN permissions permission ON permission.code = override_entry.code;

    RETURN jsonb_build_object(
        'email', v_email,
        'roles', to_jsonb(COALESCE(v_role_codes, ARRAY[]::text[])),
        'permissionOverrides', v_permission_overrides
    );
END;
$$;

CREATE OR REPLACE FUNCTION remove_staff_from_facility(p_facility_id bigint, p_email text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_email text;
    v_staff_user_id bigint;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'STAFF_ROLE_MANAGE');
    IF NOT EXISTS (SELECT 1 FROM facility WHERE id = p_facility_id) THEN
        PERFORM bvoa_error(404, 'Facility not found');
    END IF;

    v_email := bvoa_normalize_staff_email(p_email);
    SELECT s.id INTO v_staff_user_id
    FROM staff_users s
    WHERE lower(s.email) = v_email AND s.enabled = TRUE
      AND (
          EXISTS (SELECT 1 FROM facility_staff_roles fsr WHERE fsr.staff_user_id = s.id AND fsr.facility_id = p_facility_id)
          OR EXISTS (SELECT 1 FROM facility_staff_permission_overrides override WHERE override.staff_user_id = s.id AND override.facility_id = p_facility_id)
      );
    IF v_staff_user_id IS NULL THEN
        PERFORM bvoa_error(404, 'Staff member not found at this facility');
    END IF;

    DELETE FROM facility_staff_permission_overrides WHERE staff_user_id = v_staff_user_id AND facility_id = p_facility_id;
    DELETE FROM facility_staff_roles WHERE staff_user_id = v_staff_user_id AND facility_id = p_facility_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION bvoa_normalize_permission_overrides(jsonb) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION get_staff_management(bigint) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION update_facility_staff_access(bigint, text, text[], jsonb) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION remove_staff_from_facility(bigint, text) FROM PUBLIC;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        REVOKE EXECUTE ON FUNCTION get_staff_management(bigint) FROM anon;
        REVOKE EXECUTE ON FUNCTION update_facility_staff_access(bigint, text, text[], jsonb) FROM anon;
        REVOKE EXECUTE ON FUNCTION remove_staff_from_facility(bigint, text) FROM anon;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        GRANT EXECUTE ON FUNCTION get_staff_management(bigint) TO authenticated;
        GRANT EXECUTE ON FUNCTION update_facility_staff_access(bigint, text, text[], jsonb) TO authenticated;
        GRANT EXECUTE ON FUNCTION remove_staff_from_facility(bigint, text) TO authenticated;
    END IF;
END;
$$;

NOTIFY pgrst, 'reload schema';
