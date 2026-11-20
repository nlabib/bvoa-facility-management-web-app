-- Intake answers are confidential.  Only the small profile-safe subset is
-- copied onto guests for normal staff workflows.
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
    v_merged jsonb;
    v_first text;
    v_middle text;
    v_last text;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'SURVEY_ADMINISTER');
    IF p_responses IS NULL OR jsonb_typeof(p_responses) <> 'object' OR p_responses = '{}'::jsonb THEN
        PERFORM bvoa_error(400, 'At least one survey response is required');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM guests WHERE id = p_guest_id AND merged_into_guest_id IS NULL) THEN
        PERFORM bvoa_error(404, 'Active guest profile not found');
    END IF;

    INSERT INTO guest_intake_survey (facility_id, guest_id, responses_json, submitted_at, submitted_by_staff_user_id, updated_at)
    VALUES (p_facility_id, p_guest_id, p_responses, NOW(), v_staff_id, NOW())
    ON CONFLICT (facility_id, guest_id) DO UPDATE SET
        responses_json = guest_intake_survey.responses_json || EXCLUDED.responses_json,
        submitted_by_staff_user_id = EXCLUDED.submitted_by_staff_user_id,
        updated_at = NOW()
    RETURNING * INTO v_survey;
    v_merged := v_survey.responses_json;

    -- These fields are deliberately the only survey information exposed by a guest profile.
    SELECT first_name, middle_names, last_name INTO v_first, v_middle, v_last FROM guests WHERE id = p_guest_id;
    v_first := COALESCE(NULLIF(v_merged->>'firstName', ''), v_first);
    v_middle := COALESCE(NULLIF(v_merged->>'middleNames', ''), v_middle);
    v_last := COALESCE(NULLIF(v_merged->>'lastName', ''), v_last);
    UPDATE guests SET
        first_name = v_first,
        middle_names = v_middle,
        last_name = v_last,
        name = bvoa_compute_display_name(v_first, v_middle, v_last),
        preferred_name = COALESCE(NULLIF(v_merged->>'preferredName', ''), preferred_name),
        date_of_birth = CASE WHEN NULLIF(v_merged->>'dateOfBirth', '') IS NOT NULL THEN (v_merged->>'dateOfBirth')::date ELSE date_of_birth END,
        gender = CASE WHEN NULLIF(v_merged->>'gender', '') = 'Another identity not listed' THEN COALESCE(NULLIF(v_merged->>'genderOther', ''), gender) ELSE COALESCE(NULLIF(v_merged->>'gender', ''), gender) END,
        disability_affects_movement = CASE WHEN v_merged ? 'disabilityAffectsMovement' THEN (v_merged->>'disabilityAffectsMovement' = 'Yes') ELSE disability_affects_movement END
    WHERE id = p_guest_id;

    RETURN jsonb_build_object('id', v_survey.id, 'guestId', v_survey.guest_id, 'submittedAt', v_survey.submitted_at, 'updatedAt', v_survey.updated_at);
END;
$$;

-- A stay is a checked-in or overflow reservation.  Keep the detail behind the
-- existing guest-read permission, not the confidential survey permission.
CREATE OR REPLACE FUNCTION get_guest_stay_history(p_facility_id bigint, p_guest_id bigint)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    PERFORM bvoa_require_permission(p_facility_id, 'GUEST_READ');
    IF NOT EXISTS (SELECT 1 FROM guests WHERE id = p_guest_id AND merged_into_guest_id IS NULL) THEN
        PERFORM bvoa_error(404, 'Active guest profile not found');
    END IF;
    RETURN jsonb_build_object(
        'lastStay', (SELECT max(r.service_date)::text FROM reservations r WHERE r.facility_id = p_facility_id AND r.checked_in_guest_id = p_guest_id AND r.status IN ('CHECKED_IN', 'OVERFLOW', 'CHECKED_OUT', 'LEFT_EARLY', 'LEFT_LATE')),
        'years', COALESCE((SELECT jsonb_agg(jsonb_build_object('year', summary.year, 'count', summary.count) ORDER BY summary.year DESC)
            FROM (SELECT extract(year FROM r.service_date)::int AS year, count(*)::int AS count FROM reservations r WHERE r.facility_id = p_facility_id AND r.checked_in_guest_id = p_guest_id AND r.status IN ('CHECKED_IN', 'OVERFLOW', 'CHECKED_OUT', 'LEFT_EARLY', 'LEFT_LATE') GROUP BY extract(year FROM r.service_date)) summary), '[]'::jsonb)
    );
END;
$$;

REVOKE EXECUTE ON FUNCTION get_guest_stay_history(bigint, bigint) FROM PUBLIC;
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        GRANT EXECUTE ON FUNCTION get_guest_stay_history(bigint, bigint) TO authenticated;
    END IF;
END;
$$;
