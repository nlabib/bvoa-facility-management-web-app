-- A bin allocated to a program is reserved for guests actively enrolled in
-- that program. Other guests can use it only after its configured deadline.
CREATE OR REPLACE FUNCTION bvoa_enforce_program_bin_reservation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_program_id bigint;
    v_deadline time;
    v_service_date date;
BEGIN
    SELECT bin.program_id, program.check_in_deadline
      INTO v_program_id, v_deadline
      FROM storage_bin bin
      LEFT JOIN shelter_programs program ON program.id = bin.program_id
     WHERE bin.id = NEW.storage_bin_id;

    IF v_program_id IS NULL THEN
        RETURN NEW;
    END IF;

    SELECT reservation.service_date
      INTO v_service_date
      FROM reservations reservation
     WHERE reservation.id = NEW.reservation_id;

    IF EXISTS (
        SELECT 1
          FROM reservations reservation
          JOIN program_participations participation
            ON participation.guest_id = reservation.listed_guest_id
           AND participation.program_id = v_program_id
           AND participation.facility_id = reservation.facility_id
           AND participation.started_on <= reservation.service_date
           AND (participation.ended_on IS NULL OR participation.ended_on >= reservation.service_date)
         WHERE reservation.id = NEW.reservation_id
    ) THEN
        RETURN NEW;
    END IF;

    IF v_deadline IS NULL
       OR v_service_date <> bvoa_current_service_date()
       OR (now() AT TIME ZONE 'America/New_York')::time < v_deadline THEN
        PERFORM bvoa_error(409, 'This bin is reserved for its program until the check-in deadline');
    END IF;

    RETURN NEW;
END;
$$;

-- Include each guest's active program memberships in the Guest List payload
-- so the selector has the same eligibility rules as the database trigger.
CREATE OR REPLACE FUNCTION list_reservations(
    p_facility_id bigint,
    p_service_date date
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_result jsonb;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'RESERVATION_READ');
    PERFORM bvoa_release_completed_stays(p_facility_id);

    SELECT COALESCE(jsonb_agg(item ORDER BY sort1, sort2), '[]'::jsonb)
      INTO v_result
      FROM (
        SELECT bvoa_reservation_item(reservation.id) || jsonb_build_object(
                   'lastBinWasUnassigned', reservation.last_bin_selection_was_unassigned,
                   'activeProgramIds', COALESCE((
                       SELECT jsonb_agg(DISTINCT participation.program_id)
                         FROM program_participations participation
                        WHERE participation.facility_id = reservation.facility_id
                          AND participation.guest_id = reservation.listed_guest_id
                          AND participation.started_on <= reservation.service_date
                          AND (participation.ended_on IS NULL OR participation.ended_on >= reservation.service_date)
                   ), '[]'::jsonb)
               ) AS item,
               request.created_at AS sort1,
               reservation.id AS sort2
          FROM reservations reservation
          JOIN reservation_requests request ON request.id = reservation.request_id
         WHERE reservation.facility_id = p_facility_id
           AND reservation.service_date = p_service_date
           AND reservation.removed_from_list_at IS NULL
      ) entries;

    RETURN v_result;
END;
$$;

NOTIFY pgrst, 'reload schema';
