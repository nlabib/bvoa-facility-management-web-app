-- Display active program code names alongside each guest on the Guest List.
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
                   ), '[]'::jsonb),
                   'activeProgramCodes', COALESCE((
                       SELECT jsonb_agg(DISTINCT program.code ORDER BY program.code)
                         FROM program_participations participation
                         JOIN shelter_programs program ON program.id = participation.program_id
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

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    GRANT EXECUTE ON FUNCTION list_reservations(bigint, date) TO authenticated;
  END IF;
END;
$$;
