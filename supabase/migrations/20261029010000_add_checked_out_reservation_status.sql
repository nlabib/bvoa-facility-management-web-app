ALTER TABLE reservations DROP CONSTRAINT IF EXISTS chk_reservation_status;

ALTER TABLE reservations
    ADD CONSTRAINT chk_reservation_status CHECK
        (status IN ('CALLED_IN', 'BIN_ASSIGNED', 'CHECKED_IN', 'OVERFLOW', 'NO_SHOW',
                    'CANCELLED_EARLY', 'CANCELLED_LATE', 'LEFT_EARLY', 'LEFT_LATE',
                    'CHECKED_OUT'));
