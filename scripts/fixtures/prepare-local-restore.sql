-- Empty application rows before loading a data-only dump. Keep this in a file
-- rather than a shell-quoted argument so it works consistently on Windows.
SET session_replication_role = replica;

DO $$
DECLARE
    tables_to_truncate text;
BEGIN
    SELECT string_agg(format('%I.%I', schemaname, tablename), ', ')
    INTO tables_to_truncate
    FROM pg_tables
    WHERE schemaname = 'public'
       OR (schemaname = 'auth' AND tablename <> 'schema_migrations');

    IF tables_to_truncate IS NOT NULL THEN
        EXECUTE 'TRUNCATE ' || tables_to_truncate || ' CASCADE';
    END IF;
END;
$$;
