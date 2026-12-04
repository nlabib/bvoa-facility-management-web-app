-- Port of backend StorageBinManagementTests (issue #87): bin inventory and
-- marking linens clean, limited to the caller's facility.

BEGIN;
\ir lib/helpers.sql

INSERT INTO facility (id, name) VALUES (92503, 'Storage Bin Test Facility'), (92504, 'Other Facility');
SELECT test.grant_permission('bins@example.org', 92503, code)
FROM unnest(ARRAY['STORAGE_BIN_MANAGE', 'RESERVATION_CREATE']) AS code;
SELECT test.grant_permission('bins@example.org', 92504, 'STORAGE_BIN_MANAGE');

INSERT INTO storage_bin (bin_number, facility_id, linens_fresh) VALUES (4, 92503, FALSE) RETURNING id AS dirty_bin_id \gset
INSERT INTO storage_bin (bin_number, facility_id, linens_fresh) VALUES (2, 92503, TRUE);
INSERT INTO storage_bin (bin_number, facility_id, linens_fresh) VALUES (1, 92503, FALSE) RETURNING id AS assigned_bin_id \gset
SELECT bvoa_current_service_date() AS service_date \gset

SELECT test.sign_in('bins@example.org');

-- listsFacilityBinsAndMarksAvailableBinClean
DO $$
DECLARE v_inventory jsonb := test.call('SELECT list_storage_bin_inventory(92503)');
BEGIN
    PERFORM test.assert_equal(jsonb_array_length(v_inventory), 3, 'inventory lists only this facility''s bins');
    PERFORM test.assert_equal(
        (SELECT jsonb_agg(bin -> 'binNumber') FROM jsonb_array_elements(v_inventory) AS bin),
        '[1, 2, 4]'::jsonb, 'inventory is sorted by bin number');
    PERFORM test.assert_equal((v_inventory -> 1 ->> 'available')::boolean, TRUE, 'an unassigned bin is available');
    PERFORM test.assert_equal((v_inventory -> 2 ->> 'linensFresh')::boolean, FALSE, 'a bin that needs washing is flagged');
END $$;

SELECT mark_storage_bin_clean(92503, :dirty_bin_id);
SELECT test.sign_out();
SELECT test.assert_equal((SELECT last_washed_date FROM storage_bin WHERE id = :dirty_bin_id), CURRENT_DATE,
    'marking a bin clean records today as its wash date');
SELECT test.assert_equal((SELECT linens_fresh FROM storage_bin WHERE id = :dirty_bin_id), TRUE,
    'marking a bin clean marks its linens fresh');

-- cannotMarkAnAssignedBinClean
SELECT test.sign_in('bins@example.org');
SELECT create_reservation(92503, :'service_date', 'Bin Guest', NULL, NULL, NULL, NULL) ->> 'reservationId' AS reservation_id \gset
SELECT test.sign_out();
INSERT INTO bin_assignments (reservation_id, storage_bin_id, assigned_by_staff_user_id)
SELECT :reservation_id, :assigned_bin_id, id FROM staff_users WHERE email = 'bins@example.org';
SELECT test.sign_in('bins@example.org');
SELECT test.expect_failure('SELECT mark_storage_bin_clean(92503, ' || :assigned_bin_id || ')', '409',
    'a bin assigned to a guest tonight cannot be marked clean');
SELECT test.sign_out();
SELECT test.assert_equal((SELECT linens_fresh FROM storage_bin WHERE id = :assigned_bin_id), FALSE,
    'the assigned bin stays marked as needing a wash');

-- cannotManageABinFromAnotherFacility
SELECT test.sign_in('bins@example.org');
SELECT test.expect_failure('SELECT mark_storage_bin_clean(92504, ' || :dirty_bin_id || ')', '404',
    'a bin cannot be managed through another facility');
SELECT test.sign_out();

ROLLBACK;
