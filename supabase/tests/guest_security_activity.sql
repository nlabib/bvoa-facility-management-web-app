BEGIN;
INSERT INTO facility (id, name) VALUES (94001, 'Security test'), (94002, 'Other security test');
INSERT INTO staff_users (id, email, enabled) VALUES (94001, 'security-test@example.test', true), (94002, 'disabled-test@example.test', false);
INSERT INTO roles (id, code, display_name, enabled) VALUES (94001, 'SECURITY_TEST', 'Security test', true);
INSERT INTO permissions (code) VALUES ('GUEST_READ'), ('GUEST_CREATE'), ('GUEST_UPDATE'), ('RESERVATION_READ'), ('ACTIVITY_CREATE'), ('STORAGE_BIN_MANAGE'), ('FACILITY_CONFIGURE'), ('STAFF_ROLE_MANAGE') ON CONFLICT (code) DO NOTHING;
INSERT INTO role_permissions (role_id, permission_id) SELECT 94001, id FROM permissions WHERE code IN ('GUEST_READ', 'GUEST_CREATE', 'GUEST_UPDATE', 'RESERVATION_READ', 'ACTIVITY_CREATE', 'STORAGE_BIN_MANAGE', 'FACILITY_CONFIGURE', 'STAFF_ROLE_MANAGE');
INSERT INTO facility_staff_roles (staff_user_id, facility_id, role_id) VALUES (94001, 94001, 94001);
SELECT set_config('request.jwt.claims', '{"email":"security-test@example.test"}', true);
DO $$
DECLARE g jsonb; dup jsonb; updated jsonb; term text; failed boolean; call_text text; result jsonb; other_bin bigint;
BEGIN
    g := create_guest(94001, '{"firstName":"NameOnly","lastName":""}');
    IF g->>'name' IS DISTINCT FROM 'NameOnly' THEN RAISE EXCEPTION 'Name-only guest creation failed'; END IF;
    INSERT INTO storage_bin (facility_id, bin_number, linens_fresh) VALUES (94002, 1, false) RETURNING id INTO other_bin;
    failed := false;
    BEGIN PERFORM mark_storage_bin_clean(94001, other_bin); EXCEPTION WHEN SQLSTATE 'P0001' THEN failed := true; END;
    IF NOT failed OR (SELECT linens_fresh FROM storage_bin WHERE id=other_bin) THEN RAISE EXCEPTION 'Another facility bin was modified'; END IF;
    g := create_guest(94001, '{"firstName":"Morgan","lastName":"Smith"}');
    updated := update_guest(94001, (g->>'id')::bigint, '{"firstName":"Morgan","preferredName":"MJ","middleNames":"Jordan","lastName":"Smith","dateOfBirth":"1990-01-02","gender":"Non-binary","disabilityAffectsMovement":true,"mobilityDisabilityDetails":"Uses a cane","profilePhotoUrl":"https://example.org/morgan.jpg"}');
    IF updated->>'name' IS DISTINCT FROM 'Morgan Jordan Smith' OR updated->>'mobilityDisabilityDetails' IS DISTINCT FROM 'Uses a cane' THEN RAISE EXCEPTION 'Profile update failed: %', updated; END IF;
    FOREACH term IN ARRAY ARRAY['Morgan','MJ','Jordan','Smith','Morgan Smith','MJ Smith','MJ Morgan Jordan Smith','Smith Jordan Morgan MJ'] LOOP
        result := search_guests(94001, term);
        IF NOT (result->'content' @> jsonb_build_array(jsonb_build_object('id', (g->>'id')::bigint))) THEN RAISE EXCEPTION 'Search failed for %: %', term, result; END IF;
    END LOOP;
    updated := update_guest(94001, (g->>'id')::bigint, '{"name":"Morgan Jordan Smith","firstName":"Morgan","middleNames":"Jordan","lastName":"Jones"}');
    IF updated->>'name' IS DISTINCT FROM 'Morgan Jordan Jones' THEN RAISE EXCEPTION 'Last-name update failed'; END IF;
    g := create_guest(94001, '{"firstName":"Casey","lastName":"Guest"}');
    dup := create_guest(94001, '{"firstName":"Casey","lastName":"Guest"}');
    IF NOT (list_potential_duplicates(94001, (g->>'id')::bigint) @> jsonb_build_array(jsonb_build_object('id', (dup->>'id')::bigint))) THEN RAISE EXCEPTION 'Duplicate lookup without birth date failed'; END IF;
    INSERT INTO activities (guest_id, facility_id, activity_type, recorded_at) VALUES
      ((g->>'id')::bigint, 94001, 'Shower', '2026-01-02 17:00:00+00'),
      ((g->>'id')::bigint, 94001, 'Laundry', '2026-01-02 18:00:00+00'),
      ((g->>'id')::bigint, 94002, 'Movie', '2026-01-02 19:00:00+00');
    result := list_guest_activities(94001, (g->>'id')::bigint);
    IF jsonb_array_length(result) <> 2 OR result#>>'{0,activityType}' IS DISTINCT FROM 'Laundry' OR result#>>'{1,activityType}' IS DISTINCT FROM 'Shower' THEN RAISE EXCEPTION 'Guest activity ordering or facility scope incorrect: %', result; END IF;
    result := list_activities_on(94001, DATE '2026-01-02');
    IF jsonb_array_length(result) <> 2 OR list_activities_on(94001, DATE '2026-01-01') <> '[]'::jsonb THEN RAISE EXCEPTION 'Facility attendance date filter incorrect'; END IF;
    failed := false;
    BEGIN PERFORM record_activity(94001, (g->>'id')::bigint, 'Shower', bvoa_current_service_date() + 1); EXCEPTION WHEN SQLSTATE 'P0001' THEN failed := true; END;
    IF NOT failed THEN RAISE EXCEPTION 'Future attendance was accepted'; END IF;
    failed := false;
    BEGIN PERFORM list_guest_activities(94001, -1); EXCEPTION WHEN SQLSTATE 'P0001' THEN failed := true; END;
    IF NOT failed THEN RAISE EXCEPTION 'Unknown guest activity lookup accepted'; END IF;
    IF current_staff_member()->>'approved' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Approved user not reported'; END IF;
    INSERT INTO facility_staff_permission_overrides (staff_user_id, facility_id, permission_id, granted)
    SELECT 94001, 94001, id, false FROM permissions WHERE code='GUEST_READ';
    failed := false;
    BEGIN PERFORM list_guests(94001); EXCEPTION WHEN insufficient_privilege THEN failed := true; END;
    IF NOT failed THEN RAISE EXCEPTION 'Explicit deny did not override role'; END IF;
    DELETE FROM facility_staff_permission_overrides WHERE staff_user_id=94001 AND facility_id=94001;
    FOREACH call_text IN ARRAY ARRAY[
      'SELECT list_guests(94002)',
      'SELECT list_reservations(94002, CURRENT_DATE)',
      'SELECT list_storage_bin_inventory(94002)',
      'SELECT list_activities_on(94002, CURRENT_DATE)',
      'SELECT get_facility_configuration(94002)',
      'SELECT get_staff_management(94002)',
      'SELECT list_suspension_rule_options(94002)'
    ] LOOP
        failed := false;
        BEGIN EXECUTE call_text; EXCEPTION WHEN insufficient_privilege THEN failed := true; END;
        IF NOT failed THEN RAISE EXCEPTION 'Cross-facility access accepted: %', call_text; END IF;
    END LOOP;
    PERFORM set_config('request.jwt.claims', '{"email":"new-signup@example.test"}', true);
    result := current_staff_member();
    IF result->>'approved' IS DISTINCT FROM 'false' OR NOT EXISTS (SELECT 1 FROM staff_users WHERE email='new-signup@example.test') THEN RAISE EXCEPTION 'New user approval state incorrect'; END IF;
    failed := false;
    BEGIN PERFORM list_guests(94001); EXCEPTION WHEN insufficient_privilege THEN failed := true; END;
    IF NOT failed THEN RAISE EXCEPTION 'Unapproved account had access'; END IF;
    PERFORM set_config('request.jwt.claims', '{"email":"disabled-test@example.test"}', true);
    failed := false;
    BEGIN PERFORM current_staff_member(); EXCEPTION WHEN SQLSTATE 'P0001' THEN failed := true; END;
    IF NOT failed THEN RAISE EXCEPTION 'Disabled account accepted'; END IF;
    PERFORM set_config('request.jwt.claims', '{}', true);
    failed := false;
    BEGIN PERFORM list_guests(94001); EXCEPTION WHEN SQLSTATE 'P0001' THEN failed := true; END;
    IF NOT failed THEN RAISE EXCEPTION 'Anonymous request accepted'; END IF;
END;
$$;
ROLLBACK;
