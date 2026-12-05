BEGIN;
INSERT INTO facility (id,name) VALUES (98001,'Delegation A'),(98002,'Delegation B');
INSERT INTO staff_users (id,email,enabled) VALUES
 (98001,'delegation-manager@example.test',true),(98002,'delegation-peer@example.test',true),
 (98003,'delegation-higher@example.test',true),(98004,'delegation-admin@example.test',true),
 (98005,'delegation-shared@example.test',true);
INSERT INTO permissions(code) VALUES ('GUEST_READ'),('SURVEY_READ'),('STAFF_ROLE_MANAGE') ON CONFLICT(code) DO NOTHING;
-- Migration 20261204000000 already creates an ADMIN role; this test uses its own
-- (id 98004), so set the default one aside until the rollback.
UPDATE roles SET code='ADMIN_DEFAULT_SET_ASIDE' WHERE code='ADMIN';
INSERT INTO roles(id,code,display_name,enabled) VALUES
 (98001,'DELEGATION_MANAGER','Manager',true),(98002,'DELEGATION_HIGH','Higher',true),
 (98003,'DELEGATION_SHARED','Shared',true),(98004,'ADMIN','Administrator',true);
INSERT INTO role_permissions(role_id,permission_id)
 SELECT 98001,id FROM permissions WHERE code IN ('GUEST_READ','STAFF_ROLE_MANAGE');
INSERT INTO role_permissions(role_id,permission_id)
 SELECT 98002,id FROM permissions WHERE code IN ('GUEST_READ','SURVEY_READ');
INSERT INTO role_permissions(role_id,permission_id) SELECT 98003,id FROM permissions WHERE code='GUEST_READ';
INSERT INTO role_permissions(role_id,permission_id) SELECT 98004,id FROM permissions WHERE code IN ('GUEST_READ','SURVEY_READ','STAFF_ROLE_MANAGE');
INSERT INTO facility_staff_roles(staff_user_id,facility_id,role_id) VALUES
 (98001,98001,98001),(98002,98001,98003),(98003,98001,98002),(98004,98001,98004),
 (98005,98001,98003),(98005,98002,98003);
INSERT INTO facility_staff_permission_overrides(staff_user_id,facility_id,permission_id,granted)
 SELECT 98001,98001,id,false FROM permissions WHERE code='SURVEY_READ';
SELECT set_config('request.jwt.claims','{"email":"delegation-manager@example.test"}',true);

