-- Issue #108: one evening at the shelter, start to finish, through the same
-- functions the app calls. Front desk staff hold the everyday permissions
-- only (no survey reading, no facility setup), as baseline staff would.
--
--   1. Call-in: find a returning guest by any part of their name; a caller
--      with no profile gets a name-only one; both go on tonight's list.
--   2. Late arrival with a structured reason; a caller who cancels.
--   3. Check-in at the door and the storeroom, with a bin.
--   4. 8 PM: a no-show stays on the list but holds no bin; a guest who
--      leaves early frees their bin and marks its linens used.
--   5. Linens: "mark all clean" washes free bins only.
--   6. Intake survey: front desk can give it (and fill in the profile) but
--      cannot read it back later.
--   7. Guest profile: stay history counts real stays only.
--   8. Deleting a profile keeps the night's list intact.
BEGIN;

INSERT INTO facility (id,name) VALUES (98701,'Nightly workflow shelter');
INSERT INTO staff_users (id,email,enabled) VALUES
  (98701,'nightly-front-desk@example.test',true),
  (98702,'nightly-admin@example.test',true);
INSERT INTO roles (id,code,display_name,enabled) VALUES
  (98701,'NIGHTLY_FRONT_DESK','Front desk',true),
  (98702,'NIGHTLY_ADMIN','Administrator',true);
INSERT INTO role_permissions (role_id,permission_id)
  SELECT 98701,id FROM permissions WHERE code IN ('GUEST_READ','GUEST_CREATE','GUEST_UPDATE',
    'RESERVATION_READ','RESERVATION_CREATE','RESERVATION_UPDATE','BIN_ASSIGN','ACTIVITY_CREATE',
    'SURVEY_ADMINISTER','STORAGE_BIN_MANAGE');
INSERT INTO role_permissions (role_id,permission_id) SELECT 98702,id FROM permissions;
INSERT INTO facility_staff_roles (staff_user_id,facility_id,role_id) VALUES
  (98701,98701,98701),(98702,98701,98702);
INSERT INTO storage_bin (id,facility_id,bin_number,linens_fresh,last_used_date) VALUES
  (98701,98701,1,true,CURRENT_DATE - 9),
  (98702,98701,2,true,CURRENT_DATE - 3),
  (98703,98701,3,false,CURRENT_DATE - 1);
SELECT set_config('request.jwt.claims','{"email":"nightly-front-desk@example.test"}',true);

DO $$
DECLARE
  v_today date := bvoa_current_service_date();
  v_bobby bigint; v_newcomer bigint; v_maria bigint; v_casey bigint;
  r_bobby bigint; r_newcomer bigint; r_maria bigint; r_casey bigint;
  v_found jsonb; v_item jsonb; v_list jsonb; v_options jsonb; v_history jsonb;
  v_count integer; v_failed boolean;
