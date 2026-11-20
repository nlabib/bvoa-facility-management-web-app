
-- Expose survey permissions for the current staff member
-- at the selected facility.

CREATE OR REPLACE FUNCTION get_survey_permissions(
    p_facility_id bigint
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    PERFORM bvoa_current_staff_id();

    RETURN jsonb_build_object(
        'canAdminister',
        bvoa_has_permission(p_facility_id, 'SURVEY_ADMINISTER'),
        'canRead',
        bvoa_has_permission(p_facility_id, 'SURVEY_READ')
    );
END;
$$;

REVOKE EXECUTE ON FUNCTION get_survey_permissions(bigint)
FROM PUBLIC;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        GRANT EXECUTE ON FUNCTION get_survey_permissions(bigint) TO authenticated;
    END IF;
END;
$$;


-- Preserve existing responses when submitting partial
-- survey updates.

CREATE OR REPLACE FUNCTION submit_intake_survey(
    p_facility_id bigint,
    p_guest_id bigint,
    p_responses jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_survey guest_intake_survey%ROWTYPE;
BEGIN
    v_staff_id := bvoa_require_permission(
        p_facility_id, 'SURVEY_ADMINISTER'
    );

    IF p_responses IS NULL
        OR jsonb_typeof(p_responses) <> 'object' THEN
        PERFORM bvoa_error(
            400, 'Survey responses must be a JSON object'
        );
    END IF;

    IF p_responses = '{}'::jsonb THEN
        PERFORM bvoa_error(
            400, 'At least one survey response is required'
        );
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM guests
        WHERE id = p_guest_id
        AND merged_into_guest_id IS NULL
    ) THEN
        PERFORM bvoa_error(
            404, 'Active guest profile not found'
        );
    END IF;

    INSERT INTO guest_intake_survey (
        facility_id,
        guest_id,
        responses_json,
        submitted_at,
        submitted_by_staff_user_id,
        updated_at
    ) VALUES (
        p_facility_id,
        p_guest_id,
        p_responses,
        NOW(),
        v_staff_id,
        NOW()
    )
    ON CONFLICT (facility_id, guest_id) DO UPDATE SET
        responses_json =
            guest_intake_survey.responses_json
            || EXCLUDED.responses_json,
        submitted_by_staff_user_id =
            EXCLUDED.submitted_by_staff_user_id,
        updated_at = NOW()
    RETURNING * INTO v_survey;

    RETURN jsonb_build_object(
        'id', v_survey.id,
        'guestId', v_survey.guest_id,
        'submittedAt', v_survey.submitted_at,
        'updatedAt', v_survey.updated_at
    );
END;
$$;
