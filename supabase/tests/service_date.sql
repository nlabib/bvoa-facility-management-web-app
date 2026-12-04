BEGIN;
DO $$
BEGIN
    IF bvoa_service_date_at('2026-12-25 16:59:00+00') IS DISTINCT FROM DATE '2026-12-24'
       OR bvoa_service_date_at('2026-12-25 17:00:00+00') IS DISTINCT FROM DATE '2026-12-25'
       OR bvoa_service_date_at('2026-07-04 15:59:00+00') IS DISTINCT FROM DATE '2026-07-03'
       OR bvoa_service_date_at('2026-07-04 16:00:00+00') IS DISTINCT FROM DATE '2026-07-04'
       OR bvoa_current_service_date() IS DISTINCT FROM bvoa_service_date_at(now()) THEN
        RAISE EXCEPTION 'Eastern service date rollover failed';
    END IF;
END;
$$;
ROLLBACK;
