-- The original facility schema used SERIAL/INTEGER identifiers, while the
-- JPA entities consistently model those identifiers as Long.  PostgreSQL
-- schema validation therefore rejects associations such as
-- activities.facility_id.  Convert the legacy identifiers and their foreign
-- keys together so existing data remains valid and future code has one ID
-- width throughout the API.

ALTER TABLE facility_settings DROP CONSTRAINT IF EXISTS facility_settings_facility_id_fkey;
ALTER TABLE room DROP CONSTRAINT IF EXISTS room_facility_id_fkey;
ALTER TABLE bed DROP CONSTRAINT IF EXISTS bed_room_id_fkey;
ALTER TABLE storage_bin DROP CONSTRAINT IF EXISTS storage_bin_facility_id_fkey;
ALTER TABLE facility_guest_types_enabled DROP CONSTRAINT IF EXISTS facility_guest_types_enabled_facility_id_fkey;
ALTER TABLE bed_tags DROP CONSTRAINT IF EXISTS bed_tags_bed_id_fkey;
ALTER TABLE bed_tags DROP CONSTRAINT IF EXISTS bed_tags_tag_id_fkey;
ALTER TABLE storage_bin_tags DROP CONSTRAINT IF EXISTS storage_bin_tags_storage_bin_id_fkey;
ALTER TABLE storage_bin_tags DROP CONSTRAINT IF EXISTS storage_bin_tags_tag_id_fkey;
ALTER TABLE facility_staff_roles DROP CONSTRAINT IF EXISTS facility_staff_roles_facility_id_fkey;
ALTER TABLE facility_staff_permission_overrides DROP CONSTRAINT IF EXISTS facility_staff_permission_overrides_facility_id_fkey;
ALTER TABLE reservation_requests DROP CONSTRAINT IF EXISTS reservation_requests_facility_id_fkey;
ALTER TABLE reservations DROP CONSTRAINT IF EXISTS reservations_facility_id_fkey;
ALTER TABLE reservations DROP CONSTRAINT IF EXISTS reservations_checked_in_guest_id_fkey;
ALTER TABLE reservations DROP CONSTRAINT IF EXISTS reservations_listed_guest_id_fkey;
ALTER TABLE bin_assignments DROP CONSTRAINT IF EXISTS bin_assignments_storage_bin_id_fkey;
ALTER TABLE activities DROP CONSTRAINT IF EXISTS activities_guest_id_fkey;
ALTER TABLE activities DROP CONSTRAINT IF EXISTS activities_facility_id_fkey;

-- This trigger references bin_assignments.storage_bin_id and PostgreSQL does
-- not allow that column's type to change while the trigger is installed.
DROP TRIGGER IF EXISTS trg_verify_bin_assignment_facility ON bin_assignments;

ALTER TABLE facility ALTER COLUMN id TYPE BIGINT;
ALTER TABLE guests ALTER COLUMN id TYPE BIGINT;
ALTER TABLE facility_settings ALTER COLUMN id TYPE BIGINT;
ALTER TABLE room ALTER COLUMN id TYPE BIGINT;
ALTER TABLE bed ALTER COLUMN id TYPE BIGINT;
ALTER TABLE storage_bin ALTER COLUMN id TYPE BIGINT;
ALTER TABLE tags ALTER COLUMN id TYPE BIGINT;

ALTER SEQUENCE IF EXISTS facility_id_seq AS BIGINT;
ALTER SEQUENCE IF EXISTS guests_id_seq AS BIGINT;
ALTER SEQUENCE IF EXISTS facility_settings_id_seq AS BIGINT;
ALTER SEQUENCE IF EXISTS room_id_seq AS BIGINT;
ALTER SEQUENCE IF EXISTS bed_id_seq AS BIGINT;
ALTER SEQUENCE IF EXISTS storage_bin_id_seq AS BIGINT;
ALTER SEQUENCE IF EXISTS tags_id_seq AS BIGINT;

