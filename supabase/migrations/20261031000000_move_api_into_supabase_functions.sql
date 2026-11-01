-- The site now runs on Supabase and Vercel alone: the browser calls these
-- functions with supabase.rpc() instead of calling the Spring Boot API.
-- Each function is a direct translation of one API endpoint and performs the
-- same facility permission check first. Tables keep row-level security with
-- no policies, so data is reachable only through these functions.

-- ====================================================================
-- helpers
-- ====================================================================
-- The browser calls these functions through Supabase (supabase.rpc). Every
-- table keeps row-level security on with no policies, so signed-in users can
-- reach data only through these SECURITY DEFINER functions, each of which
-- checks the caller's facility permissions first, exactly as the Java API did.

-- Errors carry an HTTP-like status in DETAIL so the frontend can keep its
-- existing 400/403/404/409 handling: raise with bvoa_error(status, message).
CREATE OR REPLACE FUNCTION bvoa_error(p_status integer, p_message text)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION USING
        ERRCODE = CASE p_status WHEN 403 THEN '42501' WHEN 409 THEN '23505' ELSE 'P0001' END,
        MESSAGE = p_message,
        DETAIL = 'status=' || p_status;
END;
$$;

-- The signed-in Supabase user's email, lowercased; NULL when not signed in.
-- Reads the verified Supabase token's claims (what auth.jwt() returns), so it
-- also works on plain PostgreSQL in CI, where the auth schema does not exist.
CREATE OR REPLACE FUNCTION bvoa_current_email()
RETURNS text
LANGUAGE sql
STABLE
AS $$
    SELECT NULLIF(LOWER(BTRIM(
        NULLIF(current_setting('request.jwt.claims', true), '')::jsonb ->> 'email'
    )), '')
$$;

-- The caller's staff account id. The first call after sign-up creates the
-- account with no roles, so a new sign-up can do nothing until approved.
CREATE OR REPLACE FUNCTION bvoa_current_staff_id()
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_email text := bvoa_current_email();
    v_id bigint;
    v_enabled boolean;
BEGIN
    IF v_email IS NULL THEN
        PERFORM bvoa_error(401, 'Sign in required');
    END IF;
    SELECT id, enabled INTO v_id, v_enabled FROM staff_users WHERE LOWER(email) = v_email;
    IF v_id IS NULL THEN
        INSERT INTO staff_users (email, enabled) VALUES (v_email, TRUE)
        ON CONFLICT (email) DO NOTHING;
        SELECT id, enabled INTO v_id, v_enabled FROM staff_users WHERE LOWER(email) = v_email;
    END IF;
    IF NOT v_enabled THEN
        PERFORM bvoa_error(401, 'Staff account is disabled');
    END IF;
    RETURN v_id;
END;
$$;

