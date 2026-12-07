#!/usr/bin/env bash
# Run only against a disposable migrated database. Uses the normal PG* variables.
set -euo pipefail
tmp_dir=$(mktemp -d)
fixture_ready=false
cleanup() {
  if [ "$fixture_ready" = true ]; then
  psql -X -v ON_ERROR_STOP=1 -q <<'SQL'
DELETE FROM check_in_confirmations WHERE reservation_id IN (95001, 95002);
DELETE FROM bin_assignments WHERE reservation_id IN (95001, 95002);
DELETE FROM reservations WHERE id IN (95001, 95002);
DELETE FROM reservation_requests WHERE id IN (95001, 95002);
DELETE FROM storage_bin WHERE id = 95001;
DELETE FROM facility_staff_roles WHERE staff_user_id = 95001;
DELETE FROM role_permissions WHERE role_id = 95001;
DELETE FROM roles WHERE id = 95001;
DELETE FROM staff_users WHERE id = 95001;
DELETE FROM facility WHERE id = 95001;
SQL
  fi
  rm -r "$tmp_dir"
}
trap cleanup EXIT
psql -X -v ON_ERROR_STOP=1 -q <<'SQL'
BEGIN;
INSERT INTO facility (id, name) VALUES (95001, 'Concurrency fixture');
INSERT INTO staff_users (id, email, enabled) VALUES (95001, 'concurrency@example.test', true);
INSERT INTO roles (id, code, display_name, enabled) VALUES (95001, 'CONCURRENCY_TEST', 'Concurrency test', true);
INSERT INTO permissions (code) VALUES ('BIN_ASSIGN') ON CONFLICT (code) DO NOTHING;
INSERT INTO role_permissions (role_id, permission_id) SELECT 95001, id FROM permissions WHERE code = 'BIN_ASSIGN';
INSERT INTO facility_staff_roles (staff_user_id, facility_id, role_id) VALUES (95001, 95001, 95001);
INSERT INTO storage_bin (id, facility_id, bin_number) VALUES (95001, 95001, 1);
INSERT INTO reservation_requests (id, facility_id, service_date, requested_name, requested_name_normalized, created_by_staff_user_id)
VALUES (95001, 95001, CURRENT_DATE, 'Race One', 'race one', 95001), (95002, 95001, CURRENT_DATE, 'Race Two', 'race two', 95001);
INSERT INTO reservations (id, request_id, facility_id, service_date, status)
VALUES (95001, 95001, 95001, CURRENT_DATE, 'CHECKED_IN'), (95002, 95002, 95001, CURRENT_DATE, 'CHECKED_IN');
COMMIT;
SQL
fixture_ready=true

# Hold the first assignment open, then issue a competing request on a second
# connection. The second must block on the bin row and return a 409 conflict.
PGAPPNAME=bvoa_bin_race_first psql -X -v ON_ERROR_STOP=1 -q >"$tmp_dir/first" 2>&1 <<'SQL' &
BEGIN;
SELECT set_config('request.jwt.claims', '{"email":"concurrency@example.test"}', true);
SELECT update_reservation_bin(95001, 95001, 95001);
SELECT pg_sleep(3);
COMMIT;
SQL
first_pid=$!
ready=false
for ((i=0; i<50; i++)); do
  if [ "$(psql -X -Atqc "SELECT count(*) FROM pg_stat_activity WHERE application_name='bvoa_bin_race_first' AND wait_event='PgSleep'")" = 1 ]; then ready=true; break; fi
  sleep 0.1
done
if [ "$ready" != true ]; then wait "$first_pid" || true; cat "$tmp_dir/first"; echo 'First assignment did not reach the synchronization point' >&2; exit 1; fi
set +e
psql -X -v ON_ERROR_STOP=1 -v VERBOSITY=verbose -q >"$tmp_dir/second" 2>&1 <<'SQL'
BEGIN;
SELECT set_config('request.jwt.claims', '{"email":"concurrency@example.test"}', true);
SELECT update_reservation_bin(95001, 95002, 95001);
COMMIT;
SQL
second_status=$?
set -e
wait "$first_pid"
if [ "$second_status" -eq 0 ] || ! grep -q '23505' "$tmp_dir/second"; then cat "$tmp_dir/second"; echo 'Competing assignment did not return a conflict' >&2; exit 1; fi
count=$(psql -X -Atqc 'SELECT count(*) FROM bin_assignments WHERE storage_bin_id=95001 AND released_at IS NULL')
if [ "$count" != 1 ]; then echo "Expected one active assignment, found $count" >&2; exit 1; fi
