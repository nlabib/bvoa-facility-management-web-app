BEGIN;
INSERT INTO facility (id, name) VALUES (98531, 'Suspended quick view'), (98532, 'Other facility');
INSERT INTO staff_users (id, email, enabled) VALUES
    (98531, 'suspended-view@example.test', true),
    (98532, 'suspended-view-noread@example.test', true);
INSERT INTO roles (id, code, display_name, enabled) VALUES
    (98531, 'SUSPENDED_VIEW_TEST', 'Suspended view test', true),
    (98532, 'SUSPENDED_VIEW_NOREAD', 'Suspended view no read', true);
INSERT INTO permissions (code) VALUES ('GUEST_CREATE'), ('GUEST_READ'), ('GUEST_UPDATE')
    ON CONFLICT (code) DO NOTHING;
INSERT INTO role_permissions (role_id, permission_id)
    SELECT 98531, id FROM permissions WHERE code IN ('GUEST_CREATE', 'GUEST_READ', 'GUEST_UPDATE');
INSERT INTO role_permissions (role_id, permission_id)
    SELECT 98532, id FROM permissions WHERE code = 'GUEST_CREATE';
INSERT INTO facility_staff_roles (staff_user_id, facility_id, role_id) VALUES
    (98531, 98531, 98531), (98531, 98532, 98531), (98532, 98531, 98532);
SELECT set_config('request.jwt.claims', '{"email":"suspended-view@example.test"}', true);

DO $$
DECLARE
    v_today date := (now() AT TIME ZONE 'America/New_York')::date;
    v_timed bigint;
    v_indefinite bigint;
    v_lifted bigint;
    v_expired bigint;
    v_future bigint;
    v_overlap bigint;
    v_other bigint;
    v_lifted_suspension bigint;
    v_result jsonb;
BEGIN
    v_timed := (create_guest(98531, '{"firstName":"Timed","lastName":"Guest"}')->>'id')::bigint;
    v_indefinite := (create_guest(98531, '{"firstName":"Forever","lastName":"Guest"}')->>'id')::bigint;
    v_lifted := (create_guest(98531, '{"firstName":"Lifted","lastName":"Guest"}')->>'id')::bigint;
    v_expired := (create_guest(98531, '{"firstName":"Expired","lastName":"Guest"}')->>'id')::bigint;
    v_future := (create_guest(98531, '{"firstName":"Future","lastName":"Guest"}')->>'id')::bigint;
    v_overlap := (create_guest(98531, '{"firstName":"Overlap","lastName":"Guest"}')->>'id')::bigint;
    v_other := (create_guest(98531, '{"firstName":"Elsewhere","lastName":"Guest"}')->>'id')::bigint;

    PERFORM create_suspension(98531::bigint, v_timed, 'Fighting'::text, 3, v_today, NULL::text, 0, 0, false);
    PERFORM create_suspension(98531::bigint, v_indefinite, 'Theft'::text, 0, v_today, NULL::text, 0, 0, true);
    v_lifted_suspension := (create_suspension(98531::bigint, v_lifted, 'Lifted'::text, 5, v_today, NULL::text, 0, 0, false)->>'id')::bigint;
    PERFORM lift_suspension(98531, v_lifted_suspension);
    PERFORM create_suspension(98531::bigint, v_expired, 'Expired'::text, 1, v_today - 1, NULL::text, 0, 0, false);
    PERFORM create_suspension(98531::bigint, v_future, 'Future'::text, 3, v_today + 1, NULL::text, 0, 0, false);
    PERFORM create_suspension(98531::bigint, v_overlap, 'Short'::text, 2, v_today, NULL::text, 0, 0, false);
    PERFORM create_suspension(98531::bigint, v_overlap, 'Long'::text, 10, v_today - 1, NULL::text, 0, 0, false);
    PERFORM create_suspension(98532::bigint, v_other, 'Other facility'::text, 3, v_today, NULL::text, 0, 0, false);

    v_result := list_suspended_guests(98531);
    IF jsonb_array_length(v_result) <> 3 THEN
        RAISE EXCEPTION 'Expected 3 suspended guests, got %', v_result;
    END IF;
    -- Soonest return first, indefinite last.
    IF (v_result->0->'guest'->>'id')::bigint <> v_timed
        OR v_result->0->>'reason' <> 'Fighting'
        OR v_result->0->>'returnsOn' <> (v_today + 3)::text
        OR v_result->0->>'startsOn' <> v_today::text THEN
        RAISE EXCEPTION 'Unexpected first entry: %', v_result->0;
    END IF;
    IF (v_result->1->'guest'->>'id')::bigint <> v_overlap OR v_result->1->>'reason' <> 'Long' THEN
        RAISE EXCEPTION 'Overlapping suspensions should show the one ending last once: %', v_result;
    END IF;
    IF (v_result->2->'guest'->>'id')::bigint <> v_indefinite
        OR v_result->2->'returnsOn' <> 'null'::jsonb THEN
        RAISE EXCEPTION 'Indefinite suspension should be listed last with no return date: %', v_result->2;
    END IF;
    IF v_result->0->'guest'->>'firstName' <> 'Timed' THEN
        RAISE EXCEPTION 'Guest details missing: %', v_result->0;
    END IF;
END;
$$;

-- Staff without GUEST_READ at the facility are refused.
SELECT set_config('request.jwt.claims', '{"email":"suspended-view-noread@example.test"}', true);
DO $$
BEGIN
    BEGIN
        PERFORM list_suspended_guests(98531);
    EXCEPTION WHEN OTHERS THEN
        RETURN;
    END;
    RAISE EXCEPTION 'list_suspended_guests should require GUEST_READ';
END;
$$;
ROLLBACK;