-- Same rule as FacilityPermissionService: a direct per-user override wins;
-- otherwise any enabled role assigned at the facility that carries the code.
CREATE OR REPLACE FUNCTION bvoa_has_permission(p_facility_id bigint, p_code text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_email text := bvoa_current_email();
    v_override boolean;
BEGIN
    IF v_email IS NULL THEN
        RETURN FALSE;
    END IF;
    SELECT o.granted INTO v_override
    FROM facility_staff_permission_overrides o
    JOIN staff_users s ON s.id = o.staff_user_id
    JOIN permissions p ON p.id = o.permission_id
    WHERE LOWER(s.email) = v_email AND s.enabled AND o.facility_id = p_facility_id AND p.code = p_code;
    IF v_override IS NOT NULL THEN
        RETURN v_override;
    END IF;
    RETURN EXISTS (
        SELECT 1
        FROM facility_staff_roles fsr
        JOIN staff_users s ON s.id = fsr.staff_user_id
        JOIN roles r ON r.id = fsr.role_id AND r.enabled
        JOIN role_permissions rp ON rp.role_id = r.id
        JOIN permissions p ON p.id = rp.permission_id
        WHERE LOWER(s.email) = v_email AND s.enabled AND fsr.facility_id = p_facility_id AND p.code = p_code
    );
END;
$$;

-- Call first in every facility-scoped function. Returns the caller's staff id.
CREATE OR REPLACE FUNCTION bvoa_require_permission(p_facility_id bigint, p_code text)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint := bvoa_current_staff_id();
BEGIN
    IF NOT bvoa_has_permission(p_facility_id, p_code) THEN
        PERFORM bvoa_error(403, 'You do not have permission to do that at this facility');
    END IF;
    RETURN v_staff_id;
END;
$$;

-- GET /api/auth/me: the signed-in staff member and whether an admin approved them.
CREATE OR REPLACE FUNCTION current_staff_member()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint := bvoa_current_staff_id();
BEGIN
    RETURN jsonb_build_object(
        'email', (SELECT email FROM staff_users WHERE id = v_staff_id),
        'approved', EXISTS (SELECT 1 FROM facility_staff_roles WHERE staff_user_id = v_staff_id)
            OR EXISTS (SELECT 1 FROM facility_staff_permission_overrides WHERE staff_user_id = v_staff_id AND granted)
    );
END;
$$;

-- ====================================================================
-- reservations
-- ====================================================================
-- Helper: current service date (America/New_York; before noon = previous day)
CREATE OR REPLACE FUNCTION bvoa_current_service_date()
RETURNS date
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_eastern timestamp;
BEGIN
    v_eastern := now() AT TIME ZONE 'America/New_York';
    IF EXTRACT(HOUR FROM v_eastern) < 12 THEN
        RETURN (v_eastern)::date - 1;
    END IF;
    RETURN (v_eastern)::date;
END;
$$;

-- Helper: normalize a name (trim, collapse whitespace, lowercase)
CREATE OR REPLACE FUNCTION bvoa_normalize_name(p_name text)
RETURNS text
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT lower(regexp_replace(trim(p_name), '\s+', ' ', 'g'));
$$;

-- Helper: return NULL if value is null or blank, otherwise trimmed value
CREATE OR REPLACE FUNCTION bvoa_blank_to_null(p_value text)
RETURNS text
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT NULLIF(trim(p_value), '');
$$;

-- Helper: validate and normalize late-arrival reason
CREATE OR REPLACE FUNCTION bvoa_normalize_late_arrival_reason(p_value text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_reason text;
BEGIN
    v_reason := bvoa_blank_to_null(p_value);
    IF v_reason IS NULL THEN
        RETURN NULL;
    END IF;
    v_reason := upper(v_reason);
    IF v_reason NOT IN ('EDUCATION', 'RELIGION', 'WORK') THEN
        PERFORM bvoa_error(400, 'Late-arrival reason must be EDUCATION, RELIGION, or WORK');
    END IF;
    RETURN v_reason;
END;
$$;

-- Helper: lock a reservation row and return its fields
CREATE OR REPLACE FUNCTION bvoa_lock_reservation(
    p_facility_id bigint,
    p_reservation_id bigint,
    OUT o_id bigint,
    OUT o_request_id bigint,
    OUT o_status text,
    OUT o_listed_guest_id bigint,
    OUT o_checked_in_guest_id bigint,
    OUT o_requested_name text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    SELECT r.id, r.request_id, r.status, r.listed_guest_id, r.checked_in_guest_id, q.requested_name
    INTO o_id, o_request_id, o_status, o_listed_guest_id, o_checked_in_guest_id, o_requested_name
    FROM reservations r
    JOIN reservation_requests q ON q.id = r.request_id
    WHERE r.id = p_reservation_id AND r.facility_id = p_facility_id
    FOR UPDATE;

    IF NOT FOUND THEN
        PERFORM bvoa_error(404, 'Reservation not found');
    END IF;
END;
$$;

-- Helper: insert a check-in confirmation (idempotent per reservation+station)
CREATE OR REPLACE FUNCTION bvoa_insert_confirmation(
    p_reservation_id bigint,
    p_station text,
    p_staff_id bigint
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    INSERT INTO check_in_confirmations (reservation_id, station, confirmed_by_staff_user_id)
    VALUES (p_reservation_id, p_station, p_staff_id)
    ON CONFLICT (reservation_id, station) DO NOTHING;
END;
$$;

-- Helper: build the JSON object for a single reservation row
CREATE OR REPLACE FUNCTION bvoa_reservation_item(p_reservation_id bigint)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_result jsonb;
BEGIN
    SELECT jsonb_build_object(
        'reservationId', r.id,
        'serviceDate', r.service_date::text,
        'requestedName', CASE
            WHEN NULLIF(btrim(listed_guest.preferred_name), '') IS NOT NULL
                 AND NULLIF(btrim(listed_guest.last_name), '') IS NOT NULL
            THEN concat_ws(' ', NULLIF(btrim(listed_guest.preferred_name), ''),
                           NULLIF(btrim(listed_guest.last_name), ''))
            WHEN NULLIF(btrim(listed_guest.preferred_name), '') IS NOT NULL
            THEN btrim(listed_guest.preferred_name)
            WHEN NULLIF(btrim(listed_guest.first_name), '') IS NOT NULL
                 AND NULLIF(btrim(listed_guest.last_name), '') IS NOT NULL
            THEN concat_ws(' ', NULLIF(btrim(listed_guest.first_name), ''),
                           NULLIF(btrim(listed_guest.last_name), ''))
            WHEN NULLIF(btrim(listed_guest.name), '') IS NOT NULL
            THEN listed_guest.name
            ELSE q.requested_name
        END,
        'programCode', q.program_code,
        'lateArrivalReason', q.late_arrival_reason,
        'notes', q.notes,
        'status', r.status,
        'listedGuestId', r.listed_guest_id,
        'checkedInGuestId', r.checked_in_guest_id,
        'guestProfileDeleted', r.guest_profile_deleted,
        'assignedBinId', active_bin.storage_bin_id,
        'assignedBinLabel', active_bin.bin_number,
        'lastAssignedBinLabel', last_bin.bin_number,
        'binSelectionMade', r.bin_selection_made_at IS NOT NULL,
        'confirmationCount', (SELECT count(*) FROM check_in_confirmations c WHERE c.reservation_id = r.id),
        'preferredName', NULLIF(btrim(listed_guest.preferred_name), ''),
        'lastName', NULLIF(btrim(listed_guest.last_name), '')
    ) INTO v_result
    FROM reservations r
    JOIN reservation_requests q ON q.id = r.request_id
    LEFT JOIN guests listed_guest ON listed_guest.id = r.listed_guest_id
    LEFT JOIN LATERAL (
        SELECT a.storage_bin_id, b.bin_number
        FROM bin_assignments a
        JOIN storage_bin b ON b.id = a.storage_bin_id
        WHERE a.reservation_id = r.id AND a.released_at IS NULL
    ) active_bin ON TRUE
    LEFT JOIN LATERAL (
        SELECT b.bin_number
        FROM bin_assignments a
        JOIN storage_bin b ON b.id = a.storage_bin_id
        WHERE a.reservation_id = r.id
        ORDER BY a.assigned_at DESC, a.id DESC
        LIMIT 1
    ) last_bin ON TRUE
    WHERE r.id = p_reservation_id;

    RETURN v_result;
END;
$$;

-- GET /api/facilities/{facilityId}/reservations
CREATE OR REPLACE FUNCTION list_reservations(
    p_facility_id bigint,
    p_service_date date
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_result jsonb;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'RESERVATION_READ');

    SELECT COALESCE(jsonb_agg(item ORDER BY sort1, sort2), '[]'::jsonb) INTO v_result
    FROM (
        SELECT bvoa_reservation_item(r.id) AS item, q.created_at AS sort1, r.id AS sort2
        FROM reservations r
        JOIN reservation_requests q ON q.id = r.request_id
        WHERE r.facility_id = p_facility_id
          AND r.service_date = p_service_date
          AND r.removed_from_list_at IS NULL
    ) sub;

    RETURN v_result;
END;
$$;

-- POST /api/facilities/{facilityId}/reservation-requests
CREATE OR REPLACE FUNCTION create_reservation(
    p_facility_id bigint,
    p_service_date date,
    p_requested_name text,
    p_guest_profile_id bigint DEFAULT NULL,
    p_program_code text DEFAULT NULL,
    p_late_arrival_reason text DEFAULT NULL,
    p_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_requested_name text;
    v_normalized_name text;
    v_program_code text;
    v_late_reason text;
    v_request_id bigint;
    v_reservation_id bigint;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'RESERVATION_CREATE');

    IF p_service_date > bvoa_current_service_date() THEN
        PERFORM bvoa_error(400, 'The Guest List for that date opens at 12:00 PM Eastern that day');
    END IF;

    v_requested_name := trim(p_requested_name);
    IF v_requested_name = '' THEN
        PERFORM bvoa_error(400, 'Requested name is required');
    END IF;

    v_normalized_name := bvoa_normalize_name(v_requested_name);
    v_program_code := COALESCE(NULLIF(trim(COALESCE(p_program_code, '')), ''), 'EMERGENCY_SHELTER');
    v_late_reason := bvoa_normalize_late_arrival_reason(p_late_arrival_reason);

    IF p_guest_profile_id IS NOT NULL THEN
        IF NOT EXISTS (SELECT 1 FROM guests WHERE id = p_guest_profile_id FOR UPDATE) THEN
            PERFORM bvoa_error(404, 'Guest profile not found');
        END IF;
        IF EXISTS (
            SELECT 1 FROM reservations
            WHERE facility_id = p_facility_id
              AND service_date = p_service_date
              AND listed_guest_id = p_guest_profile_id
              AND removed_from_list_at IS NULL
        ) THEN
            PERFORM bvoa_error(409, 'This guest is already on the Guest List for that date');
        END IF;
    END IF;

    INSERT INTO reservation_requests
        (facility_id, service_date, requested_name, requested_name_normalized,
         program_code, late_arrival_reason, notes, created_by_staff_user_id)
    VALUES
        (p_facility_id, p_service_date, v_requested_name, v_normalized_name,
         v_program_code, v_late_reason, bvoa_blank_to_null(p_notes), v_staff_id)
    RETURNING id INTO v_request_id;

    INSERT INTO reservations (request_id, facility_id, service_date, listed_guest_id)
    VALUES (v_request_id, p_facility_id, p_service_date, p_guest_profile_id)
    RETURNING id INTO v_reservation_id;

    RETURN jsonb_build_object(
        'reservationId', v_reservation_id,
        'requestId', v_request_id,
        'serviceDate', p_service_date::text,
        'requestedName', v_requested_name,
        'status', 'CALLED_IN'
    );
END;
$$;

-- PATCH /api/facilities/{facilityId}/reservations/{reservationId}
CREATE OR REPLACE FUNCTION update_reservation(
    p_facility_id bigint,
    p_reservation_id bigint,
    p_requested_name text DEFAULT NULL,
    p_program_code text DEFAULT NULL,
    p_late_arrival_reason text DEFAULT NULL,
    p_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_res record;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'RESERVATION_UPDATE');

    SELECT * INTO v_res FROM bvoa_lock_reservation(p_facility_id, p_reservation_id);

    IF p_requested_name IS NOT NULL AND trim(p_requested_name) = '' THEN
        PERFORM bvoa_error(400, 'Requested name cannot be blank');
    END IF;

    UPDATE reservation_requests SET
        requested_name = COALESCE(bvoa_blank_to_null(p_requested_name), requested_name),
        requested_name_normalized = COALESCE(
            CASE WHEN p_requested_name IS NOT NULL THEN bvoa_normalize_name(p_requested_name) END,
            requested_name_normalized
        ),
        program_code = COALESCE(bvoa_blank_to_null(p_program_code), program_code),
        late_arrival_reason = bvoa_normalize_late_arrival_reason(p_late_arrival_reason),
        notes = bvoa_blank_to_null(p_notes)
    WHERE id = v_res.o_request_id;

    RETURN bvoa_reservation_item(p_reservation_id);
END;
$$;

-- PATCH /api/facilities/{facilityId}/reservations/{reservationId}/status
CREATE OR REPLACE FUNCTION update_reservation_status(
    p_facility_id bigint,
    p_reservation_id bigint,
    p_status text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_res record;
    v_status text;
    v_clears_bin boolean;
    v_is_checkout boolean;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'RESERVATION_UPDATE');

    SELECT * INTO v_res FROM bvoa_lock_reservation(p_facility_id, p_reservation_id);

    v_status := upper(trim(p_status));
    IF v_status NOT IN ('CALLED_IN', 'CHECKED_IN', 'OVERFLOW', 'NO_SHOW',
                        'CANCELLED_EARLY', 'CANCELLED_LATE', 'LEFT_EARLY', 'LEFT_LATE', 'CHECKED_OUT') THEN
        PERFORM bvoa_error(400, 'Status must be CALLED_IN, CHECKED_IN, OVERFLOW, NO_SHOW, CANCELLED_EARLY, CANCELLED_LATE, LEFT_EARLY, LEFT_LATE, or CHECKED_OUT');
    END IF;

    IF v_status = 'CHECKED_OUT' AND v_res.o_status NOT IN ('CHECKED_IN', 'OVERFLOW') THEN
        PERFORM bvoa_error(409, 'Only a checked-in guest can be checked out');
    END IF;

    IF v_status IN ('CHECKED_IN', 'OVERFLOW') AND v_res.o_checked_in_guest_id IS NULL THEN
        IF v_res.o_listed_guest_id IS NULL THEN
            PERFORM bvoa_error(400, 'Link or create a guest profile before checking this guest in');
        END IF;
        UPDATE reservations SET checked_in_guest_id = v_res.o_listed_guest_id WHERE id = v_res.o_id;
    END IF;

    v_is_checkout := v_status IN ('CHECKED_OUT', 'LEFT_EARLY', 'LEFT_LATE');
    v_clears_bin := v_status IN ('CALLED_IN', 'NO_SHOW')
                   OR v_status LIKE 'CANCELLED%'
                   OR v_is_checkout;

    IF v_clears_bin THEN
        IF v_is_checkout THEN
            UPDATE storage_bin
            SET linens_fresh = FALSE
            WHERE id IN (
                SELECT storage_bin_id FROM bin_assignments
                WHERE reservation_id = v_res.o_id AND released_at IS NULL
            );
        END IF;
        UPDATE bin_assignments SET released_at = NOW(), release_reason = v_status
        WHERE reservation_id = v_res.o_id AND released_at IS NULL;
        UPDATE reservations SET bin_selection_made_at = NULL WHERE id = v_res.o_id;
    END IF;

    IF v_status = 'CALLED_IN' THEN
        DELETE FROM check_in_confirmations WHERE reservation_id = v_res.o_id;
    ELSIF v_clears_bin AND v_status <> 'CHECKED_OUT' THEN
        DELETE FROM check_in_confirmations
        WHERE reservation_id = v_res.o_id AND station = 'STORAGE_AREA';
    END IF;

    UPDATE reservations SET
        status = v_status,
        checked_in_guest_id = CASE WHEN v_status = 'CALLED_IN' THEN NULL ELSE checked_in_guest_id END,
        cancelled_or_released_at = CASE WHEN v_status IN ('CALLED_IN', 'CHECKED_IN', 'OVERFLOW') THEN NULL ELSE NOW() END
    WHERE id = v_res.o_id;

    IF v_status IN ('CHECKED_IN', 'OVERFLOW') THEN
        PERFORM bvoa_insert_confirmation(v_res.o_id, 'FRONT_ENTRANCE', v_staff_id);
        IF EXISTS (
            SELECT 1 FROM reservations r
            WHERE r.id = v_res.o_id AND (r.bin_selection_made_at IS NOT NULL OR EXISTS (
                SELECT 1 FROM bin_assignments a
                WHERE a.reservation_id = r.id AND a.released_at IS NULL))
        ) THEN
            PERFORM bvoa_insert_confirmation(v_res.o_id, 'STORAGE_AREA', v_staff_id);
        END IF;
    END IF;
END;
$$;

-- DELETE /api/facilities/{facilityId}/reservations/{reservationId}
CREATE OR REPLACE FUNCTION remove_reservation(
    p_facility_id bigint,
    p_reservation_id bigint
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_res record;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'RESERVATION_UPDATE');

    SELECT * INTO v_res FROM bvoa_lock_reservation(p_facility_id, p_reservation_id);

    UPDATE bin_assignments SET released_at = NOW(), release_reason = 'CANCELLED_EARLY'
    WHERE reservation_id = v_res.o_id AND released_at IS NULL;

    UPDATE reservations SET
        status = 'CANCELLED_EARLY',
        cancelled_or_released_at = NOW(),
        removed_from_list_at = NOW()
    WHERE id = v_res.o_id;
END;
$$;

-- GET /api/facilities/{facilityId}/bins
CREATE OR REPLACE FUNCTION list_bin_options(
    p_facility_id bigint
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_result jsonb;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'BIN_ASSIGN');

    SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', b.id,
        'label', b.bin_number,
        'available', a.id IS NULL
    ) ORDER BY (a.id IS NOT NULL), b.bin_number NULLS LAST, b.id), '[]'::jsonb)
    INTO v_result
    FROM storage_bin b
    LEFT JOIN bin_assignments a ON a.storage_bin_id = b.id AND a.released_at IS NULL
    WHERE b.facility_id = p_facility_id;

    RETURN v_result;
END;
$$;

-- PUT /api/facilities/{facilityId}/reservations/{reservationId}/bin
CREATE OR REPLACE FUNCTION update_reservation_bin(
    p_facility_id bigint,
    p_reservation_id bigint,
    p_storage_bin_id bigint DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_res record;
    v_selected_bin_id bigint;
    v_current_bin_id bigint;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'BIN_ASSIGN');

    SELECT * INTO v_res FROM bvoa_lock_reservation(p_facility_id, p_reservation_id);

    IF p_storage_bin_id IS NULL THEN
        UPDATE bin_assignments SET released_at = NOW(), release_reason = 'UNASSIGNED'
        WHERE reservation_id = v_res.o_id AND released_at IS NULL;

        IF v_res.o_status = 'BIN_ASSIGNED' THEN
            UPDATE reservations SET status = 'CHECKED_IN', bin_selection_made_at = NOW() WHERE id = v_res.o_id;
        ELSE
            UPDATE reservations SET bin_selection_made_at = NOW() WHERE id = v_res.o_id;
        END IF;

        PERFORM bvoa_insert_confirmation(v_res.o_id, 'STORAGE_AREA', v_staff_id);
        RETURN;
    END IF;

    IF v_res.o_status NOT IN ('CHECKED_IN', 'OVERFLOW', 'BIN_ASSIGNED') THEN
        PERFORM bvoa_error(409, 'Reservation is not eligible for a bin assignment');
    END IF;

    SELECT id INTO v_selected_bin_id
    FROM storage_bin
    WHERE id = p_storage_bin_id AND facility_id = p_facility_id
    FOR UPDATE;

    IF v_selected_bin_id IS NULL THEN
        PERFORM bvoa_error(404, 'Storage bin not found at this facility');
    END IF;

    SELECT storage_bin_id INTO v_current_bin_id
    FROM bin_assignments
    WHERE reservation_id = v_res.o_id AND released_at IS NULL;

    IF v_current_bin_id = v_selected_bin_id THEN
        RETURN;
    END IF;

    UPDATE bin_assignments SET released_at = NOW(), release_reason = 'REASSIGNED'
    WHERE reservation_id = v_res.o_id AND released_at IS NULL;

    BEGIN
        INSERT INTO bin_assignments (reservation_id, storage_bin_id, assigned_by_staff_user_id)
        VALUES (v_res.o_id, v_selected_bin_id, v_staff_id);

        UPDATE storage_bin
        SET last_used_date = CURRENT_DATE, linens_fresh = FALSE, linen_cleaning_count = 0
        WHERE id = v_selected_bin_id;

        UPDATE reservations SET bin_selection_made_at = NOW() WHERE id = v_res.o_id;

        PERFORM bvoa_insert_confirmation(v_res.o_id, 'STORAGE_AREA', v_staff_id);
    EXCEPTION
        WHEN unique_violation THEN
            PERFORM bvoa_error(409, 'This bin was just assigned to another guest; choose another bin');
    END;
END;
$$;

-- GET /api/facilities/{facilityId}/storage-bins
CREATE OR REPLACE FUNCTION list_storage_bin_inventory(
    p_facility_id bigint
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_result jsonb;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'STORAGE_BIN_MANAGE');

    SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', b.id,
        'binNumber', b.bin_number,
        'lastUsedDate', b.last_used_date::text,
        'lastWashedDate', b.last_washed_date::text,
        'linensFresh', b.linens_fresh,
        'available', a.id IS NULL
    ) ORDER BY b.bin_number NULLS LAST, b.id), '[]'::jsonb)
    INTO v_result
    FROM storage_bin b
    LEFT JOIN bin_assignments a ON a.storage_bin_id = b.id AND a.released_at IS NULL
    WHERE b.facility_id = p_facility_id;

    RETURN v_result;
