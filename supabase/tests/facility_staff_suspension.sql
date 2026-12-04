BEGIN;
INSERT INTO facility (id, name) VALUES (96001,'Parity A'), (96002,'Parity B');
INSERT INTO staff_users (id,email,enabled) VALUES (96001,'parity-admin@example.test',true), (96002,'parity-worker@example.test',true), (96003,'parity-existing@example.test',true);
INSERT INTO roles (code,display_name,enabled) VALUES ('ADMIN','Administrator',true) ON CONFLICT (code) DO UPDATE SET enabled=true;
INSERT INTO roles (id,code,display_name,enabled) VALUES (96001,'PARITY_WORKER','Parity Worker',true), (96002,'PARITY_OTHER','Parity Other',true);
INSERT INTO permissions (code) VALUES ('GUEST_READ'),('GUEST_UPDATE'),('ACTIVITY_CREATE'),('FACILITY_CONFIGURE'),('STAFF_ROLE_MANAGE'),('STORAGE_BIN_MANAGE') ON CONFLICT (code) DO NOTHING;
INSERT INTO role_permissions (role_id,permission_id) SELECT r.id,p.id FROM roles r CROSS JOIN permissions p WHERE r.code='ADMIN' AND p.code IN ('GUEST_READ','GUEST_UPDATE','ACTIVITY_CREATE','FACILITY_CONFIGURE','STAFF_ROLE_MANAGE','STORAGE_BIN_MANAGE') ON CONFLICT (role_id,permission_id) DO NOTHING;
INSERT INTO role_permissions (role_id,permission_id) SELECT 96001,id FROM permissions WHERE code='GUEST_READ';
INSERT INTO facility_staff_roles (staff_user_id,facility_id,role_id) SELECT 96001,96001,id FROM roles WHERE code='ADMIN';
INSERT INTO facility_staff_roles (staff_user_id,facility_id,role_id) VALUES (96002,96001,96001), (96002,96002,96001);
INSERT INTO guests (id,name,first_name,last_name) VALUES (96001,'Parity Guest','Parity','Guest');
SELECT set_config('request.jwt.claims','{"email":"parity-admin@example.test"}',true);

