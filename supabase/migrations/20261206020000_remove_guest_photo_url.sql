-- Remove the obsolete guest photo URL from the API and guest profiles.
CREATE OR REPLACE FUNCTION bvoa_guest_json(g guests) RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT jsonb_build_object(
        'id', g.id,
        'name', g.name,
        'firstName', g.first_name,
        'preferredName', g.preferred_name,
        'middleNames', g.middle_names,
        'lastName', g.last_name,
        'dateOfBirth', g.date_of_birth::text,
        'gender', g.gender,
        'disabilityAffectsMovement', g.disability_affects_movement,
        'mobilityDisabilityDetails', g.mobility_disability_details
    );
$$;

CREATE OR REPLACE FUNCTION update_guest(p_facility_id bigint, p_guest_id bigint, p_guest jsonb) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_first_name text;
    v_last_name text;
    v_preferred_name text;
    v_middle_names text;
    v_date_of_birth date;
    v_gender text;
    v_disability boolean;
    v_mobility_details text;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'GUEST_UPDATE');

    v_first_name := p_guest->>'firstName';
    v_last_name := p_guest->>'lastName';
    v_preferred_name := p_guest->>'preferredName';
    v_middle_names := p_guest->>'middleNames';
    v_date_of_birth := (p_guest->>'dateOfBirth')::date;
    v_gender := p_guest->>'gender';
    v_disability := COALESCE((p_guest->>'disabilityAffectsMovement')::boolean, false);
    v_mobility_details := p_guest->>'mobilityDisabilityDetails';

    -- validateName
    IF v_first_name IS NULL OR btrim(v_first_name) = '' THEN
        PERFORM bvoa_error(400, 'Guest first name is required');
    END IF;
    v_first_name := btrim(v_first_name);
    v_last_name := COALESCE(btrim(v_last_name), '');

    -- getGuest
    IF NOT EXISTS (SELECT 1 FROM guests WHERE id = p_guest_id) THEN
        PERFORM bvoa_error(404, 'Guest not found');
    END IF;

    -- normalizeOptionalFields
    IF v_middle_names IS NULL OR btrim(v_middle_names) = '' THEN
        v_middle_names := NULL;
    ELSE
        v_middle_names := btrim(v_middle_names);
    END IF;

    IF NOT v_disability OR v_mobility_details IS NULL OR btrim(v_mobility_details) = '' THEN
        v_mobility_details := NULL;
    ELSE
        v_mobility_details := btrim(v_mobility_details);
    END IF;

    UPDATE guests SET
        name = bvoa_compute_display_name(v_first_name, v_middle_names, v_last_name),
        first_name = v_first_name,
        preferred_name = v_preferred_name,
        middle_names = v_middle_names,
        last_name = v_last_name,
        date_of_birth = v_date_of_birth,
        gender = v_gender,
        disability_affects_movement = v_disability,
        mobility_disability_details = v_mobility_details
    WHERE id = p_guest_id;

    RETURN (SELECT bvoa_guest_json(g) FROM guests g WHERE g.id = p_guest_id);
END;
$$;

ALTER TABLE guests DROP COLUMN profile_photo_url;

