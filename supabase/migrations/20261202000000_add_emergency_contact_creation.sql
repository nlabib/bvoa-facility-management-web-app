-- Issue #100: let authorized staff record contacts from a guest profile.
CREATE OR REPLACE FUNCTION create_emergency_contact(
    p_facility_id bigint,
    p_guest_id bigint,
    p_contact jsonb
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_contact guest_emergency_contact%ROWTYPE;
    v_name text := NULLIF(BTRIM(p_contact->>'name'), '');
    v_is_primary boolean := COALESCE((p_contact->>'primary')::boolean, false);
BEGIN
    PERFORM bvoa_require_permission(p_facility_id, 'GUEST_UPDATE');

    -- Locking the guest serializes primary-contact changes for this profile.
    PERFORM 1 FROM guests WHERE id = p_guest_id FOR UPDATE;
    IF NOT FOUND THEN
        PERFORM bvoa_error(404, 'Guest not found');
    END IF;
    IF v_name IS NULL THEN
        PERFORM bvoa_error(400, 'Emergency contact name is required');
    END IF;

    IF v_is_primary THEN
        UPDATE guest_emergency_contact SET is_primary = false WHERE guest_id = p_guest_id;
    END IF;

    INSERT INTO guest_emergency_contact (guest_id, name, relationship, phone_number, email, is_primary)
    VALUES (
        p_guest_id,
        v_name,
        NULLIF(BTRIM(p_contact->>'relationship'), ''),
        NULLIF(BTRIM(p_contact->>'phoneNumber'), ''),
        NULLIF(BTRIM(p_contact->>'email'), ''),
        v_is_primary
    )
    RETURNING * INTO v_contact;

    RETURN jsonb_build_object(
        'id', v_contact.id,
        'name', v_contact.name,
        'relationship', v_contact.relationship,
        'phoneNumber', v_contact.phone_number,
        'email', v_contact.email,
        'primary', v_contact.is_primary
    );
END;
$$;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        GRANT EXECUTE ON FUNCTION create_emergency_contact(bigint, bigint, jsonb) TO authenticated;
    END IF;
END;
$$;
