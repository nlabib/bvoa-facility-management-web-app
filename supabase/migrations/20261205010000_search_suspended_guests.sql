CREATE FUNCTION search_suspended_guests(p_facility_id bigint, p_name text DEFAULT NULL, p_page integer DEFAULT 0, p_size integer DEFAULT 20)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_total bigint; v_content jsonb; v_today date := (now() AT TIME ZONE 'America/New_York')::date;
BEGIN
  PERFORM bvoa_require_permission(p_facility_id, 'GUEST_READ');
  IF p_page IS NULL OR p_page < 0 OR p_size IS NULL OR p_size < 1 OR p_size > 100 THEN
    PERFORM bvoa_error(400, 'Invalid page or page size');
  END IF;
  WITH matching AS (
    SELECT g.* FROM guests g
    WHERE g.merged_into_guest_id IS NULL
      AND EXISTS (SELECT 1 FROM guest_suspensions s WHERE s.guest_id = g.id AND s.facility_id = p_facility_id
        AND s.lifted_at IS NULL AND s.starts_on <= v_today AND (s.returns_on IS NULL OR s.returns_on > v_today))
      AND NOT EXISTS (SELECT 1 FROM unnest(regexp_split_to_array(btrim(coalesce(p_name, '')), '\s+')) part
        WHERE part <> '' AND NOT (coalesce(g.first_name,'') ILIKE '%' || part || '%' OR coalesce(g.last_name,'') ILIKE '%' || part || '%'
          OR coalesce(g.preferred_name,'') ILIKE '%' || part || '%' OR coalesce(g.middle_names,'') ILIKE '%' || part || '%' OR coalesce(g.name,'') ILIKE '%' || part || '%'))
  )
  SELECT count(*), coalesce((SELECT jsonb_agg(bvoa_guest_json(g) ORDER BY g.id)
    FROM guests g JOIN (SELECT id FROM matching ORDER BY id LIMIT p_size OFFSET p_page * p_size) page_guest ON page_guest.id = g.id), '[]'::jsonb)
  INTO v_total, v_content FROM matching;
  RETURN jsonb_build_object('content', v_content, 'page', jsonb_build_object('size', p_size, 'number', p_page,
    'totalElements', v_total, 'totalPages', ceil(v_total::numeric / p_size)::int));
END $$;
REVOKE ALL ON FUNCTION search_suspended_guests(bigint, text, integer, integer) FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    GRANT EXECUTE ON FUNCTION search_suspended_guests(bigint, text, integer, integer) TO authenticated;
  END IF;
END $$;
NOTIFY pgrst, 'reload schema';
