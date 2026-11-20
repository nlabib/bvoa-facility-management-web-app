CREATE OR REPLACE FUNCTION create_partner_program(
    p_facility_id bigint,
    p_code text,
    p_display_name text,
    p_description text DEFAULT '',
    p_program_type text DEFAULT 'INTERNAL',
    p_allocated_bins integer DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_code text;
    v_name text;
    v_type text;
    v_program shelter_programs%ROWTYPE;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'PROGRAM_MANAGE');
    v_code := bvoa_normalize_program_code(p_code);
    v_name := bvoa_blank_to_null(p_display_name);
    v_type := upper(btrim(COALESCE(p_program_type, '')));

    IF v_name IS NULL OR length(v_name) > 255 THEN
        PERFORM bvoa_error(400, 'Program name is required and must be 255 characters or fewer');
    END IF;
    IF v_type NOT IN ('INTERNAL', 'EXTERNAL') THEN
        PERFORM bvoa_error(400, 'Program type must be INTERNAL or EXTERNAL');
    END IF;
    IF p_allocated_bins IS NULL OR p_allocated_bins < 0 THEN
        PERFORM bvoa_error(400, 'Allocated bins must be zero or greater');
    END IF;

    INSERT INTO shelter_programs (
        facility_id, code, display_name, description, program_type, allocated_bins
    ) VALUES (
        p_facility_id, v_code, v_name, COALESCE(p_description, ''), v_type, p_allocated_bins
    )
    RETURNING * INTO v_program;

    RETURN jsonb_build_object(
        'id', v_program.id,
        'code', v_program.code,
        'displayName', v_program.display_name,
        'description', v_program.description,
        'programType', v_program.program_type,
        'allocatedBins', v_program.allocated_bins,
        'enrolledParticipants', 0,
        'binsOccupied', 0,
        'enabled', v_program.enabled
    );
END;
$$;

REVOKE EXECUTE ON FUNCTION create_partner_program(bigint, text, text, text, text, integer) FROM PUBLIC;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        REVOKE EXECUTE ON FUNCTION create_partner_program(bigint, text, text, text, text, integer) FROM anon;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        GRANT EXECUTE ON FUNCTION create_partner_program(bigint, text, text, text, text, integer) TO authenticated;
    END IF;
END;
$$;

NOTIFY pgrst, 'reload schema';
