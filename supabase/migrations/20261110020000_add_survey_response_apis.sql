-- SCRUM-156: facility-scoped intake-survey storage and response APIs.
-- Survey administration and response review deliberately have distinct permissions.

INSERT INTO permissions (code, description)
VALUES
    ('SURVEY_ADMINISTER', 'Administer and update intake survey responses'),
    ('SURVEY_READ', 'Review confidential intake survey responses')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT role.id, permission.id
FROM roles role
JOIN permissions permission ON permission.code IN ('SURVEY_ADMINISTER', 'SURVEY_READ')
WHERE role.code = 'ADMIN'
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- The original table was one survey per guest globally. Survey access must be
-- scoped by facility, so new records use a facility/guest uniqueness pair.
ALTER TABLE guest_intake_survey
    ADD COLUMN IF NOT EXISTS facility_id BIGINT REFERENCES facility(id),
    ADD COLUMN IF NOT EXISTS submitted_by_staff_user_id BIGINT REFERENCES staff_users(id),
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE guest_intake_survey
    DROP CONSTRAINT IF EXISTS guest_intake_survey_guest_id_key;
ALTER TABLE guest_intake_survey
    ADD CONSTRAINT uq_guest_intake_survey_facility_guest UNIQUE (facility_id, guest_id);

-- A legacy survey can be assigned safely only when the deployment has one
-- facility. Multi-facility legacy records remain inaccessible until an
-- administrator explicitly assigns their facility, avoiding a data leak.
UPDATE guest_intake_survey
SET facility_id = (SELECT MIN(id) FROM facility)
WHERE facility_id IS NULL
  AND (SELECT COUNT(*) FROM facility) = 1;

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
    v_staff_id := bvoa_require_permission(p_facility_id, 'SURVEY_ADMINISTER');
    IF p_responses IS NULL OR jsonb_typeof(p_responses) <> 'object' THEN
        PERFORM bvoa_error(400, 'Survey responses must be a JSON object');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM guests WHERE id = p_guest_id AND merged_into_guest_id IS NULL) THEN
        PERFORM bvoa_error(404, 'Active guest profile not found');
    END IF;

    INSERT INTO guest_intake_survey (
        facility_id, guest_id, responses_json, submitted_at, submitted_by_staff_user_id, updated_at
    ) VALUES (
        p_facility_id, p_guest_id, p_responses, NOW(), v_staff_id, NOW()
    )
    ON CONFLICT (facility_id, guest_id) DO UPDATE SET
        responses_json = EXCLUDED.responses_json,
        submitted_at = EXCLUDED.submitted_at,
        submitted_by_staff_user_id = EXCLUDED.submitted_by_staff_user_id,
        updated_at = EXCLUDED.updated_at
    RETURNING * INTO v_survey;

    RETURN jsonb_build_object(
        'id', v_survey.id,
        'guestId', v_survey.guest_id,
        'submittedAt', v_survey.submitted_at,
        'updatedAt', v_survey.updated_at
    );
END;
$$;

CREATE OR REPLACE FUNCTION get_intake_survey(
    p_facility_id bigint,
    p_guest_id bigint
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'SURVEY_READ');
    RETURN (
        SELECT jsonb_build_object(
            'id', survey.id,
            'guestId', survey.guest_id,
            'responses', survey.responses_json,
            'submittedAt', survey.submitted_at,
            'updatedAt', survey.updated_at
        )
        FROM guest_intake_survey survey
        WHERE survey.facility_id = p_facility_id AND survey.guest_id = p_guest_id
    );
END;
$$;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        GRANT EXECUTE ON FUNCTION submit_intake_survey(bigint, bigint, jsonb) TO authenticated;
        GRANT EXECUTE ON FUNCTION get_intake_survey(bigint, bigint) TO authenticated;
    END IF;
END;
$$;