END;
$$;

-- PUT /api/facilities/{facilityId}/storage-bins/{storageBinId}/clean
CREATE OR REPLACE FUNCTION mark_storage_bin_clean(
    p_facility_id bigint,
    p_storage_bin_id bigint
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_bin_id bigint;
    v_active_count int;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'STORAGE_BIN_MANAGE');

    SELECT id INTO v_bin_id
    FROM storage_bin
    WHERE id = p_storage_bin_id AND facility_id = p_facility_id
    FOR UPDATE;

    IF v_bin_id IS NULL THEN
        PERFORM bvoa_error(404, 'Storage bin not found at this facility');
    END IF;

    SELECT COUNT(*) INTO v_active_count
    FROM bin_assignments
    WHERE storage_bin_id = v_bin_id AND released_at IS NULL;

    IF v_active_count > 0 THEN
        PERFORM bvoa_error(409, 'Cannot mark a storage bin clean while it is assigned');
    END IF;

    UPDATE storage_bin
    SET last_washed_date = CURRENT_DATE, linens_fresh = TRUE
    WHERE id = v_bin_id AND facility_id = p_facility_id;
END;
$$;

-- ====================================================================
-- guests
-- ====================================================================
-- Helper: compute the display name column from first/middle/last names
CREATE OR REPLACE FUNCTION bvoa_compute_display_name(p_first_name text, p_middle_names text, p_last_name text) RETURNS text
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT regexp_replace(
        trim(coalesce(p_first_name, '') || ' ' || coalesce(p_middle_names, '') || ' ' || coalesce(p_last_name, '')),
        '\s+', ' ', 'g'
    );
$$;

-- Helper: serialize a guests row to the JSON shape expected by the frontend
CREATE OR REPLACE FUNCTION bvoa_guest_json(g guests) RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT jsonb_build_object(
        'id', g.id,
        'name', g.name,
        'firstName', g.first_name,
        'preferredName', g.preferred_name,
        'middleNames', g.middle_names,
        'lastName', g.last_name,
        'dateOfBirth', g.date_of_birth::text,
        'gender', g.gender,
        'disabilityAffectsMovement', g.disability_affects_movement,
        'mobilityDisabilityDetails', g.mobility_disability_details,
        'profilePhotoUrl', g.profile_photo_url
    );
$$;

-- GET /api/facilities/{facilityId}/guests
CREATE OR REPLACE FUNCTION list_guests(p_facility_id bigint, p_page integer DEFAULT 0, p_size integer DEFAULT 20) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_total bigint;
    v_content jsonb;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'GUEST_READ');

    IF p_page < 0 THEN
        PERFORM bvoa_error(400, 'Page must be zero or greater');
    END IF;
    IF p_size < 1 OR p_size > 100 THEN
        PERFORM bvoa_error(400, 'Size must be between 1 and 100');
    END IF;

    SELECT count(*) INTO v_total FROM guests WHERE merged_into_guest_id IS NULL;

    SELECT coalesce(jsonb_agg(bvoa_guest_json(g) ORDER BY g.id), '[]'::jsonb)
    INTO v_content
    FROM (
        SELECT * FROM guests
        WHERE merged_into_guest_id IS NULL
        ORDER BY id
        LIMIT p_size OFFSET p_page * p_size
    ) g;

    RETURN jsonb_build_object(
        'content', v_content,
        'page', jsonb_build_object(
            'size', p_size,
            'number', p_page,
            'totalElements', v_total,
            'totalPages', ceil(v_total::numeric / p_size)::int
        )
    );
END;
$$;

-- GET /api/facilities/{facilityId}/guests/search
CREATE OR REPLACE FUNCTION search_guests(p_facility_id bigint, p_name text, p_page integer DEFAULT 0, p_size integer DEFAULT 20) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_total bigint;
    v_content jsonb;
    v_parts text[];
    v_part text;
    v_where text := 'merged_into_guest_id IS NULL';
    v_pattern text;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'GUEST_READ');

    IF p_page < 0 THEN
        PERFORM bvoa_error(400, 'Page must be zero or greater');
    END IF;
    IF p_size < 1 OR p_size > 100 THEN
        PERFORM bvoa_error(400, 'Size must be between 1 and 100');
    END IF;

    v_parts := regexp_split_to_array(btrim(p_name), '\s+');
    FOREACH v_part IN ARRAY v_parts
    LOOP
        v_pattern := '%' || lower(v_part) || '%';
        v_where := v_where || format(
            ' AND (lower(first_name) LIKE %L OR lower(last_name) LIKE %L OR lower(preferred_name) LIKE %L OR lower(middle_names) LIKE %L OR lower(name) LIKE %L)',
            v_pattern, v_pattern, v_pattern, v_pattern, v_pattern
        );
    END LOOP;

    EXECUTE format('SELECT count(*) FROM guests WHERE %s', v_where) INTO v_total;

    EXECUTE format(
        'SELECT coalesce(jsonb_agg(bvoa_guest_json(g) ORDER BY g.id), ''[]''::jsonb) FROM (SELECT * FROM guests WHERE %s ORDER BY id LIMIT %s OFFSET %s) g',
        v_where, p_size, p_page * p_size
    ) INTO v_content;

    RETURN jsonb_build_object(
        'content', v_content,
        'page', jsonb_build_object(
            'size', p_size,
            'number', p_page,
            'totalElements', v_total,
            'totalPages', ceil(v_total::numeric / p_size)::int
        )
    );
END;
$$;

