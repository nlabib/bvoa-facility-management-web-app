-- On Supabase, verify internal SECURITY DEFINER functions cannot be called by
-- browser roles, and that only authenticated users can invoke the wrappers.
DO $$
DECLARE f record;
BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
   FOR f IN SELECT p.oid,p.oid::regprocedure AS signature FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname='public' AND (p.proname LIKE 'bvoa\_delegate\_%' ESCAPE '\' OR p.proname IN ('bvoa_delegation_lock','bvoa_is_facility_admin','bvoa_staff_permission','bvoa_guard_target','bvoa_guard_grants','bvoa_guard_last_admin','bvoa_has_usable_admin','bvoa_guard_admin_continuity','bvoa_delegation_role_ids','bvoa_localize_role')) LOOP
     IF has_function_privilege('authenticated',f.oid,'EXECUTE') THEN RAISE EXCEPTION 'Authenticated users can invoke internal function %',f.signature; END IF;
     IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') AND has_function_privilege('anon',f.oid,'EXECUTE') THEN RAISE EXCEPTION 'Anonymous users can invoke internal function %',f.signature; END IF;
   END LOOP;
   FOR f IN SELECT p.oid,p.oid::regprocedure AS signature FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname='public' AND p.proname IN ('create_staff_member','update_facility_staff_access','update_facility_staff_roles','remove_staff_from_facility','create_role','update_role_permissions','update_role_details','delete_role','get_staff_management') LOOP
     IF NOT has_function_privilege('authenticated',f.oid,'EXECUTE') THEN RAISE EXCEPTION 'Authenticated users cannot invoke wrapper %',f.signature; END IF;
     IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') AND has_function_privilege('anon',f.oid,'EXECUTE') THEN RAISE EXCEPTION 'Anonymous users can invoke wrapper %',f.signature; END IF;
   END LOOP;
 END IF;
END $$;