ALTER TABLE facility_settings ALTER COLUMN facility_id TYPE BIGINT;
ALTER TABLE room ALTER COLUMN facility_id TYPE BIGINT;
ALTER TABLE bed ALTER COLUMN room_id TYPE BIGINT;
ALTER TABLE storage_bin ALTER COLUMN facility_id TYPE BIGINT;
ALTER TABLE facility_guest_types_enabled ALTER COLUMN facility_id TYPE BIGINT;
ALTER TABLE bed_tags ALTER COLUMN bed_id TYPE BIGINT;
ALTER TABLE bed_tags ALTER COLUMN tag_id TYPE BIGINT;
ALTER TABLE storage_bin_tags ALTER COLUMN storage_bin_id TYPE BIGINT;
ALTER TABLE storage_bin_tags ALTER COLUMN tag_id TYPE BIGINT;
ALTER TABLE facility_staff_roles ALTER COLUMN facility_id TYPE BIGINT;
ALTER TABLE facility_staff_permission_overrides ALTER COLUMN facility_id TYPE BIGINT;
ALTER TABLE reservation_requests ALTER COLUMN facility_id TYPE BIGINT;
ALTER TABLE reservations ALTER COLUMN facility_id TYPE BIGINT;
ALTER TABLE reservations ALTER COLUMN checked_in_guest_id TYPE BIGINT;
ALTER TABLE reservations ALTER COLUMN listed_guest_id TYPE BIGINT;
ALTER TABLE bin_assignments ALTER COLUMN storage_bin_id TYPE BIGINT;
ALTER TABLE activities ALTER COLUMN guest_id TYPE BIGINT;
ALTER TABLE activities ALTER COLUMN facility_id TYPE BIGINT;

ALTER TABLE facility_settings
    ADD CONSTRAINT facility_settings_facility_id_fkey
    FOREIGN KEY (facility_id) REFERENCES facility(id);
ALTER TABLE room
    ADD CONSTRAINT room_facility_id_fkey
    FOREIGN KEY (facility_id) REFERENCES facility(id);
ALTER TABLE bed
    ADD CONSTRAINT bed_room_id_fkey
    FOREIGN KEY (room_id) REFERENCES room(id);
ALTER TABLE storage_bin
    ADD CONSTRAINT storage_bin_facility_id_fkey
    FOREIGN KEY (facility_id) REFERENCES facility(id);
ALTER TABLE facility_guest_types_enabled
    ADD CONSTRAINT facility_guest_types_enabled_facility_id_fkey
    FOREIGN KEY (facility_id) REFERENCES facility(id);
ALTER TABLE bed_tags
    ADD CONSTRAINT bed_tags_bed_id_fkey
    FOREIGN KEY (bed_id) REFERENCES bed(id);
ALTER TABLE bed_tags
    ADD CONSTRAINT bed_tags_tag_id_fkey
    FOREIGN KEY (tag_id) REFERENCES tags(id);
ALTER TABLE storage_bin_tags
    ADD CONSTRAINT storage_bin_tags_storage_bin_id_fkey
    FOREIGN KEY (storage_bin_id) REFERENCES storage_bin(id);
ALTER TABLE storage_bin_tags
    ADD CONSTRAINT storage_bin_tags_tag_id_fkey
    FOREIGN KEY (tag_id) REFERENCES tags(id);
ALTER TABLE facility_staff_roles
    ADD CONSTRAINT facility_staff_roles_facility_id_fkey
    FOREIGN KEY (facility_id) REFERENCES facility(id) ON DELETE CASCADE;
ALTER TABLE facility_staff_permission_overrides
    ADD CONSTRAINT facility_staff_permission_overrides_facility_id_fkey
    FOREIGN KEY (facility_id) REFERENCES facility(id) ON DELETE CASCADE;
ALTER TABLE reservation_requests
    ADD CONSTRAINT reservation_requests_facility_id_fkey
    FOREIGN KEY (facility_id) REFERENCES facility(id);
ALTER TABLE reservations
    ADD CONSTRAINT reservations_facility_id_fkey
    FOREIGN KEY (facility_id) REFERENCES facility(id);
ALTER TABLE reservations
    ADD CONSTRAINT reservations_checked_in_guest_id_fkey
    FOREIGN KEY (checked_in_guest_id) REFERENCES guests(id);
ALTER TABLE reservations
    ADD CONSTRAINT reservations_listed_guest_id_fkey
    FOREIGN KEY (listed_guest_id) REFERENCES guests(id);
ALTER TABLE bin_assignments
    ADD CONSTRAINT bin_assignments_storage_bin_id_fkey
    FOREIGN KEY (storage_bin_id) REFERENCES storage_bin(id);
ALTER TABLE activities
    ADD CONSTRAINT activities_guest_id_fkey
    FOREIGN KEY (guest_id) REFERENCES guests(id);
ALTER TABLE activities
    ADD CONSTRAINT activities_facility_id_fkey
    FOREIGN KEY (facility_id) REFERENCES facility(id);

CREATE TRIGGER trg_verify_bin_assignment_facility
BEFORE INSERT OR UPDATE OF reservation_id, storage_bin_id ON bin_assignments
FOR EACH ROW EXECUTE FUNCTION verify_bin_assignment_facility();
