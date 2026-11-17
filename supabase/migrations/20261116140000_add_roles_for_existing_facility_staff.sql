-- Reusing Add or Approve Staff for a facility member adds the requested roles
-- instead of rejecting the request. Existing assignments are preserved.

CREATE OR REPLACE FUNCTION create_staff_member(p_facility_id bigint, p_email text, p_role_codes text[])
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_email text;
    v_role_codes text[];
    v_role_ids bigint[] := ARRAY[]::bigint[];
    v_staff_user_id bigint;
    v_code text;
    v_role_id bigint;
    v_effective_role_codes text[];
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'STAFF_ROLE_MANAGE');

    IF NOT EXISTS (SELECT 1 FROM facility WHERE id = p_facility_id) THEN
        PERFORM bvoa_error(404, 'Facility not found');
    END IF;

    v_email := bvoa_normalize_staff_email(p_email);
    v_role_codes := bvoa_normalize_role_codes(p_role_codes);
    IF array_length(v_role_codes, 1) IS NULL OR array_length(v_role_codes, 1) = 0 THEN
        PERFORM bvoa_error(400, 'Select at least one role');
    END IF;

    FOR v_code IN SELECT * FROM unnest(v_role_codes)
    LOOP
        SELECT id INTO v_role_id FROM roles WHERE code = v_code AND enabled = TRUE;
        IF v_role_id IS NULL THEN
            PERFORM bvoa_error(400, 'One or more selected roles are unavailable');
        END IF;
        v_role_ids := v_role_ids || v_role_id;
    END LOOP;

    SELECT id INTO v_staff_user_id FROM staff_users WHERE lower(email) = v_email;
    IF v_staff_user_id IS NULL THEN
        BEGIN
            INSERT INTO staff_users (email, enabled) VALUES (v_email, TRUE)
            RETURNING id INTO v_staff_user_id;
        EXCEPTION WHEN unique_violation THEN
            -- A simultaneous approval may have created the account; use it.
            SELECT id INTO v_staff_user_id FROM staff_users WHERE lower(email) = v_email;
        END;
    END IF;

    INSERT INTO facility_staff_roles (staff_user_id, facility_id, role_id)
    SELECT v_staff_user_id, p_facility_id, role_id
    FROM unnest(v_role_ids) AS role_id
    ON CONFLICT (staff_user_id, facility_id, role_id) DO NOTHING;

    SELECT COALESCE(array_agg(role.code ORDER BY role.display_name, role.code), ARRAY[]::text[])
    INTO v_effective_role_codes
    FROM facility_staff_roles assignment
    JOIN roles role ON role.id = assignment.role_id
    WHERE assignment.staff_user_id = v_staff_user_id
      AND assignment.facility_id = p_facility_id;

    RETURN jsonb_build_object('email', v_email, 'roles', to_jsonb(v_effective_role_codes));
END;
$$;

REVOKE EXECUTE ON FUNCTION create_staff_member(bigint, text, text[]) FROM PUBLIC;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        REVOKE EXECUTE ON FUNCTION create_staff_member(bigint, text, text[]) FROM anon;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        GRANT EXECUTE ON FUNCTION create_staff_member(bigint, text, text[]) TO authenticated;
    END IF;
END;
$$;

NOTIFY pgrst, 'reload schema';
