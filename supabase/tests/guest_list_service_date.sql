-- Port of backend GuestListServiceDateTests (issue #87): a new day's guest
-- list opens at 12:00 PM Eastern, including across daylight saving time.

BEGIN;
\ir lib/helpers.sql

SELECT test.assert_equal(bvoa_service_date_at('2026-12-25T16:59:00Z'), DATE '2026-12-24',
    'at 11:59 AM EST the previous day''s list is still current');
SELECT test.assert_equal(bvoa_service_date_at('2026-12-25T17:00:00Z'), DATE '2026-12-25',
    'the new day''s list opens at 12:00 PM EST');
SELECT test.assert_equal(bvoa_service_date_at('2026-07-04T16:00:00Z'), DATE '2026-07-04',
    'in summer the list opens at 12:00 PM EDT');
SELECT test.assert_equal(bvoa_service_date_at('2026-07-04T15:59:00Z'), DATE '2026-07-03',
    'in summer 11:59 AM EDT is still the previous day''s list');
SELECT test.assert_equal(bvoa_current_service_date(), bvoa_service_date_at(now()),
    'the current service date uses the same rule');

ROLLBACK;