DO $$
DECLARE f jsonb; room_a jsonb; room_b jsonb; act jsonb; inventory jsonb; s jsonb; failed boolean; detail text; today date := (now() AT TIME ZONE 'America/New_York')::date;
BEGIN
  f := create_facility('  New Shelter  ', '  1 Main St  ');
  IF f->>'name' IS DISTINCT FROM 'New Shelter' OR f->>'address' IS DISTINCT FROM '1 Main St' OR (f->>'capacity')::integer <> 0
    OR NOT EXISTS (SELECT 1 FROM facility_staff_roles fsr JOIN roles r ON r.id=fsr.role_id WHERE fsr.staff_user_id=96001 AND fsr.facility_id=(f->>'id')::bigint AND r.code='ADMIN') THEN
    RAISE EXCEPTION 'Facility creation or administrator grant failed: %',f;
  END IF;
  room_a := create_room((f->>'id')::bigint,'A','Female',12);
  room_b := create_room((f->>'id')::bigint,'B',NULL,8);
  PERFORM update_room((f->>'id')::bigint,(room_a->>'id')::bigint,'A','All',15);
  IF (get_facility((f->>'id')::bigint)->>'capacity')::integer <> 23 OR jsonb_array_length(get_facility((f->>'id')::bigint)->'rooms') <> 2 THEN RAISE EXCEPTION 'Room capacity aggregate incorrect'; END IF;
  failed := false;
  BEGIN PERFORM create_room((f->>'id')::bigint,' a ',NULL,10); EXCEPTION WHEN unique_violation THEN failed:=true; END;
  IF NOT failed THEN RAISE EXCEPTION 'Duplicate room creation accepted'; END IF;
  failed := false;
  BEGIN PERFORM update_room((f->>'id')::bigint,(room_b->>'id')::bigint,' a ',NULL,10); EXCEPTION WHEN unique_violation THEN failed:=true; END;
  IF NOT failed THEN RAISE EXCEPTION 'Duplicate room rename accepted'; END IF;
  PERFORM create_room(96001,'A',NULL,2);
  PERFORM set_config('request.jwt.claims','{"email":"parity-worker@example.test"}',true);
  failed:=false;
  BEGIN PERFORM create_facility('Unauthorized',NULL); EXCEPTION WHEN insufficient_privilege THEN failed:=true; END;
  IF NOT failed THEN RAISE EXCEPTION 'Non-administrator created a facility'; END IF;
  PERFORM list_guests(96002);
  PERFORM set_config('request.jwt.claims','{"email":"parity-admin@example.test"}',true);
  INSERT INTO facility_staff_permission_overrides (staff_user_id,facility_id,permission_id,granted)
    SELECT 96002,96001,id,true FROM permissions WHERE code='FACILITY_CONFIGURE';
  PERFORM set_config('request.jwt.claims','{"email":"parity-worker@example.test"}',true);
  PERFORM create_room(96001,'Worker Room',NULL,7);
  PERFORM update_facility_configuration(96001,'{"name":"Worker Updated Facility","suspensionRules":[]}');
  IF NOT EXISTS (SELECT 1 FROM room WHERE facility_id=96001 AND name='Worker Room' AND capacity=7)
     OR NOT EXISTS (SELECT 1 FROM facility WHERE id=96001 AND name='Worker Updated Facility') THEN RAISE EXCEPTION 'Worker configure grant did not permit facility changes'; END IF;
  PERFORM set_config('request.jwt.claims','{"email":"parity-admin@example.test"}',true);

  -- Existing accounts can be approved; changing and removing roles must not
  -- disturb the second facility, and removal must clear direct overrides.
  PERFORM create_staff_member(96001,'parity-existing@example.test',ARRAY['PARITY_WORKER']);
  IF NOT EXISTS (SELECT 1 FROM facility_staff_roles WHERE staff_user_id=96003 AND facility_id=96001 AND role_id=96001) THEN RAISE EXCEPTION 'Existing account was not approved'; END IF;
  PERFORM update_facility_staff_access(96001,'parity-worker@example.test',ARRAY['PARITY_OTHER'],'{"GUEST_READ":true}'::jsonb);
  IF NOT EXISTS (SELECT 1 FROM facility_staff_roles WHERE staff_user_id=96002 AND facility_id=96001 AND role_id=96002)
     OR NOT EXISTS (SELECT 1 FROM facility_staff_roles WHERE staff_user_id=96002 AND facility_id=96002 AND role_id=96001) THEN RAISE EXCEPTION 'Role reassignment changed another facility'; END IF;
  PERFORM remove_staff_from_facility(96001,'parity-worker@example.test');
  IF EXISTS (SELECT 1 FROM facility_staff_permission_overrides WHERE staff_user_id=96002 AND facility_id=96001)
     OR NOT EXISTS (SELECT 1 FROM facility_staff_roles WHERE staff_user_id=96002 AND facility_id=96002) THEN RAISE EXCEPTION 'Staff removal did not preserve scope and clear overrides'; END IF;

  -- An authorized user cannot remove an activity in another facility.
  INSERT INTO activities (guest_id,facility_id,activity_type,recorded_at) VALUES (96001,96002,'Other activity',now()) RETURNING jsonb_build_object('id',id) INTO act;
  failed:=false;
  BEGIN PERFORM remove_activity(96001,(act->>'id')::bigint); EXCEPTION WHEN SQLSTATE 'P0001' THEN GET STACKED DIAGNOSTICS detail = PG_EXCEPTION_DETAIL; failed:=detail='status=404'; END;
  IF NOT failed OR NOT EXISTS (SELECT 1 FROM activities WHERE id=(act->>'id')::bigint) THEN RAISE EXCEPTION 'Cross-facility activity removal succeeded'; END IF;

  INSERT INTO storage_bin (facility_id,bin_number,linens_fresh) VALUES (96001,4,false),(96001,2,true);
  inventory:=list_storage_bin_inventory(96001);
  IF inventory#>>'{0,binNumber}' IS DISTINCT FROM '2' OR inventory#>>'{1,binNumber}' IS DISTINCT FROM '4' OR inventory#>>'{0,available}' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Inventory order or availability incorrect: %',inventory; END IF;

  -- Return date is exclusive, future and other-facility suspensions do not
  -- appear active in this facility.
  PERFORM create_suspension(96001::bigint,96001::bigint,'Expired'::text,3,today-3,NULL::text,0,0,false);
  PERFORM create_suspension(96001::bigint,96001::bigint,'Future'::text,3,today+1,NULL::text,0,0,false);
  INSERT INTO guest_suspensions (guest_id,facility_id,reason,starts_on,returns_on,created_by) VALUES (96001,96002,'Other facility',today,today+30,'test');
  IF list_active_suspensions(96001,ARRAY[96001::bigint]) <> '[]'::jsonb THEN RAISE EXCEPTION 'Expired, future, or other-facility suspension was active'; END IF;
  s:=create_suspension(96001::bigint,96001::bigint,'Active'::text,3,today,NULL::text,0,0,false);
  IF s->>'returnsOn' IS DISTINCT FROM (today+3)::text OR jsonb_array_length(list_active_suspensions(96001,ARRAY[96001::bigint])) <> 1 THEN RAISE EXCEPTION 'Active suspension return date incorrect'; END IF;
  failed:=false;
  BEGIN PERFORM create_suspension(96001::bigint,96001::bigint,'Invalid'::text,0,NULL::date,NULL::text,0,0,false); EXCEPTION WHEN SQLSTATE 'P0001' THEN failed:=true; END;
  IF NOT failed THEN RAISE EXCEPTION 'Zero suspension duration accepted'; END IF;
  failed:=false;
  BEGIN PERFORM create_suspension(96001::bigint,96001::bigint,'Invalid'::text,3,today+730,NULL::text,0,0,false); EXCEPTION WHEN SQLSTATE 'P0001' THEN failed:=true; END;
  IF NOT failed THEN RAISE EXCEPTION 'Distant suspension start accepted'; END IF;
  failed:=false;
  BEGIN PERFORM create_suspension(96001::bigint,-1::bigint,'Invalid'::text,3,NULL::date,NULL::text,0,0,false); EXCEPTION WHEN SQLSTATE 'P0001' THEN GET STACKED DIAGNOSTICS detail = PG_EXCEPTION_DETAIL; failed:=detail='status=404'; END;
  IF NOT failed THEN RAISE EXCEPTION 'Unknown suspended guest accepted'; END IF;
END;
$$;
ROLLBACK;