DO $$
DECLARE failed boolean; v_result jsonb; v_local_id bigint; v_local_code text;
BEGIN
 v_result:=get_staff_management(98001);
 IF NOT (v_result->'delegablePermissions' @> '["STAFF_ROLE_MANAGE","GUEST_READ"]'::jsonb)
    OR (v_result->'delegablePermissions' ? 'SURVEY_READ')
    OR NOT (v_result->'staff' @> '[{"email":"delegation-higher@example.test","canManage":false}]'::jsonb)
    OR NOT (v_result->'staff' @> '[{"email":"delegation-peer@example.test","canManage":true}]'::jsonb) THEN
   RAISE EXCEPTION 'Delegation metadata does not match effective permissions: %',v_result;
 END IF;
 failed:=false; BEGIN PERFORM create_staff_member(98001,'delegation-manager@example.test',ARRAY['ADMIN']); EXCEPTION WHEN insufficient_privilege THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'Manager assigned ADMIN to self'; END IF;
 failed:=false; BEGIN PERFORM create_staff_member(98001,'delegation-peer@example.test',ARRAY['DELEGATION_HIGH']); EXCEPTION WHEN insufficient_privilege THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'Manager granted a peer additional privileges'; END IF;
 failed:=false; BEGIN PERFORM update_facility_staff_access(98001,'delegation-manager@example.test',ARRAY['DELEGATION_MANAGER'], '{"SURVEY_READ":true}'); EXCEPTION WHEN insufficient_privilege THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'Manager granted self an override'; END IF;
 failed:=false; BEGIN PERFORM update_facility_staff_roles(98001,'delegation-manager@example.test',ARRAY['DELEGATION_MANAGER','DELEGATION_HIGH']); EXCEPTION WHEN insufficient_privilege THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'Manager assigned a role with permissions above their own'; END IF;
 -- Simulate an earlier administrator-approved assignment with an explicit deny.
 INSERT INTO facility_staff_roles(staff_user_id,facility_id,role_id) VALUES (98001,98001,98002);
 failed:=false; BEGIN PERFORM update_facility_staff_access(98001,'delegation-manager@example.test',ARRAY['DELEGATION_MANAGER','DELEGATION_HIGH'],'{}'); EXCEPTION WHEN insufficient_privilege THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'Manager removed own deny to gain access'; END IF;
 failed:=false; BEGIN PERFORM remove_staff_from_facility(98001,'delegation-higher@example.test'); EXCEPTION WHEN insufficient_privilege THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'Manager removed higher-privileged staff'; END IF;
 failed:=false; BEGIN PERFORM update_facility_staff_access(98001,'delegation-higher@example.test',ARRAY['DELEGATION_SHARED'],'{}'); EXCEPTION WHEN insufficient_privilege THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'Manager modified higher-privileged staff'; END IF;
 failed:=false; BEGIN PERFORM update_facility_staff_roles(98001,'delegation-higher@example.test',ARRAY['DELEGATION_SHARED']); EXCEPTION WHEN insufficient_privilege THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'Older role endpoint modified higher-privileged staff'; END IF;
 failed:=false; BEGIN PERFORM update_role_details(98001,'DELEGATION_HIGH','Altered',NULL); EXCEPTION WHEN insufficient_privilege THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'Manager edited the role of higher-privileged staff'; END IF;
 failed:=false; BEGIN PERFORM delete_role(98001,'DELEGATION_HIGH'); EXCEPTION WHEN insufficient_privilege THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'Manager deleted the role of higher-privileged staff'; END IF;
 failed:=false; BEGIN PERFORM create_role(98001,'EXCESSIVE','Excessive',NULL,ARRAY['SURVEY_READ']); EXCEPTION WHEN insufficient_privilege THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'Manager created an excessive role'; END IF;
 failed:=false; BEGIN PERFORM update_role_permissions(98001,'DELEGATION_SHARED',ARRAY['SURVEY_READ']); EXCEPTION WHEN insufficient_privilege THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'Manager added an excessive role permission'; END IF;

 v_result:=update_role_permissions(98001,'DELEGATION_SHARED',ARRAY['GUEST_READ','STAFF_ROLE_MANAGE']);
 v_local_code:=v_result->>'code'; SELECT id INTO v_local_id FROM roles WHERE code=v_local_code;
 IF v_local_code='DELEGATION_SHARED' OR NOT EXISTS(SELECT 1 FROM roles WHERE id=v_local_id AND owner_facility_id=98001 AND source_role_id=98003)
   OR NOT EXISTS(SELECT 1 FROM facility_staff_roles WHERE staff_user_id=98005 AND facility_id=98001 AND role_id=v_local_id)
   OR NOT EXISTS(SELECT 1 FROM facility_staff_roles WHERE staff_user_id=98005 AND facility_id=98002 AND role_id=98003)
   OR EXISTS(SELECT 1 FROM role_permissions rp JOIN permissions p ON p.id=rp.permission_id WHERE rp.role_id=98003 AND p.code='STAFF_ROLE_MANAGE') THEN
   RAISE EXCEPTION 'Shared role edit affected another facility'; END IF;
 failed:=false; BEGIN PERFORM create_staff_member(98002,'delegation-shared@example.test',ARRAY[v_local_code]); EXCEPTION WHEN insufficient_privilege THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'Manager managed staff at another facility'; END IF;
 INSERT INTO facility_staff_roles(staff_user_id,facility_id,role_id) VALUES (98001,98002,98001);
 failed:=false; BEGIN PERFORM create_staff_member(98002,'delegation-shared@example.test',ARRAY[v_local_code]); EXCEPTION WHEN SQLSTATE 'P0001' THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'Facility-local role was assignable at another facility'; END IF;
 PERFORM delete_role(98001,v_local_code);
 IF NOT EXISTS(SELECT 1 FROM facility_staff_roles WHERE facility_id=98002 AND role_id=98003) OR EXISTS(SELECT 1 FROM roles WHERE id=v_local_id) THEN RAISE EXCEPTION 'Local deletion changed shared role at other facility'; END IF;
 IF (get_staff_management(98001)->'roles') @> '[{"code":"DELEGATION_SHARED"}]'::jsonb THEN RAISE EXCEPTION 'Deleted shared role returned to facility catalog'; END IF;

 PERFORM set_config('request.jwt.claims','{"email":"delegation-admin@example.test"}',true);
 PERFORM update_facility_staff_access(98001,'delegation-higher@example.test',ARRAY['DELEGATION_HIGH'],'{}');
 failed:=false; BEGIN PERFORM remove_staff_from_facility(98001,'delegation-admin@example.test'); EXCEPTION WHEN unique_violation THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'Last administrator removed'; END IF;
 failed:=false; BEGIN PERFORM update_facility_staff_access(98001,'delegation-admin@example.test',ARRAY['ADMIN'],'{"STAFF_ROLE_MANAGE":false}'); EXCEPTION WHEN unique_violation THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'Last administrator lost staff management'; END IF;
 -- The administrator's management permission might come from a separate role.
 -- Removing that role must not strand the facility even if ADMIN stays assigned.
 DELETE FROM role_permissions rp USING permissions p WHERE rp.role_id=98004 AND p.id=rp.permission_id AND p.code='STAFF_ROLE_MANAGE';
 INSERT INTO roles(id,code,display_name,enabled,owner_facility_id) VALUES (98006,'DELEGATION_ADMIN_SUPPORT','Admin support',true,98001);
 INSERT INTO role_permissions(role_id,permission_id) SELECT 98006,id FROM permissions WHERE code='STAFF_ROLE_MANAGE';
 INSERT INTO facility_staff_roles(staff_user_id,facility_id,role_id) VALUES (98004,98001,98006);
 failed:=false; BEGIN PERFORM delete_role(98001,'DELEGATION_ADMIN_SUPPORT'); EXCEPTION WHEN unique_violation THEN failed:=true; END;
 IF NOT failed OR NOT EXISTS(SELECT 1 FROM roles WHERE id=98006) THEN RAISE EXCEPTION 'Last administrator lost management access through a role edit'; END IF;
 -- Restore ADMIN's management permission before promoting another administrator.
 INSERT INTO role_permissions(role_id,permission_id) SELECT 98004,id FROM permissions WHERE code='STAFF_ROLE_MANAGE';
 PERFORM create_staff_member(98001,'delegation-peer@example.test',ARRAY['ADMIN']);
 PERFORM remove_staff_from_facility(98001,'delegation-admin@example.test');
 IF NOT EXISTS(SELECT 1 FROM facility_staff_roles WHERE staff_user_id=98002 AND facility_id=98001 AND role_id=98004) THEN RAISE EXCEPTION 'Replacement administrator missing'; END IF;
END $$;
ROLLBACK;