-- GET /api/facilities/{facilityId}/guests/{id}
CREATE OR REPLACE FUNCTION get_guest(p_facility_id bigint, p_guest_id bigint) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'GUEST_READ');

    IF NOT EXISTS (SELECT 1 FROM guests WHERE id = p_guest_id) THEN
        PERFORM bvoa_error(404, 'Guest not found');
    END IF;

    RETURN (SELECT bvoa_guest_json(g) FROM guests g WHERE g.id = p_guest_id);
END;
$$;

-- POST /api/facilities/{facilityId}/guests
CREATE OR REPLACE FUNCTION create_guest(p_facility_id bigint, p_guest jsonb) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_first_name text;
    v_last_name text;
    v_preferred_name text;
    v_middle_names text;
    v_new_id bigint;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'GUEST_CREATE');

    v_first_name := p_guest->>'firstName';
    v_last_name := p_guest->>'lastName';
    v_preferred_name := p_guest->>'preferredName';
    v_middle_names := p_guest->>'middleNames';

    -- validateName
    IF v_first_name IS NULL OR btrim(v_first_name) = '' THEN
        PERFORM bvoa_error(400, 'Guest first name is required');
    END IF;
    v_first_name := btrim(v_first_name);
    v_last_name := COALESCE(btrim(v_last_name), '');

    -- normalizeOptionalFields
    IF v_middle_names IS NULL OR btrim(v_middle_names) = '' THEN
        v_middle_names := NULL;
    ELSE
        v_middle_names := btrim(v_middle_names);
    END IF;

    INSERT INTO guests (name, first_name, preferred_name, middle_names, last_name, disability_affects_movement)
    VALUES (
        bvoa_compute_display_name(v_first_name, v_middle_names, v_last_name),
        v_first_name,
        v_preferred_name,
        v_middle_names,
        v_last_name,
        COALESCE((p_guest->>'disabilityAffectsMovement')::boolean, false)
    )
    RETURNING id INTO v_new_id;

    RETURN (SELECT bvoa_guest_json(g) FROM guests g WHERE g.id = v_new_id);
END;
$$;

-- PUT /api/facilities/{facilityId}/guests/{id}
CREATE OR REPLACE FUNCTION update_guest(p_facility_id bigint, p_guest_id bigint, p_guest jsonb) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_first_name text;
    v_last_name text;
    v_preferred_name text;
    v_middle_names text;
    v_date_of_birth date;
    v_gender text;
    v_disability boolean;
    v_mobility_details text;
    v_photo_url text;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'GUEST_UPDATE');

    v_first_name := p_guest->>'firstName';
    v_last_name := p_guest->>'lastName';
    v_preferred_name := p_guest->>'preferredName';
    v_middle_names := p_guest->>'middleNames';
    v_date_of_birth := (p_guest->>'dateOfBirth')::date;
    v_gender := p_guest->>'gender';
    v_disability := COALESCE((p_guest->>'disabilityAffectsMovement')::boolean, false);
    v_mobility_details := p_guest->>'mobilityDisabilityDetails';
    v_photo_url := p_guest->>'profilePhotoUrl';

    -- validateName
    IF v_first_name IS NULL OR btrim(v_first_name) = '' THEN
        PERFORM bvoa_error(400, 'Guest first name is required');
    END IF;
    v_first_name := btrim(v_first_name);
    v_last_name := COALESCE(btrim(v_last_name), '');

    -- getGuest
    IF NOT EXISTS (SELECT 1 FROM guests WHERE id = p_guest_id) THEN
        PERFORM bvoa_error(404, 'Guest not found');
    END IF;

    -- normalizeOptionalFields
    IF v_middle_names IS NULL OR btrim(v_middle_names) = '' THEN
        v_middle_names := NULL;
    ELSE
        v_middle_names := btrim(v_middle_names);
    END IF;

    IF NOT v_disability OR v_mobility_details IS NULL OR btrim(v_mobility_details) = '' THEN
        v_mobility_details := NULL;
    ELSE
        v_mobility_details := btrim(v_mobility_details);
    END IF;

    UPDATE guests SET
        name = bvoa_compute_display_name(v_first_name, v_middle_names, v_last_name),
        first_name = v_first_name,
        preferred_name = v_preferred_name,
        middle_names = v_middle_names,
        last_name = v_last_name,
        date_of_birth = v_date_of_birth,
        gender = v_gender,
        disability_affects_movement = v_disability,
        mobility_disability_details = v_mobility_details,
        profile_photo_url = v_photo_url
    WHERE id = p_guest_id;

    RETURN (SELECT bvoa_guest_json(g) FROM guests g WHERE g.id = p_guest_id);
END;
$$;

-- DELETE /api/facilities/{facilityId}/guests/{id}
CREATE OR REPLACE FUNCTION delete_guest(p_facility_id bigint, p_guest_id bigint) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'GUEST_UPDATE');

    -- Lock the profile before touching dependent records
    IF NOT EXISTS (SELECT 1 FROM guests WHERE id = p_guest_id FOR UPDATE) THEN
        PERFORM bvoa_error(404, 'Guest not found');
    END IF;

    IF EXISTS (SELECT 1 FROM guests WHERE merged_into_guest_id = p_guest_id) THEN
        PERFORM bvoa_error(409, 'A merged guest profile depends on this guest and must be retained');
    END IF;

    UPDATE reservations SET listed_guest_id = NULL, guest_profile_deleted = TRUE WHERE listed_guest_id = p_guest_id;
    UPDATE reservations SET checked_in_guest_id = NULL, guest_profile_deleted = TRUE WHERE checked_in_guest_id = p_guest_id;
    DELETE FROM activities WHERE guest_id = p_guest_id;
    DELETE FROM guest_suspensions WHERE guest_id = p_guest_id;
    DELETE FROM guest_emergency_contact WHERE guest_id = p_guest_id;
    DELETE FROM guests WHERE id = p_guest_id;
END;
$$;

-- GET /api/facilities/{facilityId}/guests/{id}/potential-duplicates
CREATE OR REPLACE FUNCTION list_potential_duplicates(p_facility_id bigint, p_guest_id bigint) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_guest guests%ROWTYPE;
    v_result jsonb;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'GUEST_READ');

    SELECT * INTO v_guest FROM guests WHERE id = p_guest_id;
    IF NOT FOUND THEN
        PERFORM bvoa_error(404, 'Guest not found');
    END IF;

    IF v_guest.date_of_birth IS NULL THEN
        SELECT coalesce(jsonb_agg(bvoa_guest_json(g) ORDER BY g.id), '[]'::jsonb)
        INTO v_result
        FROM guests g
        WHERE g.id <> p_guest_id
          AND g.merged_into_guest_id IS NULL
          AND lower(g.first_name) = lower(v_guest.first_name)
          AND lower(g.last_name) = lower(v_guest.last_name);
    ELSE
        SELECT coalesce(jsonb_agg(bvoa_guest_json(g) ORDER BY g.id), '[]'::jsonb)
        INTO v_result
        FROM guests g
        WHERE g.id <> p_guest_id
          AND g.merged_into_guest_id IS NULL
          AND lower(g.first_name) = lower(v_guest.first_name)
          AND lower(g.last_name) = lower(v_guest.last_name)
          AND g.date_of_birth = v_guest.date_of_birth;
    END IF;

    RETURN v_result;
END;
$$;

-- GET /api/facilities/{facilityId}/guests/{id}/emergency-contacts
CREATE OR REPLACE FUNCTION list_emergency_contacts(p_facility_id bigint, p_guest_id bigint) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_result jsonb;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'GUEST_READ');

    IF NOT EXISTS (SELECT 1 FROM guests WHERE id = p_guest_id) THEN
        PERFORM bvoa_error(404, 'Guest not found');
    END IF;

    SELECT coalesce(jsonb_agg(
        jsonb_build_object(
            'id', ec.id,
            'name', ec.name,
            'relationship', ec.relationship,
            'phoneNumber', ec.phone_number,
            'email', ec.email,
            'primary', ec.is_primary
        ) ORDER BY ec.is_primary DESC, ec.id ASC
    ), '[]'::jsonb)
    INTO v_result
    FROM guest_emergency_contact ec
    WHERE ec.guest_id = p_guest_id;

    RETURN v_result;
END;
$$;

-- POST /api/facilities/{facilityId}/guests/{sourceGuestId}/merge-into/{targetGuestId}
CREATE OR REPLACE FUNCTION merge_guest(p_facility_id bigint, p_source_guest_id bigint, p_target_guest_id bigint) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_source guests%ROWTYPE;
    v_target guests%ROWTYPE;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'GUEST_UPDATE');

    IF p_source_guest_id = p_target_guest_id THEN
        PERFORM bvoa_error(400, 'A guest cannot be merged into itself');
    END IF;

    SELECT * INTO v_source FROM guests WHERE id = p_source_guest_id;
    IF NOT FOUND THEN
        PERFORM bvoa_error(404, 'Guest not found');
    END IF;

    SELECT * INTO v_target FROM guests WHERE id = p_target_guest_id;
    IF NOT FOUND THEN
        PERFORM bvoa_error(404, 'Guest not found');
    END IF;

    IF v_source.merged_into_guest_id IS NOT NULL OR v_target.merged_into_guest_id IS NOT NULL THEN
        PERFORM bvoa_error(409, 'Both profiles must be active before merging');
    END IF;

    IF EXISTS (SELECT 1 FROM guest_emergency_contact WHERE guest_id = p_target_guest_id AND is_primary = true) THEN
        UPDATE guest_emergency_contact SET is_primary = false WHERE guest_id = p_source_guest_id;
    END IF;

    UPDATE guest_emergency_contact SET guest_id = p_target_guest_id WHERE guest_id = p_source_guest_id;
    UPDATE activities SET guest_id = p_target_guest_id WHERE guest_id = p_source_guest_id;
    UPDATE guest_suspensions SET guest_id = p_target_guest_id WHERE guest_id = p_source_guest_id;

    UPDATE guests SET merged_into_guest_id = p_target_guest_id, merged_at = now() WHERE id = p_source_guest_id;

    RETURN (SELECT bvoa_guest_json(g) FROM guests g WHERE g.id = p_target_guest_id);
END;
$$;

