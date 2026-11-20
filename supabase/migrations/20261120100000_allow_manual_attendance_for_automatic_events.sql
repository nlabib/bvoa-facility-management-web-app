-- Automatic events are pre-filled for checked-in guests, but staff may also
-- add or adjust individual attendance from the normal attendance controls.
CREATE OR REPLACE FUNCTION list_active_manual_events(p_facility_id bigint, p_date date)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM bvoa_require_permission(p_facility_id, 'GUEST_READ');
  RETURN coalesce((SELECT jsonb_agg(bvoa_event_json(e) ORDER BY e.name) FROM facility_events e
    WHERE e.facility_id = p_facility_id AND e.active
      AND extract(dow FROM p_date)::smallint = ANY(e.days_of_week)), '[]'::jsonb);
END;
$$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    GRANT EXECUTE ON FUNCTION list_active_manual_events(bigint, date) TO authenticated;
  END IF;
END;
$$;
