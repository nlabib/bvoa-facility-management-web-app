-- Guest documents (issues #74 and #103): a guest photo and the signed rules
-- agreement, uploaded to a private Supabase Storage bucket. One current file
-- of each kind per guest per facility; uploading again replaces it.
--
-- Files live at guest-documents/<facility id>/<guest id>/<kind>/<random>.<ext>.
-- Storage policies let a signed-in staff member read files for guests at
-- facilities where they hold GUEST_READ, and upload or delete them where they
-- hold GUEST_UPDATE. The table below is the record of which file is current;
-- clients only change it through the functions in this migration.
CREATE TABLE IF NOT EXISTS guest_documents (
    id BIGSERIAL PRIMARY KEY,
    facility_id BIGINT NOT NULL REFERENCES facility(id) ON DELETE CASCADE,
    guest_id BIGINT NOT NULL REFERENCES guests(id) ON DELETE CASCADE,
    kind VARCHAR(30) NOT NULL CHECK (kind IN ('PHOTO', 'RULES_AGREEMENT')),
    storage_path TEXT NOT NULL UNIQUE,
    file_name VARCHAR(255) NOT NULL,
    content_type VARCHAR(100) NOT NULL,
    size_bytes BIGINT NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 10485760),
    uploaded_by_staff_user_id BIGINT NOT NULL REFERENCES staff_users(id),
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_guest_document_kind ON guest_documents (facility_id, guest_id, kind);
ALTER TABLE guest_documents ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION bvoa_guest_document_json(d guest_documents)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT jsonb_build_object(
        'id', d.id,
        'guestId', d.guest_id,
        'kind', d.kind,
        'storagePath', d.storage_path,
        'fileName', d.file_name,
        'contentType', d.content_type,
        'sizeBytes', d.size_bytes,
        'uploadedBy', (SELECT email FROM staff_users WHERE id = d.uploaded_by_staff_user_id),
        'uploadedAt', d.uploaded_at
    );
$$;

-- Used by the Storage policies: may the signed-in staff member read (or, with
-- p_write, change) the file at this path? The path's first two folders are
-- the facility and guest ids.
CREATE OR REPLACE FUNCTION guest_document_storage_allowed(p_name text, p_write boolean)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_parts text[] := string_to_array(p_name, '/');
BEGIN
    IF array_length(v_parts, 1) <> 4
        OR v_parts[1] !~ '^[0-9]{1,18}$'
        OR v_parts[2] !~ '^[0-9]{1,18}$'
        OR v_parts[3] NOT IN ('photo', 'rules_agreement') THEN
        RETURN FALSE;
    END IF;
    RETURN bvoa_has_permission(v_parts[1]::bigint, CASE WHEN p_write THEN 'GUEST_UPDATE' ELSE 'GUEST_READ' END);
END;
$$;

CREATE OR REPLACE FUNCTION list_guest_documents(p_facility_id bigint, p_guest_id bigint)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    PERFORM bvoa_require_permission(p_facility_id, 'GUEST_READ');
    RETURN COALESCE((
        SELECT jsonb_agg(bvoa_guest_document_json(d) ORDER BY d.kind)
        FROM guest_documents d
        WHERE d.facility_id = p_facility_id AND d.guest_id = p_guest_id
    ), '[]'::jsonb);
END;
$$;

-- Records a file the client has just uploaded as the guest's current document
-- of that kind. Returns the document and the path of the file it replaced, if
-- any, for the client to delete from Storage.
CREATE OR REPLACE FUNCTION save_guest_document(
    p_facility_id bigint,
    p_guest_id bigint,
    p_kind text,
    p_storage_path text,
    p_file_name text,
    p_content_type text,
    p_size_bytes bigint
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_kind text := upper(btrim(COALESCE(p_kind, '')));
    v_prefix text;
    v_old_path text;
    v_document guest_documents%ROWTYPE;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'GUEST_UPDATE');

    IF v_kind NOT IN ('PHOTO', 'RULES_AGREEMENT') THEN
        PERFORM bvoa_error(400, 'Unknown document type');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM guests WHERE id = p_guest_id AND merged_into_guest_id IS NULL) THEN
        PERFORM bvoa_error(404, 'Active guest profile not found');
    END IF;
    v_prefix := format('%s/%s/%s/', p_facility_id, p_guest_id, lower(v_kind));
    IF p_storage_path IS NULL OR left(p_storage_path, length(v_prefix)) <> v_prefix
        OR position('/' IN substr(p_storage_path, length(v_prefix) + 1)) > 0
        OR length(p_storage_path) = length(v_prefix) THEN
        PERFORM bvoa_error(400, 'The file is not stored in this guest''s folder');
    END IF;
    IF NULLIF(btrim(COALESCE(p_file_name, '')), '') IS NULL THEN
        PERFORM bvoa_error(400, 'A file name is required');
    END IF;
    IF p_size_bytes IS NULL OR p_size_bytes <= 0 OR p_size_bytes > 10485760 THEN
        PERFORM bvoa_error(400, 'Files must be smaller than 10 MB');
    END IF;
    IF NOT (
        p_content_type IN ('image/jpeg', 'image/png', 'image/webp', 'image/heic')
        OR (v_kind = 'RULES_AGREEMENT' AND p_content_type = 'application/pdf')
    ) THEN
        PERFORM bvoa_error(400, CASE WHEN v_kind = 'PHOTO'
            THEN 'Photos must be JPEG, PNG, WebP or HEIC images'
            ELSE 'The rules agreement must be a PDF or an image' END);
    END IF;

    SELECT storage_path INTO v_old_path
    FROM guest_documents
    WHERE facility_id = p_facility_id AND guest_id = p_guest_id AND kind = v_kind
    FOR UPDATE;

    INSERT INTO guest_documents (facility_id, guest_id, kind, storage_path, file_name, content_type, size_bytes, uploaded_by_staff_user_id)
    VALUES (p_facility_id, p_guest_id, v_kind, p_storage_path, left(btrim(p_file_name), 255), p_content_type, p_size_bytes, v_staff_id)
    ON CONFLICT (facility_id, guest_id, kind) DO UPDATE SET
        storage_path = EXCLUDED.storage_path,
        file_name = EXCLUDED.file_name,
        content_type = EXCLUDED.content_type,
        size_bytes = EXCLUDED.size_bytes,
        uploaded_by_staff_user_id = EXCLUDED.uploaded_by_staff_user_id,
        uploaded_at = NOW()
    RETURNING * INTO v_document;

    RETURN jsonb_build_object(
        'document', bvoa_guest_document_json(v_document),
        'replacedPath', NULLIF(v_old_path, p_storage_path)
    );
