-- Guest reservation, check-in, staff, facility and room workflows.
BEGIN;
INSERT INTO facility (id, name) VALUES (93001, 'Workflow test'), (93002, 'Other workflow test');
INSERT INTO staff_users (id, email, enabled) VALUES (93001, 'workflow-test@example.test', true);
INSERT INTO roles (id, code, display_name, enabled) VALUES (93001, 'WORKFLOW_TEST_ADMIN', 'Workflow test administrator', true);
INSERT INTO permissions (code) VALUES ('GUEST_CREATE'), ('GUEST_READ'), ('GUEST_UPDATE'),
    ('ACTIVITY_CREATE'), ('RESERVATION_CREATE'), ('RESERVATION_UPDATE'), ('BIN_ASSIGN'),
    ('STAFF_ROLE_MANAGE'), ('FACILITY_CONFIGURE') ON CONFLICT (code) DO NOTHING;
INSERT INTO role_permissions (role_id, permission_id)
SELECT 93001, id FROM permissions WHERE code IN ('GUEST_CREATE', 'GUEST_READ', 'GUEST_UPDATE',
    'ACTIVITY_CREATE', 'RESERVATION_CREATE', 'RESERVATION_UPDATE', 'BIN_ASSIGN',
    'STAFF_ROLE_MANAGE', 'FACILITY_CONFIGURE');
INSERT INTO facility_staff_roles (staff_user_id, facility_id, role_id) VALUES (93001, 93001, 93001);
SELECT set_config('request.jwt.claims', '{"email":"workflow-test@example.test"}', true);

DO $$
DECLARE
    g jsonb; r jsonb; a jsonb; room_result jsonb; role_result jsonb; suspended jsonb; target_guest jsonb;
    guest_id bigint; v_reservation_id bigint; bin_id bigint; staff_id bigint;
    v_role_id bigint; v_other_role_id bigint; failed boolean;
