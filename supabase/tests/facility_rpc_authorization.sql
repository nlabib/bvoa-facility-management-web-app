-- Contract test: every facility-scoped public RPC must deny a caller who only
-- has a role at another facility. The capability probes deliberately
-- return false-valued (or empty) permissions rather than denying access.
BEGIN;
INSERT INTO facility (id,name) VALUES (97001,'RPC authorization A'),(97002,'RPC authorization B');
INSERT INTO staff_users (id,email,enabled) VALUES (97001,'rpc-authorization@example.test',true);
INSERT INTO roles (id,code,display_name,enabled) VALUES (97001,'RPC_AUTHORIZATION_FIXTURE','RPC authorization fixture',true);
INSERT INTO role_permissions (role_id,permission_id) SELECT 97001,id FROM permissions;
INSERT INTO facility_staff_roles (staff_user_id,facility_id,role_id) VALUES (97001,97001,97001);
SELECT set_config('request.jwt.claims','{"email":"rpc-authorization@example.test"}',true);

-- The six- and nine-argument suspension overloads have overlapping defaults.
-- Rename the shorter overload within this rolled-back test so
-- PostgreSQL can resolve and test each body independently.
ALTER FUNCTION create_suspension(bigint,bigint,text,integer,date,text) RENAME TO create_suspension_six_arg_contract_test;

DO $$
DECLARE fn record; args text; denied boolean; count_checked integer := 0;
BEGIN
    FOR fn IN
      SELECT p.oid, p.proname, p.pronargs, p.proargtypes, p.proargnames
      FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname='public' AND p.prokind='f' AND p.prosecdef
        AND 'p_facility_id'=ANY(p.proargnames)
        AND p.proname NOT LIKE 'bvoa\_%' ESCAPE '\'
        AND p.proname NOT IN ('get_admin_access','get_survey_permissions','list_my_permissions')
    LOOP
      SELECT string_agg(CASE WHEN fn.proargnames[i]='p_facility_id' THEN '97002::bigint' ELSE 'NULL::' || format_type(fn.proargtypes[i-1],NULL) END, ', ' ORDER BY i)
        INTO args FROM generate_series(1,fn.pronargs) i;
      denied:=false;
      BEGIN
        EXECUTE format('SELECT public.%I(%s)',fn.proname,args);
      EXCEPTION WHEN insufficient_privilege THEN
        denied:=true;
      END;
      IF NOT denied THEN RAISE EXCEPTION 'Facility-scoped RPC did not deny access: %',fn.oid::regprocedure; END IF;
      count_checked:=count_checked+1;
    END LOOP;
    IF count_checked < 40 THEN RAISE EXCEPTION 'RPC inventory unexpectedly small: %',count_checked; END IF;
    IF get_admin_access(97002)::text LIKE '%true%' OR get_survey_permissions(97002)::text LIKE '%true%'
       OR list_my_permissions(97002) <> '[]'::jsonb THEN
      RAISE EXCEPTION 'Capability probes granted access at another facility';
    END IF;
END;
$$;
ROLLBACK;
