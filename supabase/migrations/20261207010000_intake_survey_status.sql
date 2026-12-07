-- Which guests already have an intake survey at this facility (issue #126),
-- so the Guest List can mark its Intake Survey button done or not done. It
-- reveals only whether a survey exists, never the confidential answers, and
-- only to staff who may administer or review surveys.
CREATE OR REPLACE FUNCTION list_intake_survey_status(p_facility_id bigint, p_guest_ids bigint[])
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    PERFORM bvoa_current_staff_id();
    IF NOT (
        bvoa_has_permission(p_facility_id, 'SURVEY_ADMINISTER')
        OR bvoa_has_permission(p_facility_id, 'SURVEY_READ')
    ) THEN
        PERFORM bvoa_error(403, 'Survey administration or review permission is required');
    END IF;
    IF p_guest_ids IS NULL OR array_length(p_guest_ids, 1) IS NULL THEN
        RETURN '[]'::jsonb;
    END IF;
    RETURN COALESCE((
        SELECT jsonb_agg(DISTINCT s.guest_id)
        FROM guest_intake_survey s
        WHERE s.facility_id = p_facility_id
          AND s.guest_id = ANY(p_guest_ids)
    ), '[]'::jsonb);
END;
$$;

REVOKE ALL ON FUNCTION list_intake_survey_status(bigint, bigint[]) FROM PUBLIC;
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        REVOKE ALL ON FUNCTION list_intake_survey_status(bigint, bigint[]) FROM anon;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        GRANT EXECUTE ON FUNCTION list_intake_survey_status(bigint, bigint[]) TO authenticated;
    END IF;
END;
$$;
