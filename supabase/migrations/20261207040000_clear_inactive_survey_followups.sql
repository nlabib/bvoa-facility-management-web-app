-- Accept the current survey option and historical capitalization variants.
CREATE OR REPLACE FUNCTION submit_intake_survey(
    p_facility_id bigint, p_guest_id bigint, p_responses jsonb,
    p_update_profile boolean DEFAULT FALSE
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_survey guest_intake_survey%ROWTYPE;
    v_merged jsonb;
    v_incoming jsonb;
    v_first text;
    v_middle text;
    v_last text;
BEGIN
    v_staff_id := bvoa_current_staff_id();
    IF NOT (
        bvoa_has_permission(p_facility_id, 'SURVEY_ADMINISTER')
        OR bvoa_has_permission(p_facility_id, 'SURVEY_READ')
    ) THEN
        PERFORM bvoa_error(403, 'Survey administration or review permission is required');
    END IF;
    IF p_responses IS NULL OR jsonb_typeof(p_responses) <> 'object' OR p_responses = '{}'::jsonb THEN
        PERFORM bvoa_error(400, 'At least one survey response is required');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM guests WHERE id = p_guest_id AND merged_into_guest_id IS NULL) THEN
        PERFORM bvoa_error(404, 'Active guest profile not found');
    END IF;

    -- Clear follow-ups only when their controlling answer is explicitly supplied.
    -- This also handles administer-only staff who cannot see previous answers.
    v_incoming := p_responses;
    IF NULLIF(btrim(p_responses->>'gender'), '') IS NOT NULL
       AND lower(btrim(p_responses->>'gender')) <> 'another identity not listed' THEN
        v_incoming := v_incoming || '{"genderOther":""}'::jsonb;
    END IF;
    IF NULLIF(btrim(p_responses->>'veteran'), '') IS NOT NULL AND p_responses->>'veteran' <> 'Yes' THEN
        v_incoming := v_incoming || '{"militaryBranch":""}'::jsonb;
    END IF;
    IF NULLIF(btrim(p_responses->>'physicalDisability'), '') IS NOT NULL AND p_responses->>'physicalDisability' <> 'Yes' THEN
        v_incoming := v_incoming || '{"disabilityAffectsMovement":"No","mobilityDisabilityDetails":""}'::jsonb;
    ELSIF NULLIF(btrim(p_responses->>'disabilityAffectsMovement'), '') IS NOT NULL AND p_responses->>'disabilityAffectsMovement' <> 'Yes' THEN
        v_incoming := v_incoming || '{"mobilityDisabilityDetails":""}'::jsonb;
    END IF;
    IF NULLIF(btrim(p_responses->>'relationshipStatus'), '') IS NOT NULL AND p_responses->>'relationshipStatus' <> 'Married' THEN
        v_incoming := v_incoming || '{"marriedGuestName":""}'::jsonb;
    END IF;
    IF btrim(p_responses->>'childrenCount') ~ '^[+-]?(0+([.]0*)?|[.]0+)([eE][+-]?[0-9]+)?$' THEN
        v_incoming := v_incoming || '{"childrenRelationship":"","childrenAreGuests":""}'::jsonb;
    END IF;

    INSERT INTO guest_intake_survey (facility_id, guest_id, responses_json, submitted_at, submitted_by_staff_user_id, updated_at)
    VALUES (p_facility_id, p_guest_id, v_incoming, NOW(), v_staff_id, NOW())
    ON CONFLICT (facility_id, guest_id) DO UPDATE SET
        responses_json = guest_intake_survey.responses_json || EXCLUDED.responses_json,
        submitted_by_staff_user_id = EXCLUDED.submitted_by_staff_user_id,
        updated_at = NOW()
    RETURNING * INTO v_survey;

    IF p_update_profile THEN
        v_merged := v_survey.responses_json;
        SELECT first_name, middle_names, last_name INTO v_first, v_middle, v_last FROM guests WHERE id = p_guest_id;
        v_first := COALESCE(NULLIF(v_merged->>'firstName', ''), v_first);
        v_middle := CASE WHEN v_merged ? 'middleNames' THEN NULLIF(v_merged->>'middleNames', '') ELSE v_middle END;
        v_last := CASE WHEN v_merged ? 'lastName' THEN NULLIF(v_merged->>'lastName', '') ELSE v_last END;
        UPDATE guests SET
            first_name = v_first,
            middle_names = v_middle,
            last_name = v_last,
            name = bvoa_compute_display_name(v_first, v_middle, v_last),
            preferred_name = CASE WHEN v_merged ? 'preferredName' THEN NULLIF(v_merged->>'preferredName', '') ELSE preferred_name END,
            date_of_birth = CASE WHEN NULLIF(v_merged->>'dateOfBirth', '') IS NOT NULL THEN (v_merged->>'dateOfBirth')::date ELSE date_of_birth END,
            gender = CASE WHEN lower(btrim(COALESCE(v_merged->>'gender', ''))) = 'another identity not listed' THEN COALESCE(NULLIF(v_merged->>'genderOther', ''), gender) ELSE COALESCE(NULLIF(v_merged->>'gender', ''), gender) END,
            disability_affects_movement = CASE WHEN v_merged ? 'disabilityAffectsMovement' THEN (v_merged->>'disabilityAffectsMovement' = 'Yes') ELSE disability_affects_movement END,
            mobility_disability_details = CASE WHEN v_merged->>'disabilityAffectsMovement' = 'Yes' THEN COALESCE(NULLIF(v_merged->>'mobilityDisabilityDetails', ''), mobility_disability_details) WHEN v_merged ? 'disabilityAffectsMovement' THEN NULL ELSE mobility_disability_details END
        WHERE id = p_guest_id;
    END IF;
    RETURN jsonb_build_object('id', v_survey.id, 'guestId', v_survey.guest_id, 'submittedAt', v_survey.submitted_at, 'updatedAt', v_survey.updated_at);
END;
$$;
