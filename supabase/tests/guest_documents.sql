BEGIN;
INSERT INTO facility (id, name) VALUES (98581, 'Documents'), (98582, 'Other');
INSERT INTO staff_users (id, email, enabled) VALUES
    (98581, 'documents@example.test', true),
    (98582, 'documents-reader@example.test', true);
INSERT INTO roles (id, code, display_name, enabled) VALUES
    (98581, 'DOCUMENTS_EDIT', 'Documents edit', true), (98582, 'DOCUMENTS_READ', 'Documents read', true);
INSERT INTO permissions (code) VALUES ('GUEST_CREATE'), ('GUEST_READ'), ('GUEST_UPDATE') ON CONFLICT (code) DO NOTHING;
INSERT INTO role_permissions (role_id, permission_id)
    SELECT 98581, id FROM permissions WHERE code IN ('GUEST_CREATE', 'GUEST_READ', 'GUEST_UPDATE');
INSERT INTO role_permissions (role_id, permission_id)
    SELECT 98582, id FROM permissions WHERE code = 'GUEST_READ';
INSERT INTO facility_staff_roles (staff_user_id, facility_id, role_id) VALUES
    (98581, 98581, 98581), (98582, 98581, 98582);
SELECT set_config('request.jwt.claims', '{"email":"documents@example.test"}', true);

CREATE TEMP TABLE doc_test (guest_id bigint, doc_id bigint);
GRANT ALL ON doc_test TO PUBLIC;

DO $$
DECLARE
    v_guest bigint;
    v_result jsonb;
    v_failed text;
BEGIN
    v_guest := (create_guest(98581, '{"firstName":"Doc","lastName":"Guest"}')->>'id')::bigint;

    v_result := save_guest_document(98581, v_guest, 'rules_agreement', format('98581/%s/rules_agreement/a.pdf', v_guest), 'rules.pdf', 'application/pdf', 1200);
    IF v_result->'replacedPath' <> 'null'::jsonb OR v_result->'document'->>'kind' <> 'RULES_AGREEMENT'
        OR v_result->'document'->>'uploadedBy' <> 'documents@example.test' THEN
        RAISE EXCEPTION 'Unexpected first save: %', v_result;
    END IF;

    -- Uploading again replaces the file and reports the old path for deletion.
    v_result := save_guest_document(98581, v_guest, 'RULES_AGREEMENT', format('98581/%s/rules_agreement/b.jpg', v_guest), 'scan.jpg', 'image/jpeg', 3400);
    IF v_result->>'replacedPath' <> format('98581/%s/rules_agreement/a.pdf', v_guest)
        OR (SELECT count(*) FROM guest_documents WHERE guest_id = v_guest) <> 1 THEN
        RAISE EXCEPTION 'Replacing did not work: %', v_result;
    END IF;

    PERFORM save_guest_document(98581, v_guest, 'PHOTO', format('98581/%s/photo/p.png', v_guest), 'me.png', 'image/png', 900);
    IF jsonb_array_length(list_guest_documents(98581, v_guest)) <> 2 THEN
        RAISE EXCEPTION 'Expected two documents';
    END IF;
    IF list_rules_agreement_status(98581, ARRAY[v_guest, 1]) <> jsonb_build_array(v_guest) THEN
        RAISE EXCEPTION 'Rules agreement status wrong';
    END IF;

    -- Rejected inputs.
    FOR v_failed IN SELECT unnest(ARRAY[
        format('98582/%s/photo/x.png', v_guest),     -- another facility's folder
        format('98581/%s/rules_agreement/x.png', v_guest), -- wrong kind folder
        format('98581/%s/photo/sub/x.png', v_guest), -- nested folder
        format('98581/%s/photo/', v_guest)           -- no file name
    ]) LOOP
        BEGIN
            PERFORM save_guest_document(98581, v_guest, 'PHOTO', v_failed, 'x.png', 'image/png', 10);
            RAISE EXCEPTION 'Accepted bad path %', v_failed;
        EXCEPTION WHEN OTHERS THEN
            IF SQLERRM LIKE 'Accepted bad path%' THEN RAISE; END IF;
        END;
    END LOOP;
    BEGIN
        PERFORM save_guest_document(98581, v_guest, 'PHOTO', format('98581/%s/photo/x.pdf', v_guest), 'x.pdf', 'application/pdf', 10);
        RAISE EXCEPTION 'Accepted a PDF photo';
    EXCEPTION WHEN OTHERS THEN
        IF SQLERRM NOT LIKE 'Photos must be%' THEN RAISE; END IF;
    END;
    BEGIN
        PERFORM save_guest_document(98581, v_guest, 'PHOTO', format('98581/%s/photo/x.png', v_guest), 'x.png', 'image/png', 20000000);
        RAISE EXCEPTION 'Accepted a 20 MB file';
    EXCEPTION WHEN OTHERS THEN
        IF SQLERRM NOT LIKE 'Files must be%' THEN RAISE; END IF;
    END;

    -- Storage policy helper.
    IF NOT guest_document_storage_allowed(format('98581/%s/photo/p.png', v_guest), true)
        OR guest_document_storage_allowed(format('98582/%s/photo/p.png', v_guest), false)
        OR guest_document_storage_allowed('98581/1/other/p.png', false)
        OR guest_document_storage_allowed('../98581/1/photo/p.png', false)
        OR guest_document_storage_allowed('98581/1/photo', false) THEN
        RAISE EXCEPTION 'Storage policy helper is wrong for the editor';
    END IF;

    INSERT INTO doc_test VALUES (v_guest, (SELECT id FROM guest_documents WHERE guest_id = v_guest AND kind = 'PHOTO'));
END;
$$;

-- A read-only staff member can view but not change documents.
SELECT set_config('request.jwt.claims', '{"email":"documents-reader@example.test"}', true);
DO $$
DECLARE
    v_guest bigint := (SELECT guest_id FROM doc_test);
BEGIN
    IF jsonb_array_length(list_guest_documents(98581, v_guest)) <> 2 THEN
        RAISE EXCEPTION 'Reader should see documents';
    END IF;
    IF NOT guest_document_storage_allowed(format('98581/%s/photo/p.png', v_guest), false)
        OR guest_document_storage_allowed(format('98581/%s/photo/p.png', v_guest), true) THEN
        RAISE EXCEPTION 'Reader storage access is wrong';
    END IF;
    BEGIN
        PERFORM delete_guest_document(98581, (SELECT doc_id FROM doc_test));
        RAISE EXCEPTION 'Reader deleted a document';
    EXCEPTION WHEN OTHERS THEN
        IF SQLERRM = 'Reader deleted a document' THEN RAISE; END IF;
    END;
END;
$$;

SELECT set_config('request.jwt.claims', '{"email":"documents@example.test"}', true);
DO $$
DECLARE
    v_result jsonb := delete_guest_document(98581, (SELECT doc_id FROM doc_test));
BEGIN
    IF v_result->>'deletedPath' NOT LIKE '98581/%/photo/p.png'
        OR EXISTS (SELECT 1 FROM guest_documents WHERE id = (SELECT doc_id FROM doc_test)) THEN
        RAISE EXCEPTION 'Delete failed: %', v_result;
    END IF;
END;
$$;
ROLLBACK;