BEGIN
    -- Reservation, check-in, bin selection and activity keep the same guest.
    g := create_guest(93001, '{"firstName":"Flow","lastName":"Guest"}');
    guest_id := (g->>'id')::bigint;
    r := create_reservation(93001, bvoa_current_service_date(), 'Flow Guest', guest_id);
    v_reservation_id := (r->>'reservationId')::bigint;
    PERFORM update_reservation_status(93001, v_reservation_id, 'CHECKED_IN');
    INSERT INTO storage_bin (facility_id, bin_number, linens_fresh) VALUES (93001, 1, true) RETURNING id INTO bin_id;
    PERFORM update_reservation_bin(93001, v_reservation_id, bin_id);
    a := record_activity(93001, guest_id, 'Dinner');
    IF NOT EXISTS (SELECT 1 FROM reservations WHERE id = v_reservation_id AND listed_guest_id = guest_id AND checked_in_guest_id = guest_id AND status = 'CHECKED_IN')
       OR NOT EXISTS (SELECT 1 FROM bin_assignments b WHERE b.reservation_id = v_reservation_id AND b.storage_bin_id = bin_id AND b.released_at IS NULL)
       OR a->>'guestId' IS DISTINCT FROM guest_id::text THEN
        RAISE EXCEPTION 'Guest, check-in, bin and activity are not linked';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM check_in_confirmations c WHERE c.reservation_id = v_reservation_id AND c.station = 'STORAGE_AREA') THEN
        RAISE EXCEPTION 'Storage-area confirmation missing';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM check_in_confirmations c WHERE c.reservation_id = v_reservation_id AND c.station = 'FRONT_ENTRANCE') THEN
        RAISE EXCEPTION 'Front-entrance confirmation missing';
    END IF;
    failed := false;
    BEGIN PERFORM update_reservation_status(93001, v_reservation_id, 'CHECKED_OUT'); EXCEPTION WHEN SQLSTATE 'P0001' THEN failed := true; END;
    IF NOT failed THEN RAISE EXCEPTION 'Obsolete checkout status accepted'; END IF;
    IF jsonb_array_length(list_guest_activities(93001, guest_id)) <> 1 THEN RAISE EXCEPTION 'Guest activity history missing'; END IF;
    PERFORM remove_activity(93001, (a->>'id')::bigint);
    IF jsonb_array_length(list_guest_activities(93001, guest_id)) <> 0 THEN RAISE EXCEPTION 'Activity was not removed'; END IF;

    -- Active suspensions prevent reservations and follow a merged profile.
    target_guest := create_guest(93001, '{"firstName":"Merge","lastName":"Target"}');
    suspended := create_suspension(93001::bigint, guest_id, 'Incident'::text, 30, bvoa_current_service_date(), NULL::text, 0, 0, false);
    failed := false;
    BEGIN PERFORM create_reservation(93001, bvoa_current_service_date(), 'Suspended Guest', guest_id); EXCEPTION WHEN unique_violation THEN failed := true; END;
    IF NOT failed THEN RAISE EXCEPTION 'Suspended guest was allowed to reserve'; END IF;
    PERFORM merge_guest(93001, guest_id, (target_guest->>'id')::bigint);
    IF NOT EXISTS (SELECT 1 FROM guest_suspensions s WHERE s.id=(suspended->>'id')::bigint AND s.guest_id=(target_guest->>'id')::bigint) THEN
        RAISE EXCEPTION 'Suspension did not follow merged guest';
    END IF;

    -- Staff role operations are global, while staff membership is scoped.
    role_result := create_role(93001, 'workflow_worker', 'Worker', NULL, ARRAY['GUEST_READ']);
    IF role_result->>'code' IS DISTINCT FROM 'WORKFLOW_WORKER' THEN RAISE EXCEPTION 'Role not normalized: %', role_result; END IF;
    SELECT id INTO v_role_id FROM roles WHERE code = 'WORKFLOW_WORKER';
    PERFORM create_staff_member(93001, ' Worker@Example.Test ', ARRAY['WORKFLOW_WORKER']);
    SELECT id INTO staff_id FROM staff_users WHERE email = 'worker@example.test';
    INSERT INTO roles (code, display_name, enabled) VALUES ('WORKFLOW_OTHER', 'Other facility role', true) RETURNING id INTO v_other_role_id;
    INSERT INTO facility_staff_roles (staff_user_id, facility_id, role_id) VALUES (staff_id, 93002, v_other_role_id);
    PERFORM update_role_permissions(93001, 'workflow_worker', ARRAY['GUEST_UPDATE']);
    role_result := update_role_details(93001, 'workflow_worker', 'Updated Worker', 'Updated');
    IF role_result->'permissions' IS DISTINCT FROM '["GUEST_UPDATE"]'::jsonb THEN RAISE EXCEPTION 'Role permissions were not preserved: %', role_result; END IF;
    PERFORM remove_staff_from_facility(93001, 'worker@example.test');
    IF EXISTS (SELECT 1 FROM facility_staff_roles f WHERE f.staff_user_id = staff_id AND f.facility_id = 93001)
       OR NOT EXISTS (SELECT 1 FROM facility_staff_roles f WHERE f.staff_user_id = staff_id AND f.facility_id = 93002) THEN
        RAISE EXCEPTION 'Removing staff changed the wrong facility';
    END IF;
    PERFORM delete_role(93001, 'workflow_worker');
    IF EXISTS (SELECT 1 FROM facility_staff_roles f WHERE f.role_id = v_role_id) THEN RAISE EXCEPTION 'Role assignments survived deletion'; END IF;
    IF NOT EXISTS (SELECT 1 FROM facility_staff_roles f WHERE f.role_id = v_other_role_id AND f.facility_id=93002) THEN RAISE EXCEPTION 'Role deletion changed another facility'; END IF;
    failed := false;
    BEGIN PERFORM update_role_permissions(93001, 'ADMIN', ARRAY['GUEST_READ']); EXCEPTION WHEN insufficient_privilege THEN failed := true; END;
    IF NOT failed THEN RAISE EXCEPTION 'ADMIN role permissions were mutable'; END IF;
    failed := false;
    BEGIN PERFORM delete_role(93001, 'ADMIN'); EXCEPTION WHEN insufficient_privilege THEN failed := true; END;
    IF NOT failed THEN RAISE EXCEPTION 'ADMIN role could be deleted'; END IF;

    -- Facility settings replace ordered rules; room capacity is validated.
    PERFORM update_facility_configuration(93001, '{"name":" Main Shelter ","address":" ","binCount":24,"dinnerCutoffTime":"18:30","suspensionRules":[{"reason":"Fighting","durationDays":30},{"reason":" Curfew ","durationDays":3}]}');
    IF NOT EXISTS (SELECT 1 FROM facility WHERE id=93001 AND name='Main Shelter' AND address IS NULL AND bin_count=24)
       OR (SELECT array_agg(reason::text ORDER BY sort_order) FROM suspension_rules WHERE facility_id=93001) IS DISTINCT FROM ARRAY['Fighting','Curfew'] THEN
        RAISE EXCEPTION 'Configuration was not saved in order';
    END IF;
    PERFORM update_facility_configuration(93001, '{"name":"Main Shelter","suspensionRules":[{"reason":"Theft","durationDays":14}]}');
    IF (SELECT array_agg(reason::text ORDER BY sort_order) FROM suspension_rules WHERE facility_id=93001) IS DISTINCT FROM ARRAY['Theft'] THEN RAISE EXCEPTION 'Rules were not replaced'; END IF;
    failed := false;
    BEGIN PERFORM update_facility_configuration(93001, '{"name":" ","binCount":-1}'); EXCEPTION WHEN SQLSTATE 'P0001' THEN failed := true; END;
    IF NOT failed THEN RAISE EXCEPTION 'Invalid configuration accepted'; END IF;
    FOR g IN SELECT value FROM jsonb_array_elements('[{"name":"Shelter","binCount":-1},{"name":"Shelter","dinnerCutoffTime":"6pm"},{"name":"Shelter","suspensionRules":[{"reason":"","durationDays":3}]},{"name":"Shelter","suspensionRules":[{"reason":"Theft","durationDays":36501}]},{"name":"Shelter","suspensionRules":[{"reason":"Theft","durationDays":3},{"reason":"theft","durationDays":5}]}]') LOOP
        failed := false;
        BEGIN PERFORM update_facility_configuration(93001, g); EXCEPTION WHEN SQLSTATE 'P0001' THEN failed := true; END;
        IF NOT failed THEN RAISE EXCEPTION 'Invalid configuration accepted: %', g; END IF;
    END LOOP;
    room_result := create_room(93001, 'A', 'Female', 12);
    PERFORM update_room(93001, (room_result->>'id')::bigint, 'A', 'All', 15);
    IF NOT EXISTS (SELECT 1 FROM room WHERE id=(room_result->>'id')::bigint AND capacity=15) THEN RAISE EXCEPTION 'Room capacity not updated'; END IF;
    failed := false;
    BEGIN PERFORM create_room(93001, 'Invalid', NULL, 0); EXCEPTION WHEN SQLSTATE 'P0001' THEN failed := true; END;
    IF NOT failed THEN RAISE EXCEPTION 'Invalid room capacity accepted'; END IF;
END;
$$;
ROLLBACK;
