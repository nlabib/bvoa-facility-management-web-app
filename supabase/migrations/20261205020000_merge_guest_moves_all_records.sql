-- Merging duplicate guest profiles (issue #102) used to move only emergency
-- contacts, activities and suspensions. Stays on the guest list, program
-- participation and the intake survey stayed on the merged-away profile, so a
-- merge silently dropped the guest's stay history. Now everything follows the
-- profile that is kept.
CREATE OR REPLACE FUNCTION merge_guest(p_facility_id bigint, p_source_guest_id bigint, p_target_guest_id bigint) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_source guests%ROWTYPE;
    v_target guests%ROWTYPE;
    v_clash date;
    v_today date := (now() AT TIME ZONE 'America/New_York')::date;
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

    -- Intake survey: one per guest per facility. Keep the kept profile's
    -- answers; the duplicate's survey moves only where the kept profile has none.
    UPDATE guest_intake_survey s
    SET guest_id = p_target_guest_id
    WHERE s.guest_id = p_source_guest_id
      AND NOT EXISTS (
          SELECT 1 FROM guest_intake_survey t
          WHERE t.guest_id = p_target_guest_id
            AND t.facility_id IS NOT DISTINCT FROM s.facility_id
      );

    UPDATE guests SET merged_into_guest_id = p_target_guest_id, merged_at = now() WHERE id = p_source_guest_id;

    RETURN (SELECT bvoa_guest_json(g) FROM guests g WHERE g.id = p_target_guest_id);
END;
$$;
