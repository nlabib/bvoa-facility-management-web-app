-- Give every facility numbered storage bins so staff can assign them on the
-- Guest List. A facility's bin_count decides how many; facilities without
-- one get 30. Existing bins are kept and only missing numbers are added, so
-- the migration is safe to re-run.
UPDATE facility SET bin_count = 30 WHERE bin_count IS NULL;

INSERT INTO storage_bin (facility_id, bin_number, linens_fresh)
SELECT f.id, n, TRUE
FROM facility f
CROSS JOIN LATERAL generate_series(1, f.bin_count) AS n
WHERE NOT EXISTS (
    SELECT 1 FROM storage_bin b WHERE b.facility_id = f.id AND b.bin_number = n
);