-- ====================================================================
-- activities_suspensions_config
-- ====================================================================
-- Helper: build ActivityRecord JSON from an activities row
CREATE OR REPLACE FUNCTION bvoa_activity_json(a activities)
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT jsonb_build_object(
        'id', a.id,
        'guestId', a.guest_id,
        'guestName', g.name,
        'preferredName', g.preferred_name,
        'lastName', g.last_name,
        'facilityId', a.facility_id,
        'activityType', a.activity_type,
        'recordedAt', to_char(a.recorded_at AT TIME ZONE 'America/New_York', 'YYYY-MM-DD"T"HH24:MI:SS')
    )
    FROM guests g
    WHERE g.id = a.guest_id;
$$;

-- Helper: build Suspension JSON from a guest_suspensions row
CREATE OR REPLACE FUNCTION bvoa_suspension_json(s guest_suspensions, p_today date)
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT jsonb_build_object(
        'id', s.id,
        'guestId', s.guest_id,
        'reason', s.reason,
        'notes', s.notes,
        'startsOn', s.starts_on::text,
        'returnsOn', s.returns_on::text,
        'createdBy', s.created_by,
        'createdAt', to_jsonb(s.created_at),
        'liftedAt', to_jsonb(s.lifted_at),
        'liftedBy', s.lifted_by,
        'active', (s.lifted_at IS NULL AND s.starts_on <= p_today AND s.returns_on > p_today)
    );
$$;

-- POST /api/facilities/{facilityId}/activities
CREATE OR REPLACE FUNCTION record_activity(
    p_facility_id bigint,
    p_guest_id bigint,
    p_activity_type text,
    p_attendance_date date DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_attendance_date date;
    v_service_date date;
    v_normalized_type text;
    v_recorded_at timestamptz;
    v_result bigint;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'ACTIVITY_CREATE');

    -- Determine attendance date (default to current service date)
    v_service_date := CASE
        WHEN EXTRACT(HOUR FROM (now() AT TIME ZONE 'America/New_York')) >= 12
        THEN (now() AT TIME ZONE 'America/New_York')::date
        ELSE (now() AT TIME ZONE 'America/New_York')::date - 1
    END;

    v_attendance_date := COALESCE(p_attendance_date, v_service_date);

    IF v_attendance_date IS NULL THEN
        PERFORM bvoa_error(400, 'Attendance date is required');
    END IF;

    IF v_attendance_date > v_service_date THEN
        PERFORM bvoa_error(400, 'Attendance for that date opens at 12:00 PM Eastern that day');
    END IF;

    -- Lock guest row
    IF NOT EXISTS (SELECT 1 FROM guests WHERE id = p_guest_id FOR UPDATE) THEN
        PERFORM bvoa_error(404, 'Guest not found');
    END IF;

    -- Check facility exists
    IF NOT EXISTS (SELECT 1 FROM facility WHERE id = p_facility_id) THEN
        PERFORM bvoa_error(404, 'Facility not found');
    END IF;

    -- Validate activity type
    IF p_activity_type IS NULL OR btrim(p_activity_type) = '' THEN
        PERFORM bvoa_error(400, 'Activity type is required');
    END IF;

    v_normalized_type := btrim(p_activity_type);

    -- Check duplicate
    IF EXISTS (
        SELECT 1 FROM activities
        WHERE guest_id = p_guest_id
        AND facility_id = p_facility_id
        AND LOWER(activity_type) = LOWER(v_normalized_type)
        AND recorded_at >= (v_attendance_date::timestamp AT TIME ZONE 'America/New_York')
        AND recorded_at < ((v_attendance_date + 1)::timestamp AT TIME ZONE 'America/New_York')
    ) THEN
        PERFORM bvoa_error(409, 'Attendance for this guest and activity has already been recorded on that date');
    END IF;

    -- Insert
    v_recorded_at := (v_attendance_date::timestamp + (now() AT TIME ZONE 'America/New_York')::time) AT TIME ZONE 'America/New_York';

    INSERT INTO activities (guest_id, facility_id, activity_type, recorded_at)
    VALUES (p_guest_id, p_facility_id, v_normalized_type, v_recorded_at)
    RETURNING id INTO v_result;

    -- Build response
    RETURN bvoa_activity_json(
        (SELECT act FROM activities act WHERE act.id = v_result)
    );
END;
$$;

-- DELETE /api/facilities/{facilityId}/activities/{activityId}
CREATE OR REPLACE FUNCTION remove_activity(
    p_facility_id bigint,
    p_activity_id bigint
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'ACTIVITY_CREATE');

    IF NOT EXISTS (SELECT 1 FROM activities WHERE id = p_activity_id AND facility_id = p_facility_id) THEN
        PERFORM bvoa_error(404, 'Attendance record not found');
    END IF;

    DELETE FROM activities WHERE id = p_activity_id AND facility_id = p_facility_id;
END;
$$;

-- GET /api/facilities/{facilityId}/activities?date=
CREATE OR REPLACE FUNCTION list_activities_on(
    p_facility_id bigint,
    p_date date
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'GUEST_READ');

    RETURN COALESCE(
        (
            SELECT jsonb_agg(bvoa_activity_json(a) ORDER BY a.recorded_at DESC, a.id DESC)
            FROM activities a
            WHERE a.facility_id = p_facility_id
            AND a.recorded_at >= (p_date::timestamp AT TIME ZONE 'America/New_York')
            AND a.recorded_at < ((p_date + 1)::timestamp AT TIME ZONE 'America/New_York')
        ),
        '[]'::jsonb
    );
END;
$$;

-- GET /api/facilities/{facilityId}/activities?guestId=
CREATE OR REPLACE FUNCTION list_guest_activities(
    p_facility_id bigint,
    p_guest_id bigint
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'GUEST_READ');

    IF NOT EXISTS (SELECT 1 FROM guests WHERE id = p_guest_id) THEN
        PERFORM bvoa_error(404, 'Guest not found');
    END IF;

    RETURN COALESCE(
        (
            SELECT jsonb_agg(bvoa_activity_json(a) ORDER BY a.recorded_at DESC, a.id DESC)
            FROM activities a
            WHERE a.guest_id = p_guest_id
            AND a.facility_id = p_facility_id
        ),
        '[]'::jsonb
    );
END;
$$;

-- GET /api/facilities/{facilityId}/guests/{guestId}/suspensions
CREATE OR REPLACE FUNCTION list_guest_suspensions(
    p_facility_id bigint,
    p_guest_id bigint
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_today date;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'GUEST_READ');

    IF NOT EXISTS (SELECT 1 FROM guests WHERE id = p_guest_id) THEN
        PERFORM bvoa_error(404, 'Guest not found');
    END IF;

    v_today := (now() AT TIME ZONE 'America/New_York')::date;

    RETURN COALESCE(
        (
            SELECT jsonb_agg(bvoa_suspension_json(s, v_today) ORDER BY s.starts_on DESC, s.id DESC)
            FROM guest_suspensions s
            WHERE s.guest_id = p_guest_id
            AND s.facility_id = p_facility_id
        ),
        '[]'::jsonb
    );
END;
$$;

-- POST /api/facilities/{facilityId}/guests/{guestId}/suspensions
CREATE OR REPLACE FUNCTION create_suspension(
    p_facility_id bigint,
    p_guest_id bigint,
    p_reason text,
    p_duration_days integer,
    p_starts_on date DEFAULT NULL,
    p_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_email text;
    v_today date;
    v_reason text;
    v_starts_on date;
    v_notes text;
    v_new_id bigint;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'GUEST_UPDATE');
    v_email := bvoa_current_email();

    IF NOT EXISTS (SELECT 1 FROM guests WHERE id = p_guest_id) THEN
        PERFORM bvoa_error(404, 'Guest not found');
    END IF;

    v_reason := COALESCE(p_reason, '');
    v_reason := btrim(v_reason);
    IF v_reason = '' THEN
        PERFORM bvoa_error(400, 'Suspension reason is required');
    END IF;
    IF length(v_reason) > 255 THEN
        PERFORM bvoa_error(400, 'Suspension reason must be at most 255 characters');
    END IF;

    IF p_duration_days IS NULL OR p_duration_days < 1 OR p_duration_days > 3650 THEN
        PERFORM bvoa_error(400, 'Suspension length must be between 1 and 3650 days');
    END IF;

    v_today := (now() AT TIME ZONE 'America/New_York')::date;
    v_starts_on := COALESCE(p_starts_on, v_today);

    IF v_starts_on > v_today + 365 OR v_starts_on < v_today - 365 THEN
        PERFORM bvoa_error(400, 'Start date must be within a year of today');
    END IF;

    v_notes := NULLIF(btrim(COALESCE(p_notes, '')), '');

    INSERT INTO guest_suspensions (guest_id, facility_id, reason, notes, starts_on, returns_on, created_by)
    VALUES (p_guest_id, p_facility_id, v_reason, v_notes, v_starts_on, v_starts_on + p_duration_days, v_email)
    RETURNING id INTO v_new_id;

    RETURN bvoa_suspension_json(
        (SELECT gs FROM guest_suspensions gs WHERE gs.id = v_new_id),
        v_today
    );
END;
$$;

-- POST /api/facilities/{facilityId}/suspensions/{suspensionId}/lift
CREATE OR REPLACE FUNCTION lift_suspension(
    p_facility_id bigint,
    p_suspension_id bigint
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_email text;
    v_today date;
    v_suspension guest_suspensions%ROWTYPE;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'GUEST_UPDATE');
    v_email := bvoa_current_email();

    SELECT * INTO v_suspension FROM guest_suspensions WHERE id = p_suspension_id AND facility_id = p_facility_id;
    IF NOT FOUND THEN
        PERFORM bvoa_error(404, 'Suspension not found');
    END IF;

    IF v_suspension.lifted_at IS NOT NULL THEN
        PERFORM bvoa_error(409, 'Suspension was already lifted');
    END IF;

    UPDATE guest_suspensions
    SET lifted_at = now(), lifted_by = v_email
    WHERE id = p_suspension_id AND facility_id = p_facility_id;

    v_today := (now() AT TIME ZONE 'America/New_York')::date;

    RETURN bvoa_suspension_json(
        (SELECT gs FROM guest_suspensions gs WHERE gs.id = p_suspension_id),
        v_today
    );
END;
$$;