BEGIN
  -- Returning guests already have profiles.
  v_bobby := (create_guest(98701,'{"firstName":"Robert","middleNames":"Lee","lastName":"Nightly","preferredName":"Bobby"}')->>'id')::bigint;
  v_maria := (create_guest(98701,'{"firstName":"Maria","lastName":"Nightly"}')->>'id')::bigint;
  v_casey := (create_guest(98701,'{"firstName":"Casey","lastName":"Nightly"}')->>'id')::bigint;

  -- 1. Call-in: search by goes-by name, middle name, or partial first + last.
  FOREACH v_item IN ARRAY ARRAY['"bobby"','"lee nightly"','"rob nigh"']::jsonb[] LOOP
    v_found := search_guests(98701, v_item #>> '{}', 0, 20);
    IF NOT (v_found->'content' @> jsonb_build_array(jsonb_build_object('id', v_bobby))) THEN
      RAISE EXCEPTION 'Call-in search for % did not find the guest: %', v_item, v_found;
    END IF;
  END LOOP;
  IF (search_guests(98701, 'bobby maria', 0, 20)->'page'->>'totalElements')::int <> 0 THEN
    RAISE EXCEPTION 'Every search word must match the same guest';
  END IF;

  -- No match: the caller gets a name-only profile and goes on the list.
  IF (search_guests(98701, 'Newcomer', 0, 20)->'page'->>'totalElements')::int <> 0 THEN
    RAISE EXCEPTION 'Unexpected match for a new caller';
  END IF;
  v_newcomer := (create_guest(98701,'{"firstName":"Newcomer"}')->>'id')::bigint;

  r_bobby := (create_reservation(98701, v_today, 'Bobby Nightly', v_bobby)->>'reservationId')::bigint;
  r_newcomer := (create_reservation(98701, v_today, 'Newcomer', v_newcomer)->>'reservationId')::bigint;
  r_maria := (create_reservation(98701, v_today, 'Maria Nightly', v_maria)->>'reservationId')::bigint;
  r_casey := (create_reservation(98701, v_today, 'Casey Nightly', v_casey)->>'reservationId')::bigint;

  v_list := list_reservations(98701, v_today);
  IF jsonb_array_length(v_list) <> 4
     OR NOT (v_list @> jsonb_build_array(jsonb_build_object('reservationId', r_bobby, 'status', 'CALLED_IN', 'requestedName', 'Bobby Nightly'))) THEN
    RAISE EXCEPTION 'Tonight''s list after call-in is wrong: %', v_list;
  END IF;
  IF NOT (v_list @> jsonb_build_array(jsonb_build_object('reservationId', r_bobby, 'confirmationCount', 0))) THEN
    RAISE EXCEPTION 'A call-in should start with zero station confirmations';
  END IF;

  -- 2. A late arrival is recorded with a structured reason.
  v_item := update_reservation(98701, r_maria, NULL, NULL, 'work', 'Shift ends at 11');
  IF v_item->>'lateArrivalReason' IS DISTINCT FROM 'WORK' OR v_item->>'notes' IS DISTINCT FROM 'Shift ends at 11' THEN
    RAISE EXCEPTION 'Late-arrival reason not saved: %', v_item;
  END IF;
  v_failed := false;
  BEGIN PERFORM update_reservation(98701, r_maria, NULL, NULL, 'shopping', NULL);
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_failed := true; END;
  IF NOT v_failed THEN RAISE EXCEPTION 'An unknown late-arrival reason was accepted'; END IF;

  -- The newcomer calls back to cancel: off the list, but the record is kept.
  PERFORM remove_reservation(98701, r_newcomer);
  IF list_reservations(98701, v_today) @> jsonb_build_array(jsonb_build_object('reservationId', r_newcomer)) THEN
    RAISE EXCEPTION 'Cancelled caller is still on tonight''s list';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM reservations WHERE id = r_newcomer AND status = 'CANCELLED_EARLY') THEN
    RAISE EXCEPTION 'Cancelled reservation was not kept for reporting';
  END IF;

  -- 3. Check-in: door, then storeroom with a free bin.
  v_options := list_bin_options(98701);
  IF jsonb_array_length(v_options) <> 3 OR v_options @> '[{"available":false}]'::jsonb THEN
    RAISE EXCEPTION 'All three bins should be free before check-in: %', v_options;
  END IF;
  PERFORM update_reservation_status(98701, r_bobby, 'CHECKED_IN');
  PERFORM update_reservation_status(98701, r_bobby, 'CHECKED_IN');
  v_item := (SELECT e FROM jsonb_array_elements(list_reservations(98701, v_today)) e WHERE (e->>'reservationId')::bigint = r_bobby);
  IF (v_item->>'confirmationCount')::int IS DISTINCT FROM 1
     OR NOT EXISTS (SELECT 1 FROM check_in_confirmations WHERE reservation_id = r_bobby AND station = 'FRONT_ENTRANCE') THEN
    RAISE EXCEPTION 'Front entrance should create exactly one confirmation: %', v_item;
  END IF;
  UPDATE storage_bin SET linen_cleaning_count = 3 WHERE id = 98701;
  PERFORM update_reservation_bin(98701, r_bobby, 98701);
  PERFORM update_reservation_status(98701, r_casey, 'CHECKED_IN');
  PERFORM update_reservation_bin(98701, r_casey, 98702);

  v_item := (SELECT e FROM jsonb_array_elements(list_reservations(98701, v_today)) e WHERE (e->>'reservationId')::bigint = r_bobby);
  IF v_item->>'status' <> 'CHECKED_IN' OR (v_item->>'assignedBinId')::bigint <> 98701
     OR (v_item->>'confirmationCount')::int <> 2 OR (v_item->>'checkedInGuestId')::bigint <> v_bobby THEN
    RAISE EXCEPTION 'Check-in did not record both stations and the bin: %', v_item;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM check_in_confirmations WHERE reservation_id = r_bobby AND station = 'STORAGE_AREA') THEN
    RAISE EXCEPTION 'Storage-area confirmation was not recorded';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM storage_bin WHERE id = 98701 AND linen_cleaning_count = 0 AND linens_fresh = false) THEN
    RAISE EXCEPTION 'Bin assignment did not reset its linen counter and mark linens used';
  END IF;
  IF NOT (list_bin_options(98701) @> '[{"id":98701,"available":false},{"id":98702,"available":false},{"id":98703,"available":true}]'::jsonb) THEN
    RAISE EXCEPTION 'Bins in use are still offered as free: %', list_bin_options(98701);
  END IF;
  v_failed := false;
  BEGIN PERFORM update_reservation_bin(98701, r_maria, 98701);
  EXCEPTION WHEN OTHERS THEN v_failed := true; END;
  IF NOT v_failed THEN RAISE EXCEPTION 'A bin already in use was given to a second guest'; END IF;

  -- 4. 8 PM: Maria never arrives. She stays on the list, marked NO_SHOW.
  PERFORM update_reservation_status(98701, r_maria, 'NO_SHOW');
  IF NOT (list_reservations(98701, v_today) @> jsonb_build_array(jsonb_build_object('reservationId', r_maria, 'status', 'NO_SHOW', 'assignedBinId', NULL))) THEN
    RAISE EXCEPTION 'No-show should stay on the list without a bin: %', list_reservations(98701, v_today);
  END IF;

  -- Casey leaves early: bin 2 is freed and its linens count as used.
  PERFORM update_reservation_status(98701, r_casey, 'LEFT_EARLY');
  IF NOT EXISTS (SELECT 1 FROM storage_bin WHERE id = 98702 AND linens_fresh = false)
     OR EXISTS (SELECT 1 FROM bin_assignments WHERE reservation_id = r_casey AND released_at IS NULL) THEN
    RAISE EXCEPTION 'Leaving early did not free the bin and mark its linens used';
  END IF;

  -- 5. Linens: wash every free bin that needs it; bin 1 is in use and is skipped.
  UPDATE storage_bin SET linens_fresh = false WHERE id = 98701;
  v_count := mark_all_available_storage_bins_clean(98701);
  IF v_count <> 2
     OR NOT EXISTS (SELECT 1 FROM storage_bin WHERE id = 98702 AND linens_fresh AND last_washed_date = CURRENT_DATE)
     OR NOT EXISTS (SELECT 1 FROM storage_bin WHERE id = 98703 AND linens_fresh)
     OR NOT EXISTS (SELECT 1 FROM storage_bin WHERE id = 98701 AND linens_fresh = false) THEN
    RAISE EXCEPTION 'Mark-all-clean washed the wrong bins (count %)', v_count;
  END IF;

  -- 6. Intake survey: front desk gives it and the answers fill in the profile.
  PERFORM submit_intake_survey(98701, v_bobby,
    '{"dateOfBirth":"1980-04-02","gender":"Man","disabilityAffectsMovement":"Yes","mobilityDisabilityDetails":"Uses a cane","veteran":"Yes"}', true);
  IF NOT EXISTS (SELECT 1 FROM guests WHERE id = v_bobby AND date_of_birth = '1980-04-02' AND gender = 'Man'
                 AND disability_affects_movement AND mobility_disability_details = 'Uses a cane'
                 AND first_name = 'Robert' AND middle_names = 'Lee'
                 AND last_name = 'Nightly' AND preferred_name = 'Bobby') THEN
    RAISE EXCEPTION 'Survey answers did not fill in the profile';
  END IF;
  -- ...but baseline staff cannot read the confidential answers back.
  v_failed := false;
  BEGIN PERFORM get_intake_survey(98701, v_bobby);
  EXCEPTION WHEN insufficient_privilege THEN v_failed := true; END;
  IF NOT v_failed THEN RAISE EXCEPTION 'Front desk staff could read a completed survey'; END IF;
  PERFORM set_config('request.jwt.claims','{"email":"nightly-admin@example.test"}',true);
  IF get_intake_survey(98701, v_bobby)->'responses'->>'veteran' IS DISTINCT FROM 'Yes' THEN
    RAISE EXCEPTION 'An administrator could not read the survey';
  END IF;
  PERFORM set_config('request.jwt.claims','{"email":"nightly-front-desk@example.test"}',true);

  -- 7. Profile stay history: Bobby and Casey stayed; Maria (no-show) did not.
  v_history := get_guest_stay_history(98701, v_bobby);
  IF v_history->>'lastStay' IS DISTINCT FROM v_today::text
     OR v_history->'years' <> jsonb_build_array(jsonb_build_object('year', extract(year FROM v_today)::int, 'count', 1)) THEN
    RAISE EXCEPTION 'Stay history wrong for a checked-in guest: %', v_history;
  END IF;
  IF get_guest_stay_history(98701, v_casey)->>'lastStay' IS DISTINCT FROM v_today::text THEN
    RAISE EXCEPTION 'A guest who left early should still count as having stayed';
  END IF;
  v_history := get_guest_stay_history(98701, v_maria);
  IF v_history->>'lastStay' IS NOT NULL OR v_history->'years' <> '[]'::jsonb THEN
    RAISE EXCEPTION 'A no-show was counted as a stay: %', v_history;
  END IF;

  -- 8. Deleting Casey's profile keeps the night's list entry.
  PERFORM delete_guest(98701, v_casey);
  v_item := (SELECT e FROM jsonb_array_elements(list_reservations(98701, v_today)) e WHERE (e->>'reservationId')::bigint = r_casey);
  IF v_item IS NULL OR (v_item->>'guestProfileDeleted')::boolean IS DISTINCT FROM true OR v_item->>'listedGuestId' IS NOT NULL THEN
    RAISE EXCEPTION 'Deleting a profile broke the guest list entry: %', v_item;
  END IF;
END;
$$;

ROLLBACK;
