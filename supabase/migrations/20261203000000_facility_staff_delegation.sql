-- Serialize all role and staff delegation changes, including copy-on-write
-- changes to shared roles. Existing global roles and assignments are retained.
ALTER TABLE roles ADD COLUMN owner_facility_id bigint REFERENCES facility(id) ON DELETE CASCADE;
ALTER TABLE roles ADD COLUMN source_role_id bigint REFERENCES roles(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX uq_facility_role_source ON roles(owner_facility_id, source_role_id) WHERE source_role_id IS NOT NULL;
CREATE TABLE facility_hidden_roles (
    facility_id bigint NOT NULL REFERENCES facility(id) ON DELETE CASCADE,
    role_id bigint NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    PRIMARY KEY (facility_id, role_id)
);
ALTER TABLE facility_hidden_roles ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION bvoa_delegation_lock() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN PERFORM pg_advisory_xact_lock(hashtextextended('bvoa-staff-delegation',0)); END $$;

CREATE FUNCTION bvoa_is_facility_admin(p_staff bigint,p_facility bigint) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS(SELECT 1 FROM facility_staff_roles fsr JOIN roles r ON r.id=fsr.role_id AND r.enabled AND r.code='ADMIN' JOIN staff_users s ON s.id=fsr.staff_user_id AND s.enabled WHERE fsr.staff_user_id=p_staff AND fsr.facility_id=p_facility)
$$;

CREATE FUNCTION bvoa_staff_permission(p_staff bigint,p_facility bigint,p_permission bigint) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT COALESCE((SELECT o.granted FROM facility_staff_permission_overrides o JOIN staff_users s ON s.id=o.staff_user_id AND s.enabled WHERE o.staff_user_id=p_staff AND o.facility_id=p_facility AND o.permission_id=p_permission),
   EXISTS(SELECT 1 FROM facility_staff_roles fsr JOIN staff_users s ON s.id=fsr.staff_user_id AND s.enabled JOIN roles r ON r.id=fsr.role_id AND r.enabled JOIN role_permissions rp ON rp.role_id=r.id WHERE fsr.staff_user_id=p_staff AND fsr.facility_id=p_facility AND rp.permission_id=p_permission))
$$;

CREATE FUNCTION bvoa_guard_target(p_actor bigint,p_target bigint,p_facility bigint) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NOT bvoa_is_facility_admin(p_actor,p_facility) AND (bvoa_is_facility_admin(p_target,p_facility) OR EXISTS(SELECT 1 FROM permissions p WHERE bvoa_staff_permission(p_target,p_facility,p.id) AND NOT bvoa_staff_permission(p_actor,p_facility,p.id))) THEN
   PERFORM bvoa_error(403,'Only an administrator can manage staff with greater access');
 END IF;
END $$;

CREATE FUNCTION bvoa_guard_grants(p_actor bigint,p_facility bigint,p_role_ids bigint[],p_overrides jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM roles r WHERE r.id=ANY(p_role_ids) AND r.code='ADMIN') AND NOT bvoa_is_facility_admin(p_actor,p_facility) THEN PERFORM bvoa_error(403,'Only an administrator may assign the administrator role'); END IF;
 IF EXISTS(SELECT 1 FROM role_permissions rp JOIN roles r ON r.id=rp.role_id AND r.enabled WHERE rp.role_id=ANY(p_role_ids) AND NOT bvoa_staff_permission(p_actor,p_facility,rp.permission_id)) THEN
   PERFORM bvoa_error(403,'You cannot assign a role containing permissions you do not have at this facility');
 END IF;
 IF EXISTS(SELECT 1 FROM permissions p WHERE COALESCE((p_overrides->>p.code)::boolean, EXISTS(SELECT 1 FROM role_permissions rp JOIN roles r ON r.id=rp.role_id AND r.enabled WHERE rp.role_id=ANY(p_role_ids) AND rp.permission_id=p.id)) AND NOT bvoa_staff_permission(p_actor,p_facility,p.id)) THEN
   PERFORM bvoa_error(403,'You cannot grant permissions you do not have at this facility');
 END IF;
END $$;

CREATE FUNCTION bvoa_guard_last_admin(p_target bigint,p_facility bigint,p_keep_admin boolean,p_overrides jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF bvoa_is_facility_admin(p_target,p_facility) AND (NOT p_keep_admin OR COALESCE((p_overrides->>'STAFF_ROLE_MANAGE')::boolean,true)=false)
   AND NOT EXISTS(SELECT 1 FROM facility_staff_roles fsr JOIN roles r ON r.id=fsr.role_id AND r.code='ADMIN' AND r.enabled JOIN staff_users s ON s.id=fsr.staff_user_id AND s.enabled WHERE fsr.facility_id=p_facility AND fsr.staff_user_id<>p_target AND NOT EXISTS(SELECT 1 FROM facility_staff_permission_overrides o JOIN permissions p ON p.id=o.permission_id AND p.code='STAFF_ROLE_MANAGE' WHERE o.staff_user_id=s.id AND o.facility_id=p_facility AND NOT o.granted)) THEN
   PERFORM bvoa_error(409,'The facility must retain an administrator');
 END IF;
END $$;

CREATE FUNCTION bvoa_has_usable_admin(p_facility bigint) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS(SELECT 1 FROM staff_users s JOIN permissions p ON p.code='STAFF_ROLE_MANAGE' WHERE s.enabled AND bvoa_is_facility_admin(s.id,p_facility) AND bvoa_staff_permission(s.id,p_facility,p.id))
$$;

CREATE FUNCTION bvoa_guard_admin_continuity(p_facility bigint,p_had_admin boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF p_had_admin AND NOT bvoa_has_usable_admin(p_facility) THEN PERFORM bvoa_error(409,'The facility must retain an administrator with staff-management access'); END IF;
END $$;

CREATE FUNCTION bvoa_delegation_role_ids(p_facility bigint,p_codes text[]) RETURNS bigint[] LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_code text; v_id bigint; v_ids bigint[] := ARRAY[]::bigint[];
BEGIN
 FOREACH v_code IN ARRAY bvoa_normalize_role_codes(p_codes) LOOP
   SELECT id INTO v_id FROM roles r WHERE r.code=v_code AND r.enabled AND (r.owner_facility_id IS NULL OR r.owner_facility_id=p_facility) AND NOT EXISTS(SELECT 1 FROM facility_hidden_roles h WHERE h.facility_id=p_facility AND h.role_id=r.id) AND NOT EXISTS(SELECT 1 FROM roles local WHERE r.owner_facility_id IS NULL AND local.owner_facility_id=p_facility AND local.source_role_id=r.id AND local.enabled);
   IF v_id IS NULL THEN PERFORM bvoa_error(400,'One or more selected roles are unavailable at this facility'); END IF;
   v_ids:=array_append(v_ids,v_id);
 END LOOP;
 RETURN v_ids;
END $$;

-- Copy a shared role before editing it. Codes remain globally unique, and the
-- API returns the new local code so callers can refresh their role catalog.
CREATE FUNCTION bvoa_localize_role(p_actor bigint,p_facility bigint,p_code text) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_role roles%ROWTYPE; v_id bigint; v_code text; v_target bigint;
BEGIN
 IF bvoa_normalize_role_code(p_code)='ADMIN' THEN PERFORM bvoa_error(403,'The ADMIN role cannot be changed or deleted'); END IF;
 SELECT * INTO v_role FROM roles WHERE code=bvoa_normalize_role_code(p_code) AND enabled AND (owner_facility_id IS NULL OR owner_facility_id=p_facility);
 IF NOT FOUND THEN PERFORM bvoa_error(404,'Role not found at this facility'); END IF;
 IF EXISTS(SELECT 1 FROM facility_hidden_roles WHERE facility_id=p_facility AND role_id=v_role.id) THEN PERFORM bvoa_error(404,'Role not found at this facility'); END IF;
 IF v_role.owner_facility_id IS NOT NULL AND EXISTS(SELECT 1 FROM facility_staff_roles WHERE role_id=v_role.id AND facility_id<>p_facility) THEN PERFORM bvoa_error(409,'This role has assignments outside its facility'); END IF;
 FOR v_target IN SELECT staff_user_id FROM facility_staff_roles WHERE facility_id=p_facility AND role_id=v_role.id LOOP PERFORM bvoa_guard_target(p_actor,v_target,p_facility); END LOOP;
 IF v_role.owner_facility_id IS NOT NULL THEN RETURN v_role.code; END IF;
 SELECT id,code INTO v_id,v_code FROM roles WHERE owner_facility_id=p_facility AND source_role_id=v_role.id;
 IF v_id IS NOT NULL THEN
   FOR v_target IN SELECT staff_user_id FROM facility_staff_roles WHERE facility_id=p_facility AND role_id=v_id LOOP PERFORM bvoa_guard_target(p_actor,v_target,p_facility); END LOOP;
 END IF;
 IF v_id IS NULL THEN
   v_id:=nextval(pg_get_serial_sequence('roles','id'));
   v_code:='FACILITY_' || p_facility::text || '_ROLE_' || v_id::text;
   INSERT INTO roles(id,code,display_name,description,enabled,owner_facility_id,source_role_id) VALUES(v_id,v_code,v_role.display_name,v_role.description,true,p_facility,v_role.id);
   INSERT INTO role_permissions(role_id,permission_id) SELECT v_id,permission_id FROM role_permissions WHERE role_id=v_role.id;
 END IF;
 UPDATE facility_staff_roles SET role_id=v_id WHERE facility_id=p_facility AND role_id=v_role.id;
 RETURN v_code;
END $$;

-- Rename the original implementations and remove browser access. Wrappers
-- perform the checks while holding one transaction-scoped delegation lock.
ALTER FUNCTION create_staff_member(bigint,text,text[]) RENAME TO bvoa_delegate_create_staff;
ALTER FUNCTION update_facility_staff_access(bigint,text,text[],jsonb) RENAME TO bvoa_delegate_update_staff;
ALTER FUNCTION update_facility_staff_roles(bigint,text,text[]) RENAME TO bvoa_delegate_update_roles;
ALTER FUNCTION remove_staff_from_facility(bigint,text) RENAME TO bvoa_delegate_remove_staff;
ALTER FUNCTION create_role(bigint,text,text,text,text[]) RENAME TO bvoa_delegate_create_role;
ALTER FUNCTION update_role_permissions(bigint,text,text[]) RENAME TO bvoa_delegate_update_role_permissions;
ALTER FUNCTION update_role_details(bigint,text,text,text) RENAME TO bvoa_delegate_update_role_details;
ALTER FUNCTION delete_role(bigint,text) RENAME TO bvoa_delegate_delete_role;
ALTER FUNCTION get_staff_management(bigint) RENAME TO bvoa_delegate_staff_management;

CREATE FUNCTION create_staff_member(p_facility_id bigint,p_email text,p_role_codes text[]) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE actor bigint; target bigint; ids bigint[]; v_email text;
BEGIN
 PERFORM bvoa_delegation_lock(); actor:=bvoa_require_permission(p_facility_id,'STAFF_ROLE_MANAGE'); v_email:=bvoa_normalize_staff_email(p_email);
 ids:=bvoa_delegation_role_ids(p_facility_id,p_role_codes);
 SELECT id INTO target FROM staff_users WHERE lower(email)=v_email;
 IF target IS NOT NULL THEN PERFORM bvoa_guard_target(actor,target,p_facility_id); END IF;
 -- This endpoint adds roles, so existing overrides and roles remain in force.
 IF target IS NOT NULL THEN
   ids:=ids || ARRAY(SELECT role_id FROM facility_staff_roles WHERE staff_user_id=target AND facility_id=p_facility_id);
 END IF;
 PERFORM bvoa_guard_grants(actor,p_facility_id,ids,COALESCE((SELECT jsonb_object_agg(p.code,o.granted) FROM facility_staff_permission_overrides o JOIN permissions p ON p.id=o.permission_id WHERE o.staff_user_id=target AND o.facility_id=p_facility_id),'{}'::jsonb));
 RETURN bvoa_delegate_create_staff(p_facility_id,p_email,p_role_codes);
END $$;

CREATE FUNCTION update_facility_staff_access(p_facility_id bigint,p_email text,p_role_codes text[],p_permission_overrides jsonb DEFAULT '{}'::jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE actor bigint; target bigint; ids bigint[]; overrides jsonb; v_email text; v_had_admin boolean; result jsonb;
BEGIN
 PERFORM bvoa_delegation_lock(); actor:=bvoa_require_permission(p_facility_id,'STAFF_ROLE_MANAGE'); v_email:=bvoa_normalize_staff_email(p_email);
 v_had_admin:=bvoa_has_usable_admin(p_facility_id);
 overrides:=bvoa_normalize_permission_overrides(p_permission_overrides); ids:=bvoa_delegation_role_ids(p_facility_id,p_role_codes);
 SELECT id INTO target FROM staff_users WHERE lower(email)=v_email AND enabled;
 IF target IS NOT NULL THEN PERFORM bvoa_guard_target(actor,target,p_facility_id); PERFORM bvoa_guard_last_admin(target,p_facility_id,EXISTS(SELECT 1 FROM roles WHERE id=ANY(ids) AND code='ADMIN'),overrides); END IF;
 PERFORM bvoa_guard_grants(actor,p_facility_id,ids,overrides);
 result:=bvoa_delegate_update_staff(p_facility_id,p_email,p_role_codes,p_permission_overrides);
 PERFORM bvoa_guard_admin_continuity(p_facility_id,v_had_admin); RETURN result;
END $$;

CREATE FUNCTION update_facility_staff_roles(p_facility_id bigint,p_email text,p_role_codes text[]) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE actor bigint; target bigint; ids bigint[]; overrides jsonb; v_had_admin boolean; result jsonb;
BEGIN
 PERFORM bvoa_delegation_lock(); actor:=bvoa_require_permission(p_facility_id,'STAFF_ROLE_MANAGE'); ids:=bvoa_delegation_role_ids(p_facility_id,p_role_codes);
 v_had_admin:=bvoa_has_usable_admin(p_facility_id);
 SELECT id INTO target FROM staff_users WHERE lower(email)=bvoa_normalize_staff_email(p_email) AND enabled;
 SELECT COALESCE(jsonb_object_agg(p.code,o.granted),'{}'::jsonb) INTO overrides FROM facility_staff_permission_overrides o JOIN permissions p ON p.id=o.permission_id WHERE o.staff_user_id=target AND o.facility_id=p_facility_id;
 IF target IS NOT NULL THEN PERFORM bvoa_guard_target(actor,target,p_facility_id); PERFORM bvoa_guard_last_admin(target,p_facility_id,EXISTS(SELECT 1 FROM roles WHERE id=ANY(ids) AND code='ADMIN'),overrides); END IF;
 PERFORM bvoa_guard_grants(actor,p_facility_id,ids,overrides);
 result:=bvoa_delegate_update_roles(p_facility_id,p_email,p_role_codes);
 PERFORM bvoa_guard_admin_continuity(p_facility_id,v_had_admin); RETURN result;
END $$;

CREATE FUNCTION remove_staff_from_facility(p_facility_id bigint,p_email text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE actor bigint; target bigint; v_had_admin boolean;
BEGIN
 PERFORM bvoa_delegation_lock(); actor:=bvoa_require_permission(p_facility_id,'STAFF_ROLE_MANAGE');
 v_had_admin:=bvoa_has_usable_admin(p_facility_id);
 SELECT id INTO target FROM staff_users WHERE lower(email)=bvoa_normalize_staff_email(p_email) AND enabled;
 IF target IS NOT NULL THEN PERFORM bvoa_guard_target(actor,target,p_facility_id); PERFORM bvoa_guard_last_admin(target,p_facility_id,false,'{}'::jsonb); END IF;
 PERFORM bvoa_delegate_remove_staff(p_facility_id,p_email);
 PERFORM bvoa_guard_admin_continuity(p_facility_id,v_had_admin);
END $$;

CREATE FUNCTION create_role(p_facility_id bigint,p_code text,p_display_name text,p_description text,p_permission_codes text[]) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE actor bigint; result jsonb;
BEGIN
 PERFORM bvoa_delegation_lock(); actor:=bvoa_require_permission(p_facility_id,'STAFF_ROLE_MANAGE');
 IF bvoa_normalize_role_code(p_code)='ADMIN' THEN PERFORM bvoa_error(403,'The ADMIN role is reserved'); END IF;
 IF EXISTS(SELECT 1 FROM permissions p WHERE p.code=ANY(p_permission_codes) AND NOT bvoa_staff_permission(actor,p_facility_id,p.id)) THEN PERFORM bvoa_error(403,'You cannot grant permissions you do not have at this facility'); END IF;
 result:=bvoa_delegate_create_role(p_facility_id,p_code,p_display_name,p_description,p_permission_codes);
 UPDATE roles SET owner_facility_id=p_facility_id WHERE code=result->>'code'; RETURN result;
END $$;

CREATE FUNCTION update_role_permissions(p_facility_id bigint,p_role_code text,p_permission_codes text[]) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE actor bigint; code text; v_had_admin boolean; result jsonb;
BEGIN
 PERFORM bvoa_delegation_lock(); actor:=bvoa_require_permission(p_facility_id,'STAFF_ROLE_MANAGE');
 v_had_admin:=bvoa_has_usable_admin(p_facility_id);
 IF EXISTS(SELECT 1 FROM permissions p WHERE p.code=ANY(p_permission_codes) AND NOT bvoa_staff_permission(actor,p_facility_id,p.id)) THEN PERFORM bvoa_error(403,'You cannot grant permissions you do not have at this facility'); END IF;
 code:=bvoa_localize_role(actor,p_facility_id,p_role_code);
 result:=bvoa_delegate_update_role_permissions(p_facility_id,code,p_permission_codes);
 PERFORM bvoa_guard_admin_continuity(p_facility_id,v_had_admin); RETURN result;
END $$;

CREATE FUNCTION update_role_details(p_facility_id bigint,p_role_code text,p_display_name text,p_description text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE actor bigint; code text;
BEGIN PERFORM bvoa_delegation_lock(); actor:=bvoa_require_permission(p_facility_id,'STAFF_ROLE_MANAGE'); code:=bvoa_localize_role(actor,p_facility_id,p_role_code); RETURN bvoa_delegate_update_role_details(p_facility_id,code,p_display_name,p_description); END $$;

CREATE FUNCTION delete_role(p_facility_id bigint,p_role_code text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE actor bigint; v_code text; source bigint; v_had_admin boolean;
BEGIN
 PERFORM bvoa_delegation_lock(); actor:=bvoa_require_permission(p_facility_id,'STAFF_ROLE_MANAGE'); v_had_admin:=bvoa_has_usable_admin(p_facility_id); v_code:=bvoa_localize_role(actor,p_facility_id,p_role_code);
 SELECT source_role_id INTO source FROM roles WHERE roles.code=v_code;
 IF source IS NOT NULL THEN INSERT INTO facility_hidden_roles VALUES(p_facility_id,source) ON CONFLICT DO NOTHING; END IF;
 PERFORM bvoa_delegate_delete_role(p_facility_id,v_code);
 PERFORM bvoa_guard_admin_continuity(p_facility_id,v_had_admin);
END $$;

CREATE FUNCTION get_staff_management(p_facility_id bigint) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb; visible_roles jsonb; visible_staff jsonb; actor bigint;
BEGIN
 actor:=bvoa_require_permission(p_facility_id,'STAFF_ROLE_MANAGE'); result:=bvoa_delegate_staff_management(p_facility_id);
 SELECT COALESCE(jsonb_agg(item ORDER BY item->>'displayName'),'[]'::jsonb) INTO visible_roles FROM jsonb_array_elements(result->'roles') item JOIN roles r ON r.code=item->>'code'
 WHERE (r.owner_facility_id=p_facility_id OR (r.owner_facility_id IS NULL AND NOT EXISTS(SELECT 1 FROM roles local WHERE local.owner_facility_id=p_facility_id AND local.source_role_id=r.id AND local.enabled)))
 AND NOT EXISTS(SELECT 1 FROM facility_hidden_roles h WHERE h.facility_id=p_facility_id AND h.role_id=r.id);
 SELECT COALESCE(jsonb_agg(item || jsonb_build_object('canManage',bvoa_is_facility_admin(actor,p_facility_id) OR (NOT bvoa_is_facility_admin(s.id,p_facility_id) AND NOT EXISTS(SELECT 1 FROM permissions p WHERE bvoa_staff_permission(s.id,p_facility_id,p.id) AND NOT bvoa_staff_permission(actor,p_facility_id,p.id)))) ORDER BY lower(s.email)),'[]'::jsonb)
 INTO visible_staff FROM jsonb_array_elements(result->'staff') item JOIN staff_users s ON lower(s.email)=lower(item->>'email');
 RETURN jsonb_set(jsonb_set(result,'{roles}',visible_roles),'{staff}',visible_staff) || jsonb_build_object('delegablePermissions',COALESCE((SELECT jsonb_agg(code ORDER BY code) FROM permissions WHERE bvoa_staff_permission(actor,p_facility_id,id)),'[]'::jsonb),'canAssignAdmin',bvoa_is_facility_admin(actor,p_facility_id));
END $$;

REVOKE EXECUTE ON FUNCTION create_staff_member(bigint,text,text[]), update_facility_staff_access(bigint,text,text[],jsonb), update_facility_staff_roles(bigint,text,text[]), remove_staff_from_facility(bigint,text), create_role(bigint,text,text,text,text[]), update_role_permissions(bigint,text,text[]), update_role_details(bigint,text,text,text), delete_role(bigint,text), get_staff_management(bigint) FROM PUBLIC;
DO $$
DECLARE f record;
BEGIN
 FOR f IN SELECT p.oid::regprocedure AS signature FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND (p.proname LIKE 'bvoa\_delegate\_%' ESCAPE '\' OR p.proname IN ('bvoa_delegation_lock','bvoa_is_facility_admin','bvoa_staff_permission','bvoa_guard_target','bvoa_guard_grants','bvoa_guard_last_admin','bvoa_has_usable_admin','bvoa_guard_admin_continuity','bvoa_delegation_role_ids','bvoa_localize_role')) LOOP
   EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC',f.signature);
   IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM anon',f.signature); END IF;
   IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM authenticated',f.signature); END IF;
 END LOOP;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN
   REVOKE EXECUTE ON FUNCTION create_staff_member(bigint,text,text[]), update_facility_staff_access(bigint,text,text[],jsonb), update_facility_staff_roles(bigint,text,text[]), remove_staff_from_facility(bigint,text), create_role(bigint,text,text,text,text[]), update_role_permissions(bigint,text,text[]), update_role_details(bigint,text,text,text), delete_role(bigint,text), get_staff_management(bigint) FROM anon;
 END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
   GRANT EXECUTE ON FUNCTION create_staff_member(bigint,text,text[]), update_facility_staff_access(bigint,text,text[],jsonb), update_facility_staff_roles(bigint,text,text[]), remove_staff_from_facility(bigint,text), create_role(bigint,text,text,text,text[]), update_role_permissions(bigint,text,text[]), update_role_details(bigint,text,text,text), delete_role(bigint,text), get_staff_management(bigint) TO authenticated;
 END IF;
END $$;
NOTIFY pgrst,'reload schema';