-- GET /api/facilities/{facilityId}/suspensions/active
CREATE OR REPLACE FUNCTION list_active_suspensions(
    p_facility_id bigint,
    p_guest_ids bigint[]
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_today date;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'GUEST_READ');

    IF p_guest_ids IS NULL OR array_length(p_guest_ids, 1) IS NULL THEN
        RETURN '[]'::jsonb;
    END IF;

    v_today := (now() AT TIME ZONE 'America/New_York')::date;

    RETURN COALESCE(
        (
            SELECT jsonb_agg(
                jsonb_build_object(
                    'guestId', s.guest_id,
                    'reason', s.reason,
                    'returnsOn', s.returns_on::text
                )
            )
            FROM (
                SELECT DISTINCT ON (guest_id) guest_id, reason, returns_on
                FROM guest_suspensions
                WHERE facility_id = p_facility_id
                AND guest_id = ANY(p_guest_ids)
                AND lifted_at IS NULL
                AND starts_on <= v_today
                AND returns_on > v_today
                ORDER BY guest_id, starts_on DESC, id DESC
            ) s
        ),
        '[]'::jsonb
    );
END;
$$;

-- GET /api/facilities/{facilityId}/suspension-rules
CREATE OR REPLACE FUNCTION list_suspension_rule_options(
    p_facility_id bigint
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'GUEST_READ');

    RETURN COALESCE(
        (
            SELECT jsonb_agg(
                jsonb_build_object(
                    'reason', r.reason,
                    'durationDays', r.duration_days
                ) ORDER BY r.sort_order ASC, r.id ASC
            )
            FROM suspension_rules r
            WHERE r.facility_id = p_facility_id
        ),
        '[]'::jsonb
    );
END;
$$;

-- GET /api/facilities/{facilityId}/configuration
CREATE OR REPLACE FUNCTION get_facility_configuration(
    p_facility_id bigint
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_facility facility%ROWTYPE;
    v_rules jsonb;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'FACILITY_CONFIGURE');

    SELECT * INTO v_facility FROM facility WHERE id = p_facility_id;
    IF NOT FOUND THEN
        PERFORM bvoa_error(404, 'Facility not found');
    END IF;

    v_rules := COALESCE(
        (
            SELECT jsonb_agg(
                jsonb_build_object(
                    'reason', r.reason,
                    'durationDays', r.duration_days
                ) ORDER BY r.sort_order ASC, r.id ASC
            )
            FROM suspension_rules r
            WHERE r.facility_id = p_facility_id
        ),
        '[]'::jsonb
    );

    RETURN jsonb_build_object(
        'name', v_facility.name,
        'address', v_facility.address,
        'binCount', v_facility.bin_count,
        'dinnerCutoffTime', v_facility.dinner_cutoff_time,
        'suspensionRules', v_rules
    );
END;
$$;

-- PUT /api/facilities/{facilityId}/configuration
CREATE OR REPLACE FUNCTION update_facility_configuration(
    p_facility_id bigint,
    p_configuration jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_name text;
    v_address text;
    v_bin_count integer;
    v_cutoff text;
    v_rules jsonb;
    v_rule jsonb;
    v_reason text;
    v_duration integer;
    v_seen_reasons text[] := '{}';
    v_updated int;
    v_idx int := 0;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'FACILITY_CONFIGURE');

    -- Extract fields
    v_name := COALESCE(p_configuration->>'name', '');
    v_name := btrim(v_name);
    IF v_name = '' THEN
        PERFORM bvoa_error(400, 'Facility name is required');
    END IF;

    v_bin_count := NULLIF(p_configuration->>'binCount', '')::integer;
    IF v_bin_count IS NOT NULL AND (v_bin_count < 0 OR v_bin_count > 1000) THEN
        PERFORM bvoa_error(400, 'Bin count must be between 0 and 1000');
    END IF;

    v_address := NULLIF(btrim(COALESCE(p_configuration->>'address', '')), '');

    v_cutoff := NULLIF(btrim(COALESCE(p_configuration->>'dinnerCutoffTime', '')), '');
    IF v_cutoff IS NOT NULL AND v_cutoff !~ '^([01]\d|2[0-3]):[0-5]\d$' THEN
        PERFORM bvoa_error(400, 'Dinner cutoff must use HH:MM');
    END IF;

    -- Validate suspension rules
    v_rules := COALESCE(p_configuration->'suspensionRules', '[]'::jsonb);
    FOR v_rule IN SELECT * FROM jsonb_array_elements(v_rules)
    LOOP
        v_reason := COALESCE(v_rule->>'reason', '');
        v_reason := btrim(v_reason);
        IF v_reason = '' THEN
            PERFORM bvoa_error(400, 'Suspension rule reason is required');
        END IF;
        IF length(v_reason) > 255 THEN
            PERFORM bvoa_error(400, 'Suspension rule reason must be at most 255 characters');
        END IF;
        v_duration := (v_rule->>'durationDays')::integer;
        IF v_duration IS NULL OR v_duration < 0 OR v_duration > 3650 THEN
            PERFORM bvoa_error(400, 'Suspension rule duration must be between 0 and 3650 days');
        END IF;
        IF lower(v_reason) = ANY(v_seen_reasons) THEN
            PERFORM bvoa_error(400, 'Suspension reasons must be unique');
        END IF;
        v_seen_reasons := array_append(v_seen_reasons, lower(v_reason));
    END LOOP;

    -- Update facility
    UPDATE facility
    SET name = v_name, address = v_address, bin_count = v_bin_count, dinner_cutoff_time = v_cutoff
    WHERE id = p_facility_id;

    GET DIAGNOSTICS v_updated = ROW_COUNT;
    IF v_updated = 0 THEN
        PERFORM bvoa_error(404, 'Facility not found');
    END IF;

    -- Replace suspension rules
    DELETE FROM suspension_rules WHERE facility_id = p_facility_id;

    v_idx := 0;
    FOR v_rule IN SELECT * FROM jsonb_array_elements(v_rules)
    LOOP
        INSERT INTO suspension_rules (facility_id, reason, duration_days, sort_order)
        VALUES (
            p_facility_id,
            btrim(COALESCE(v_rule->>'reason', '')),
            (v_rule->>'durationDays')::integer,
            v_idx
        );
        v_idx := v_idx + 1;
    END LOOP;

    RETURN get_facility_configuration(p_facility_id);
END;
$$;

-- GET /api/facilities/{facilityId}/admin-access
CREATE OR REPLACE FUNCTION get_admin_access(
    p_facility_id bigint
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
BEGIN
    PERFORM bvoa_current_staff_id();

    RETURN jsonb_build_object(
        'canConfigureFacility', bvoa_has_permission(p_facility_id, 'FACILITY_CONFIGURE'),
        'canManageStaff', bvoa_has_permission(p_facility_id, 'STAFF_ROLE_MANAGE')
    );
END;
$$;

-- ====================================================================
-- staff_management
-- ====================================================================
-- Helper: normalize a single role code (trim, uppercase, validate regex)
CREATE OR REPLACE FUNCTION bvoa_normalize_role_code(p_code text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_normalized text;
BEGIN
    v_normalized := upper(btrim(COALESCE(p_code, '')));
    IF v_normalized !~ '^[A-Z][A-Z0-9_]{1,99}$' THEN
        PERFORM bvoa_error(400, 'Role code must use 2-100 uppercase letters, numbers, or underscores');
    END IF;
    RETURN v_normalized;
END;
$$;

-- Helper: normalize a list of role codes (normalize each, deduplicate preserving order)
CREATE OR REPLACE FUNCTION bvoa_normalize_role_codes(p_codes text[])
RETURNS text[]
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_result text[];
    v_code text;
BEGIN
    IF p_codes IS NULL THEN
        RETURN ARRAY[]::text[];
    END IF;
    v_result := ARRAY[]::text[];
    FOR v_code IN SELECT * FROM unnest(p_codes)
    LOOP
        v_code := bvoa_normalize_role_code(v_code);
        IF NOT (v_code = ANY(v_result)) THEN
            v_result := v_result || v_code;
        END IF;
    END LOOP;
    RETURN v_result;
END;
$$;

-- Helper: normalize a staff email (trim, lowercase, validate format)
CREATE OR REPLACE FUNCTION bvoa_normalize_staff_email(p_email text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_normalized text;
BEGIN
    v_normalized := lower(btrim(COALESCE(p_email, '')));
    IF v_normalized = '' OR length(v_normalized) > 320 OR v_normalized !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' THEN
        PERFORM bvoa_error(400, 'A valid email address is required');
    END IF;
    RETURN v_normalized;
END;
$$;

-- GET /api/facilities/{facilityId}/staff-management
CREATE OR REPLACE FUNCTION get_staff_management(p_facility_id bigint)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_staff jsonb;
    v_roles jsonb;
    v_permissions jsonb;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'STAFF_ROLE_MANAGE');

    IF NOT EXISTS (SELECT 1 FROM facility WHERE id = p_facility_id) THEN
        PERFORM bvoa_error(404, 'Facility not found');
    END IF;

    SELECT COALESCE(jsonb_agg(
        jsonb_build_object('email', email, 'roles', to_jsonb(roles))
        ORDER BY lower(email)
    ), '[]'::jsonb)
    INTO v_staff
    FROM (
        SELECT s.email, array_agg(r.code ORDER BY r.display_name) AS roles
        FROM facility_staff_roles fsr
        JOIN staff_users s ON s.id = fsr.staff_user_id
        JOIN roles r ON r.id = fsr.role_id
        WHERE fsr.facility_id = p_facility_id AND s.enabled = TRUE
        GROUP BY s.email
    ) sub;

    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'code', code,
            'displayName', display_name,
            'description', description,
            'permissions', to_jsonb(permissions)
        )
        ORDER BY display_name
    ), '[]'::jsonb)
    INTO v_roles
    FROM (
        SELECT r.code, r.display_name, r.description,
               COALESCE(array_agg(p.code ORDER BY p.code) FILTER (WHERE p.code IS NOT NULL), ARRAY[]::text[]) AS permissions
        FROM roles r
        LEFT JOIN role_permissions rp ON rp.role_id = r.id
        LEFT JOIN permissions p ON p.id = rp.permission_id
        WHERE r.enabled = TRUE
        GROUP BY r.code, r.display_name, r.description
    ) sub;

    SELECT COALESCE(jsonb_agg(
        jsonb_build_object('code', code, 'description', description)
        ORDER BY code
    ), '[]'::jsonb)
    INTO v_permissions
    FROM permissions;

    RETURN jsonb_build_object(
        'staff', v_staff,
        'roles', v_roles,
        'permissions', v_permissions
    );