END;
$$;

-- Removes the record and returns the file path for the client to delete.
CREATE OR REPLACE FUNCTION delete_guest_document(p_facility_id bigint, p_document_id bigint)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_path text;
BEGIN
    PERFORM bvoa_require_permission(p_facility_id, 'GUEST_UPDATE');
    DELETE FROM guest_documents
    WHERE id = p_document_id AND facility_id = p_facility_id
    RETURNING storage_path INTO v_path;
    IF v_path IS NULL THEN
        PERFORM bvoa_error(404, 'Document not found');
    END IF;
    RETURN jsonb_build_object('deletedPath', v_path);
END;
$$;

-- Guest List: which listed guests have a signed rules agreement on file (#103).
CREATE OR REPLACE FUNCTION list_rules_agreement_status(p_facility_id bigint, p_guest_ids bigint[])
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    PERFORM bvoa_require_permission(p_facility_id, 'GUEST_READ');
    IF p_guest_ids IS NULL OR array_length(p_guest_ids, 1) IS NULL THEN
        RETURN '[]'::jsonb;
    END IF;
    RETURN COALESCE((
        SELECT jsonb_agg(DISTINCT d.guest_id)
        FROM guest_documents d
        WHERE d.facility_id = p_facility_id
          AND d.kind = 'RULES_AGREEMENT'
          AND d.guest_id = ANY(p_guest_ids)
    ), '[]'::jsonb);
END;
$$;

REVOKE ALL ON FUNCTION bvoa_guest_document_json(guest_documents) FROM PUBLIC;
REVOKE ALL ON FUNCTION guest_document_storage_allowed(text, boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION list_guest_documents(bigint, bigint) FROM PUBLIC;
REVOKE ALL ON FUNCTION save_guest_document(bigint, bigint, text, text, text, text, bigint) FROM PUBLIC;
REVOKE ALL ON FUNCTION delete_guest_document(bigint, bigint) FROM PUBLIC;
REVOKE ALL ON FUNCTION list_rules_agreement_status(bigint, bigint[]) FROM PUBLIC;
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        REVOKE ALL ON FUNCTION bvoa_guest_document_json(guest_documents) FROM anon;
        REVOKE ALL ON FUNCTION guest_document_storage_allowed(text, boolean) FROM anon;
        REVOKE ALL ON FUNCTION list_guest_documents(bigint, bigint) FROM anon;
        REVOKE ALL ON FUNCTION save_guest_document(bigint, bigint, text, text, text, text, bigint) FROM anon;
        REVOKE ALL ON FUNCTION delete_guest_document(bigint, bigint) FROM anon;
        REVOKE ALL ON FUNCTION list_rules_agreement_status(bigint, bigint[]) FROM anon;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        REVOKE ALL ON FUNCTION bvoa_guest_document_json(guest_documents) FROM authenticated;
        GRANT EXECUTE ON FUNCTION guest_document_storage_allowed(text, boolean) TO authenticated;
        GRANT EXECUTE ON FUNCTION list_guest_documents(bigint, bigint) TO authenticated;
        GRANT EXECUTE ON FUNCTION save_guest_document(bigint, bigint, text, text, text, text, bigint) TO authenticated;
        GRANT EXECUTE ON FUNCTION delete_guest_document(bigint, bigint) TO authenticated;
        GRANT EXECUTE ON FUNCTION list_rules_agreement_status(bigint, bigint[]) TO authenticated;
    END IF;
END;
$$;

-- The private bucket and its policies, where Supabase Storage is installed
-- (hosted projects and a full local stack; not the plain-Postgres CI job).
DO $$
BEGIN
    IF to_regclass('storage.buckets') IS NULL OR to_regclass('storage.objects') IS NULL THEN
        RAISE NOTICE 'Supabase Storage is not installed; skipping the guest-documents bucket';
        RETURN;
    END IF;

    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES ('guest-documents', 'guest-documents', false, 10485760,
            ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'])
    ON CONFLICT (id) DO UPDATE SET
        public = false,
        file_size_limit = EXCLUDED.file_size_limit,
        allowed_mime_types = EXCLUDED.allowed_mime_types;

    DROP POLICY IF EXISTS "Staff read guest documents" ON storage.objects;
    DROP POLICY IF EXISTS "Staff upload guest documents" ON storage.objects;
    DROP POLICY IF EXISTS "Staff delete guest documents" ON storage.objects;

    CREATE POLICY "Staff read guest documents" ON storage.objects
        FOR SELECT TO authenticated
        USING (bucket_id = 'guest-documents' AND public.guest_document_storage_allowed(name, false));
    CREATE POLICY "Staff upload guest documents" ON storage.objects
        FOR INSERT TO authenticated
        WITH CHECK (bucket_id = 'guest-documents' AND public.guest_document_storage_allowed(name, true));
    CREATE POLICY "Staff delete guest documents" ON storage.objects
        FOR DELETE TO authenticated
        USING (bucket_id = 'guest-documents' AND public.guest_document_storage_allowed(name, true));
END;
$$;
