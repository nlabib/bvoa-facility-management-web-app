-- Review both surveys before choosing which one to retain.
CREATE OR REPLACE FUNCTION get_guest_merge_survey_conflicts(p_facility_id bigint, p_source_guest_id bigint, p_target_guest_id bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_conflict record; v_result jsonb := '[]'::jsonb;
BEGIN
    PERFORM bvoa_require_permission(p_facility_id, 'GUEST_UPDATE');
    FOR v_conflict IN
        SELECT s.facility_id, f.name AS facility_name, s.id AS source_id, s.responses_json AS source_responses,
               s.updated_at AS source_updated, t.id AS target_id, t.responses_json AS target_responses,
               t.updated_at AS target_updated
        FROM guest_intake_survey s JOIN guest_intake_survey t
          ON t.facility_id IS NOT DISTINCT FROM s.facility_id AND t.guest_id = p_target_guest_id
        LEFT JOIN facility f ON f.id = s.facility_id
        WHERE s.guest_id = p_source_guest_id ORDER BY f.name, f.id
    LOOP
        IF v_conflict.facility_id IS NULL THEN
            PERFORM bvoa_error(409, 'Assign legacy surveys to a facility before merging');
        END IF;
        PERFORM bvoa_require_permission(v_conflict.facility_id, 'SURVEY_READ');
        v_result := v_result || jsonb_build_array(jsonb_build_object(
            'facilityId', v_conflict.facility_id, 'facilityName', v_conflict.facility_name,
            'source', jsonb_build_object('id', v_conflict.source_id, 'responses', v_conflict.source_responses, 'updatedAt', v_conflict.source_updated),
            'target', jsonb_build_object('id', v_conflict.target_id, 'responses', v_conflict.target_responses, 'updatedAt', v_conflict.target_updated)));
    END LOOP;
    RETURN v_result;
END;
$$;

DROP FUNCTION merge_guest(bigint, bigint, bigint);
CREATE OR REPLACE FUNCTION merge_guest(p_facility_id bigint, p_source_guest_id bigint, p_target_guest_id bigint, p_survey_choices jsonb DEFAULT '{}'::jsonb) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_source guests%ROWTYPE;
    v_target guests%ROWTYPE;
    v_clash date;
    v_conflict record;
    v_responses jsonb;
    v_today date := bvoa_current_service_date();
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'GUEST_UPDATE');

    IF p_source_guest_id = p_target_guest_id THEN
        PERFORM bvoa_error(400, 'A guest cannot be merged into itself');
    END IF;

    -- Lock both profiles so two merges can't interleave.
    SELECT * INTO v_source FROM guests WHERE id = p_source_guest_id FOR UPDATE;
    IF NOT FOUND THEN
        PERFORM bvoa_error(404, 'Guest not found');
    END IF;

    SELECT * INTO v_target FROM guests WHERE id = p_target_guest_id FOR UPDATE;
    IF NOT FOUND THEN
        PERFORM bvoa_error(404, 'Guest not found');
    END IF;

    IF v_source.merged_into_guest_id IS NOT NULL OR v_target.merged_into_guest_id IS NOT NULL THEN
        PERFORM bvoa_error(409, 'Both profiles must be active before merging');
    END IF;

    -- Keep survey rows stable while validating the selections and moving records.
    PERFORM 1 FROM guest_intake_survey
    WHERE guest_id IN (p_source_guest_id, p_target_guest_id)
    ORDER BY id FOR UPDATE;

    -- A guest can be on a night's list only once, so refuse rather than guess
    -- which entry to drop.
    SELECT s.service_date INTO v_clash
    FROM reservations s
    JOIN reservations t
      ON t.facility_id = s.facility_id
     AND t.service_date = s.service_date
     AND t.listed_guest_id = p_target_guest_id
     AND t.removed_from_list_at IS NULL
    WHERE s.listed_guest_id = p_source_guest_id
      AND s.removed_from_list_at IS NULL
    ORDER BY s.service_date DESC
    LIMIT 1;
    IF FOUND THEN
        PERFORM bvoa_error(409, format(
            'Both profiles are on the guest list for %s. Remove one of them from that night''s list, then merge.',
            to_char(v_clash, 'Mon FMDD, YYYY')));
    END IF;

    IF EXISTS (SELECT 1 FROM guest_emergency_contact WHERE guest_id = p_target_guest_id AND is_primary = true) THEN
        UPDATE guest_emergency_contact SET is_primary = false WHERE guest_id = p_source_guest_id;
    END IF;

    UPDATE guest_emergency_contact SET guest_id = p_target_guest_id WHERE guest_id = p_source_guest_id;
    UPDATE activities SET guest_id = p_target_guest_id WHERE guest_id = p_source_guest_id;
    UPDATE guest_suspensions SET guest_id = p_target_guest_id WHERE guest_id = p_source_guest_id;

    -- Stays and guest-list entries.
    UPDATE reservations SET listed_guest_id = p_target_guest_id WHERE listed_guest_id = p_source_guest_id;
    UPDATE reservations SET checked_in_guest_id = p_target_guest_id WHERE checked_in_guest_id = p_source_guest_id;

    -- Program participation: if both are active in the same program, the kept
    -- profile's entry stays active and the duplicate's is ended today.
    UPDATE program_participations s
    SET ended_on = GREATEST(s.started_on, v_today)
    WHERE s.guest_id = p_source_guest_id
      AND s.ended_on IS NULL
      AND EXISTS (
          SELECT 1 FROM program_participations t
          WHERE t.guest_id = p_target_guest_id
            AND t.program_id = s.program_id
            AND t.ended_on IS NULL
      );
    UPDATE program_participations SET guest_id = p_target_guest_id WHERE guest_id = p_source_guest_id;

    -- Each conflicting survey requires an explicit choice.
    FOR v_conflict IN
        SELECT s.facility_id, s.id AS source_id, t.id AS target_id
        FROM guest_intake_survey s JOIN guest_intake_survey t
          ON t.facility_id IS NOT DISTINCT FROM s.facility_id AND t.guest_id = p_target_guest_id
        WHERE s.guest_id = p_source_guest_id
    LOOP
        IF v_conflict.facility_id IS NULL THEN
            PERFORM bvoa_error(409, 'Assign legacy surveys to a facility before merging');
        END IF;
        PERFORM bvoa_require_permission(v_conflict.facility_id, 'SURVEY_READ');
        IF COALESCE(p_survey_choices->>v_conflict.facility_id::text, '') NOT IN
            (v_conflict.source_id::text, v_conflict.target_id::text) THEN
            PERFORM bvoa_error(409, 'Choose which survey to keep for each facility before merging');
        END IF;
        DELETE FROM guest_intake_survey
        WHERE id = CASE WHEN p_survey_choices->>v_conflict.facility_id::text = v_conflict.source_id::text
                        THEN v_conflict.target_id ELSE v_conflict.source_id END;
    END LOOP;
    UPDATE guest_intake_survey SET guest_id = p_target_guest_id WHERE guest_id = p_source_guest_id;

    -- Use the retained survey at the current facility to fill blank profile fields.
    SELECT responses_json INTO v_responses FROM guest_intake_survey
    WHERE guest_id = p_target_guest_id AND facility_id = p_facility_id;
    IF v_responses IS NOT NULL THEN
        IF (NULLIF(BTRIM(v_target.first_name), '') IS NULL AND NULLIF(BTRIM(v_responses->>'firstName'), '') IS NOT NULL)
        OR (NULLIF(BTRIM(v_target.middle_names), '') IS NULL AND NULLIF(BTRIM(v_responses->>'middleNames'), '') IS NOT NULL)
        OR (NULLIF(BTRIM(v_target.last_name), '') IS NULL AND NULLIF(BTRIM(v_responses->>'lastName'), '') IS NOT NULL) THEN
            UPDATE guests SET name = bvoa_compute_display_name(
                COALESCE(NULLIF(BTRIM(first_name), ''), NULLIF(BTRIM(v_responses->>'firstName'), '')),
                COALESCE(NULLIF(BTRIM(middle_names), ''), NULLIF(BTRIM(v_responses->>'middleNames'), '')),
                COALESCE(NULLIF(BTRIM(last_name), ''), NULLIF(BTRIM(v_responses->>'lastName'), '')))
            WHERE id = p_target_guest_id;
        END IF;
        UPDATE guests SET
            first_name = COALESCE(NULLIF(BTRIM(first_name), ''), NULLIF(BTRIM(v_responses->>'firstName'), '')),
            middle_names = COALESCE(NULLIF(BTRIM(middle_names), ''), NULLIF(BTRIM(v_responses->>'middleNames'), '')),
            last_name = COALESCE(NULLIF(BTRIM(last_name), ''), NULLIF(BTRIM(v_responses->>'lastName'), '')),
            preferred_name = COALESCE(NULLIF(BTRIM(preferred_name), ''), NULLIF(BTRIM(v_responses->>'preferredName'), '')),
            date_of_birth = COALESCE(date_of_birth, NULLIF(v_responses->>'dateOfBirth', '')::date),
            gender = COALESCE(NULLIF(BTRIM(gender), ''), NULLIF(BTRIM(CASE WHEN lower(v_responses->>'gender') = 'another identity not listed' THEN v_responses->>'genderOther' ELSE v_responses->>'gender' END), '')),
            mobility_disability_details = COALESCE(NULLIF(BTRIM(mobility_disability_details), ''), NULLIF(BTRIM(v_responses->>'mobilityDisabilityDetails'), ''))
        WHERE id = p_target_guest_id;
    END IF;

    -- Keep the kept profile's photo link; fall back to the duplicate's.
    UPDATE guests
    SET profile_photo_url = NULLIF(BTRIM(v_source.profile_photo_url), '')
    WHERE id = p_target_guest_id
      AND NULLIF(BTRIM(profile_photo_url), '') IS NULL
      AND NULLIF(BTRIM(v_source.profile_photo_url), '') IS NOT NULL;

    UPDATE guests SET merged_into_guest_id = p_target_guest_id, merged_at = now() WHERE id = p_source_guest_id;

    RETURN (SELECT bvoa_guest_json(g) FROM guests g WHERE g.id = p_target_guest_id);
END;
$$;


DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        GRANT EXECUTE ON FUNCTION merge_guest(bigint, bigint, bigint, jsonb) TO authenticated;
        GRANT EXECUTE ON FUNCTION get_guest_merge_survey_conflicts(bigint, bigint, bigint) TO authenticated;
    END IF;
END $$;