END;
$$;

-- POST /api/facilities/{facilityId}/staff-management/staff
CREATE OR REPLACE FUNCTION create_staff_member(p_facility_id bigint, p_email text, p_role_codes text[])
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_email text;
    v_role_codes text[];
    v_role_ids bigint[];
    v_staff_user_id bigint;
    v_code text;
    v_temp_id bigint;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'STAFF_ROLE_MANAGE');

    IF NOT EXISTS (SELECT 1 FROM facility WHERE id = p_facility_id) THEN
        PERFORM bvoa_error(404, 'Facility not found');
    END IF;

    v_email := bvoa_normalize_staff_email(p_email);
    v_role_codes := bvoa_normalize_role_codes(p_role_codes);

    IF array_length(v_role_codes, 1) IS NULL OR array_length(v_role_codes, 1) = 0 THEN
        PERFORM bvoa_error(400, 'Select at least one role');
    END IF;

    -- Resolve role IDs
    v_role_ids := ARRAY[]::bigint[];
    FOR v_code IN SELECT * FROM unnest(v_role_codes)
    LOOP
        SELECT id INTO v_temp_id FROM roles WHERE code = v_code AND enabled = TRUE;
        IF v_temp_id IS NULL THEN
            PERFORM bvoa_error(400, 'One or more selected roles are unavailable');
        END IF;
        v_role_ids := v_role_ids || v_temp_id;
    END LOOP;

    -- Find or create staff user
    SELECT id INTO v_staff_user_id FROM staff_users WHERE lower(email) = v_email;

    IF v_staff_user_id IS NOT NULL THEN
        IF EXISTS (SELECT 1 FROM facility_staff_roles WHERE staff_user_id = v_staff_user_id AND facility_id = p_facility_id) THEN
            PERFORM bvoa_error(409, 'That person is already staff at this facility');
        END IF;
    ELSE
        BEGIN
            INSERT INTO staff_users (email, enabled) VALUES (v_email, TRUE) RETURNING id INTO v_staff_user_id;
        EXCEPTION WHEN unique_violation THEN
            PERFORM bvoa_error(409, 'A staff account with that email already exists');
        END;
    END IF;

    -- Assign roles
    BEGIN
        FOR v_temp_id IN SELECT * FROM unnest(v_role_ids)
        LOOP
            INSERT INTO facility_staff_roles (staff_user_id, facility_id, role_id)
            VALUES (v_staff_user_id, p_facility_id, v_temp_id);
        END LOOP;
    EXCEPTION WHEN unique_violation THEN
        PERFORM bvoa_error(409, 'The staff role assignment already exists');
    END;

    RETURN jsonb_build_object('email', v_email, 'roles', to_jsonb(v_role_codes));
END;
$$;

-- POST /api/facilities/{facilityId}/staff-management/roles
CREATE OR REPLACE FUNCTION create_role(p_facility_id bigint, p_code text, p_display_name text, p_description text, p_permission_codes text[])
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_code text;
    v_display_name text;
    v_description text;
    v_permission_codes text[];
    v_available_count int;
    v_role_id bigint;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'STAFF_ROLE_MANAGE');

    v_code := bvoa_normalize_role_code(p_code);

    v_display_name := btrim(COALESCE(p_display_name, ''));
    IF v_display_name = '' OR length(v_display_name) > 100 THEN
        PERFORM bvoa_error(400, 'Role name is required and must be at most 100 characters');
    END IF;

    v_description := NULL;
    IF p_description IS NOT NULL AND btrim(p_description) != '' THEN
        v_description := btrim(p_description);
        IF length(v_description) > 2000 THEN
            PERFORM bvoa_error(400, 'Role description is too long');
        END IF;
    END IF;

    -- Normalize permission codes: distinct, sorted
    IF p_permission_codes IS NULL THEN
        v_permission_codes := ARRAY[]::text[];
    ELSE
        SELECT array_agg(DISTINCT code ORDER BY code) INTO v_permission_codes
        FROM unnest(p_permission_codes) AS code
        WHERE code IS NOT NULL;
    END IF;

    IF array_length(v_permission_codes, 1) IS NULL OR array_length(v_permission_codes, 1) = 0 THEN
        PERFORM bvoa_error(400, 'Select at least one permission');
    END IF;

    -- Verify all permissions exist
    SELECT count(*) INTO v_available_count FROM permissions WHERE code = ANY(v_permission_codes);
    IF v_available_count != array_length(v_permission_codes, 1) THEN
        PERFORM bvoa_error(400, 'One or more permissions are unavailable');
    END IF;

    BEGIN
        INSERT INTO roles (code, display_name, description, enabled) VALUES (v_code, v_display_name, v_description, TRUE);
    EXCEPTION WHEN unique_violation THEN
        PERFORM bvoa_error(409, 'A role with that code already exists');
    END;

    SELECT id INTO v_role_id FROM roles WHERE code = v_code;

    INSERT INTO role_permissions (role_id, permission_id)
    SELECT v_role_id, id FROM permissions WHERE code = ANY(v_permission_codes);

    RETURN jsonb_build_object(
        'code', v_code,
        'displayName', v_display_name,
        'description', v_description,
        'permissions', to_jsonb(v_permission_codes)
    );
END;
$$;

-- PUT /api/facilities/{facilityId}/staff-management/roles/{roleCode}/permissions
CREATE OR REPLACE FUNCTION update_role_permissions(p_facility_id bigint, p_role_code text, p_permission_codes text[])
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_code text;
    v_display_name text;
    v_description text;
    v_permission_codes text[];
    v_available_count int;
    v_role_id bigint;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'STAFF_ROLE_MANAGE');

    v_code := bvoa_normalize_role_code(p_role_code);

    IF v_code = 'ADMIN' THEN
        PERFORM bvoa_error(403, 'The ADMIN role permissions cannot be changed');
    END IF;

    SELECT r.display_name, r.description INTO v_display_name, v_description
    FROM roles r WHERE r.code = v_code AND r.enabled = TRUE;

    IF v_display_name IS NULL THEN
        PERFORM bvoa_error(404, 'Role not found');
    END IF;

    -- Normalize permission codes: distinct, sorted
    IF p_permission_codes IS NULL THEN
        v_permission_codes := ARRAY[]::text[];
    ELSE
        SELECT array_agg(DISTINCT code ORDER BY code) INTO v_permission_codes
        FROM unnest(p_permission_codes) AS code
        WHERE code IS NOT NULL;
    END IF;

    IF array_length(v_permission_codes, 1) IS NOT NULL AND array_length(v_permission_codes, 1) > 0 THEN
        SELECT count(*) INTO v_available_count FROM permissions WHERE code = ANY(v_permission_codes);
        IF v_available_count != array_length(v_permission_codes, 1) THEN
            PERFORM bvoa_error(400, 'One or more permissions are unavailable');
        END IF;
    END IF;

    SELECT id INTO v_role_id FROM roles WHERE code = v_code;
    DELETE FROM role_permissions WHERE role_id = v_role_id;

    IF array_length(v_permission_codes, 1) IS NOT NULL AND array_length(v_permission_codes, 1) > 0 THEN
        INSERT INTO role_permissions (role_id, permission_id)
        SELECT v_role_id, id FROM permissions WHERE code = ANY(v_permission_codes);
    END IF;

    RETURN jsonb_build_object(
        'code', v_code,
        'displayName', v_display_name,
        'description', v_description,
        'permissions', to_jsonb(COALESCE(v_permission_codes, ARRAY[]::text[]))
    );
END;
$$;

-- PUT /api/facilities/{facilityId}/staff-management/roles/{roleCode}
CREATE OR REPLACE FUNCTION update_role_details(p_facility_id bigint, p_role_code text, p_display_name text, p_description text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_code text;
    v_display_name text;
    v_description text;
    v_permission_codes text[];
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'STAFF_ROLE_MANAGE');

    v_code := bvoa_normalize_role_code(p_role_code);

    IF v_code = 'ADMIN' THEN
        PERFORM bvoa_error(403, 'The ADMIN role cannot be changed or deleted');
    END IF;

    v_display_name := btrim(COALESCE(p_display_name, ''));
    IF v_display_name = '' OR length(v_display_name) > 100 THEN
        PERFORM bvoa_error(400, 'Role name is required and must be at most 100 characters');
    END IF;

    v_description := NULL;
    IF p_description IS NOT NULL AND btrim(p_description) != '' THEN
        v_description := btrim(p_description);
        IF length(v_description) > 2000 THEN
            PERFORM bvoa_error(400, 'Role description is too long');
        END IF;
    END IF;

    UPDATE roles SET display_name = v_display_name, description = v_description WHERE code = v_code AND enabled = TRUE;

    IF NOT FOUND THEN
        PERFORM bvoa_error(404, 'Role not found');
    END IF;

    SELECT array_agg(p.code ORDER BY p.code) INTO v_permission_codes
    FROM role_permissions rp
    JOIN permissions p ON p.id = rp.permission_id
    JOIN roles r ON r.id = rp.role_id
    WHERE r.code = v_code;

    RETURN jsonb_build_object(
        'code', v_code,
        'displayName', v_display_name,
        'description', v_description,
        'permissions', COALESCE(to_jsonb(v_permission_codes), '[]'::jsonb)
    );
END;
$$;

-- DELETE /api/facilities/{facilityId}/staff-management/roles/{roleCode}
CREATE OR REPLACE FUNCTION delete_role(p_facility_id bigint, p_role_code text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_code text;
    v_role_id bigint;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'STAFF_ROLE_MANAGE');

    v_code := bvoa_normalize_role_code(p_role_code);

    IF v_code = 'ADMIN' THEN
        PERFORM bvoa_error(403, 'The ADMIN role cannot be changed or deleted');
    END IF;

    SELECT id INTO v_role_id FROM roles WHERE code = v_code AND enabled = TRUE;

    IF v_role_id IS NULL THEN
        PERFORM bvoa_error(404, 'Role not found');
    END IF;

    DELETE FROM facility_staff_roles WHERE role_id = v_role_id;
    DELETE FROM role_permissions WHERE role_id = v_role_id;
    DELETE FROM roles WHERE id = v_role_id;
