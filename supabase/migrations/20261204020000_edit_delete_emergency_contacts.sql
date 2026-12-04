CREATE OR REPLACE FUNCTION update_emergency_contact(
    p_facility_id bigint, p_guest_id bigint, p_contact_id bigint, p_contact jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
    v_contact guest_emergency_contact%ROWTYPE;
    v_name text := NULLIF(BTRIM(p_contact->>'name'), '');
    v_primary boolean := COALESCE((p_contact->>'primary')::boolean, false);
BEGIN
    PERFORM bvoa_require_permission(p_facility_id, 'GUEST_UPDATE');
    PERFORM 1 FROM guests WHERE id = p_guest_id FOR UPDATE;
    IF NOT FOUND THEN PERFORM bvoa_error(404, 'Guest not found'); END IF;
    IF v_name IS NULL THEN PERFORM bvoa_error(400, 'Emergency contact name is required'); END IF;
    IF NOT EXISTS (SELECT 1 FROM guest_emergency_contact WHERE id = p_contact_id AND guest_id = p_guest_id) THEN
        PERFORM bvoa_error(404, 'Emergency contact not found');
    END IF;
    IF v_primary THEN
        UPDATE guest_emergency_contact SET is_primary = false WHERE guest_id = p_guest_id AND id <> p_contact_id;
    END IF;
    UPDATE guest_emergency_contact SET name = v_name,
        relationship = NULLIF(BTRIM(p_contact->>'relationship'), ''),
        phone_number = NULLIF(BTRIM(p_contact->>'phoneNumber'), ''),
        email = NULLIF(BTRIM(p_contact->>'email'), ''), is_primary = v_primary
    WHERE id = p_contact_id AND guest_id = p_guest_id RETURNING * INTO v_contact;
    RETURN jsonb_build_object('id', v_contact.id, 'name', v_contact.name,
        'relationship', v_contact.relationship, 'phoneNumber', v_contact.phone_number,
        'email', v_contact.email, 'primary', v_contact.is_primary);
END;
$$;

CREATE OR REPLACE FUNCTION delete_emergency_contact(
    p_facility_id bigint, p_guest_id bigint, p_contact_id bigint
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
    PERFORM bvoa_require_permission(p_facility_id, 'GUEST_UPDATE');
    PERFORM 1 FROM guests WHERE id = p_guest_id FOR UPDATE;
    IF NOT FOUND THEN PERFORM bvoa_error(404, 'Guest not found'); END IF;
    DELETE FROM guest_emergency_contact WHERE id = p_contact_id AND guest_id = p_guest_id;
    IF NOT FOUND THEN PERFORM bvoa_error(404, 'Emergency contact not found'); END IF;
END;
$$;

REVOKE ALL ON FUNCTION update_emergency_contact(bigint, bigint, bigint, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION delete_emergency_contact(bigint, bigint, bigint) FROM PUBLIC;
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        GRANT EXECUTE ON FUNCTION update_emergency_contact(bigint, bigint, bigint, jsonb) TO authenticated;
        GRANT EXECUTE ON FUNCTION delete_emergency_contact(bigint, bigint, bigint) TO authenticated;
    END IF;
END $$;
NOTIFY pgrst, 'reload schema';