END;
$$;

-- PUT /api/facilities/{facilityId}/staff-management/staff/{email}/roles
CREATE OR REPLACE FUNCTION update_facility_staff_roles(p_facility_id bigint, p_email text, p_role_codes text[])
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_email text;
    v_role_codes text[];
    v_role_ids bigint[];
    v_staff_user_id bigint;
    v_code text;
    v_temp_id bigint;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'STAFF_ROLE_MANAGE');

    IF NOT EXISTS (SELECT 1 FROM facility WHERE id = p_facility_id) THEN
        PERFORM bvoa_error(404, 'Facility not found');
    END IF;

    v_email := bvoa_normalize_staff_email(p_email);
    v_role_codes := bvoa_normalize_role_codes(p_role_codes);

    IF array_length(v_role_codes, 1) IS NULL OR array_length(v_role_codes, 1) = 0 THEN
        PERFORM bvoa_error(400, 'Select at least one role');
    END IF;

    -- Find staff user at this facility
    SELECT s.id INTO v_staff_user_id
    FROM staff_users s
    JOIN facility_staff_roles fsr ON fsr.staff_user_id = s.id
    WHERE lower(s.email) = v_email AND s.enabled = TRUE AND fsr.facility_id = p_facility_id
    GROUP BY s.id
    LIMIT 1;

    IF v_staff_user_id IS NULL THEN
        PERFORM bvoa_error(404, 'Staff member not found at this facility');
    END IF;

    -- Resolve role IDs
    v_role_ids := ARRAY[]::bigint[];
    FOR v_code IN SELECT * FROM unnest(v_role_codes)
    LOOP
        SELECT id INTO v_temp_id FROM roles WHERE code = v_code AND enabled = TRUE;
        IF v_temp_id IS NULL THEN
            PERFORM bvoa_error(400, 'One or more selected roles are unavailable');
        END IF;
        v_role_ids := v_role_ids || v_temp_id;
    END LOOP;

    -- Replace roles
    DELETE FROM facility_staff_roles WHERE staff_user_id = v_staff_user_id AND facility_id = p_facility_id;

    FOR v_temp_id IN SELECT * FROM unnest(v_role_ids)
    LOOP
        INSERT INTO facility_staff_roles (staff_user_id, facility_id, role_id)
        VALUES (v_staff_user_id, p_facility_id, v_temp_id);
    END LOOP;

    RETURN jsonb_build_object('email', v_email, 'roles', to_jsonb(v_role_codes));
END;
$$;

-- DELETE /api/facilities/{facilityId}/staff-management/staff/{email}
CREATE OR REPLACE FUNCTION remove_staff_from_facility(p_facility_id bigint, p_email text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_staff_id bigint;
    v_email text;
    v_staff_user_id bigint;
BEGIN
    v_staff_id := bvoa_require_permission(p_facility_id, 'STAFF_ROLE_MANAGE');

    IF NOT EXISTS (SELECT 1 FROM facility WHERE id = p_facility_id) THEN
        PERFORM bvoa_error(404, 'Facility not found');
    END IF;

    v_email := bvoa_normalize_staff_email(p_email);

    SELECT s.id INTO v_staff_user_id
    FROM staff_users s
    JOIN facility_staff_roles fsr ON fsr.staff_user_id = s.id
    WHERE lower(s.email) = v_email AND s.enabled = TRUE AND fsr.facility_id = p_facility_id
    GROUP BY s.id
    LIMIT 1;

    IF v_staff_user_id IS NULL THEN
        PERFORM bvoa_error(404, 'Staff member not found at this facility');
    END IF;

    DELETE FROM facility_staff_permission_overrides WHERE staff_user_id = v_staff_user_id AND facility_id = p_facility_id;
    DELETE FROM facility_staff_roles WHERE staff_user_id = v_staff_user_id AND facility_id = p_facility_id;
END;
$$;

-- ====================================================================
-- grants
-- ====================================================================
-- Only signed-in users may call the API functions; nobody may call the
-- internal bvoa_* helpers directly, and anonymous visitors may call nothing.
-- Every function still checks the caller's facility permissions itself.
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

-- These two tables were created without row-level security, which would let
-- anyone holding the public API key read them directly.
ALTER TABLE guest_emergency_contact ENABLE ROW LEVEL SECURITY;
ALTER TABLE guest_intake_survey ENABLE ROW LEVEL SECURITY;

-- Supabase's roles; plain PostgreSQL (CI) does not have them.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM anon;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        RETURN;
    END IF;
    REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM authenticated;
    GRANT EXECUTE ON FUNCTION create_guest(p_facility_id bigint, p_guest jsonb) TO authenticated;
    GRANT EXECUTE ON FUNCTION create_reservation(p_facility_id bigint, p_service_date date, p_requested_name text, p_guest_profile_id bigint, p_program_code text, p_late_arrival_reason text, p_notes text) TO authenticated;
    GRANT EXECUTE ON FUNCTION create_role(p_facility_id bigint, p_code text, p_display_name text, p_description text, p_permission_codes text[]) TO authenticated;
    GRANT EXECUTE ON FUNCTION create_staff_member(p_facility_id bigint, p_email text, p_role_codes text[]) TO authenticated;
    GRANT EXECUTE ON FUNCTION create_suspension(p_facility_id bigint, p_guest_id bigint, p_reason text, p_duration_days integer, p_starts_on date, p_notes text) TO authenticated;
    GRANT EXECUTE ON FUNCTION current_staff_member() TO authenticated;
    GRANT EXECUTE ON FUNCTION delete_guest(p_facility_id bigint, p_guest_id bigint) TO authenticated;
    GRANT EXECUTE ON FUNCTION delete_role(p_facility_id bigint, p_role_code text) TO authenticated;
    GRANT EXECUTE ON FUNCTION get_admin_access(p_facility_id bigint) TO authenticated;
    GRANT EXECUTE ON FUNCTION get_facility_configuration(p_facility_id bigint) TO authenticated;
    GRANT EXECUTE ON FUNCTION get_guest(p_facility_id bigint, p_guest_id bigint) TO authenticated;
    GRANT EXECUTE ON FUNCTION get_staff_management(p_facility_id bigint) TO authenticated;
    GRANT EXECUTE ON FUNCTION lift_suspension(p_facility_id bigint, p_suspension_id bigint) TO authenticated;
    GRANT EXECUTE ON FUNCTION list_active_suspensions(p_facility_id bigint, p_guest_ids bigint[]) TO authenticated;
    GRANT EXECUTE ON FUNCTION list_activities_on(p_facility_id bigint, p_date date) TO authenticated;
    GRANT EXECUTE ON FUNCTION list_bin_options(p_facility_id bigint) TO authenticated;
    GRANT EXECUTE ON FUNCTION list_emergency_contacts(p_facility_id bigint, p_guest_id bigint) TO authenticated;
    GRANT EXECUTE ON FUNCTION list_guest_activities(p_facility_id bigint, p_guest_id bigint) TO authenticated;
    GRANT EXECUTE ON FUNCTION list_guest_suspensions(p_facility_id bigint, p_guest_id bigint) TO authenticated;
    GRANT EXECUTE ON FUNCTION list_guests(p_facility_id bigint, p_page integer, p_size integer) TO authenticated;
    GRANT EXECUTE ON FUNCTION list_potential_duplicates(p_facility_id bigint, p_guest_id bigint) TO authenticated;
    GRANT EXECUTE ON FUNCTION list_reservations(p_facility_id bigint, p_service_date date) TO authenticated;
    GRANT EXECUTE ON FUNCTION list_storage_bin_inventory(p_facility_id bigint) TO authenticated;
    GRANT EXECUTE ON FUNCTION list_suspension_rule_options(p_facility_id bigint) TO authenticated;
    GRANT EXECUTE ON FUNCTION mark_storage_bin_clean(p_facility_id bigint, p_storage_bin_id bigint) TO authenticated;
    GRANT EXECUTE ON FUNCTION merge_guest(p_facility_id bigint, p_source_guest_id bigint, p_target_guest_id bigint) TO authenticated;
    GRANT EXECUTE ON FUNCTION record_activity(p_facility_id bigint, p_guest_id bigint, p_activity_type text, p_attendance_date date) TO authenticated;
    GRANT EXECUTE ON FUNCTION remove_activity(p_facility_id bigint, p_activity_id bigint) TO authenticated;
    GRANT EXECUTE ON FUNCTION remove_reservation(p_facility_id bigint, p_reservation_id bigint) TO authenticated;
    GRANT EXECUTE ON FUNCTION remove_staff_from_facility(p_facility_id bigint, p_email text) TO authenticated;
    GRANT EXECUTE ON FUNCTION search_guests(p_facility_id bigint, p_name text, p_page integer, p_size integer) TO authenticated;
    GRANT EXECUTE ON FUNCTION update_facility_configuration(p_facility_id bigint, p_configuration jsonb) TO authenticated;
    GRANT EXECUTE ON FUNCTION update_facility_staff_roles(p_facility_id bigint, p_email text, p_role_codes text[]) TO authenticated;
    GRANT EXECUTE ON FUNCTION update_guest(p_facility_id bigint, p_guest_id bigint, p_guest jsonb) TO authenticated;
    GRANT EXECUTE ON FUNCTION update_reservation(p_facility_id bigint, p_reservation_id bigint, p_requested_name text, p_program_code text, p_late_arrival_reason text, p_notes text) TO authenticated;
    GRANT EXECUTE ON FUNCTION update_reservation_bin(p_facility_id bigint, p_reservation_id bigint, p_storage_bin_id bigint) TO authenticated;
    GRANT EXECUTE ON FUNCTION update_reservation_status(p_facility_id bigint, p_reservation_id bigint, p_status text) TO authenticated;
    GRANT EXECUTE ON FUNCTION update_role_details(p_facility_id bigint, p_role_code text, p_display_name text, p_description text) TO authenticated;
    GRANT EXECUTE ON FUNCTION update_role_permissions(p_facility_id bigint, p_role_code text, p_permission_codes text[]) TO authenticated;
END;
$$;
