package com.bvoa.facilitymanagement.services;

import com.bvoa.facilitymanagement.controllers.ReservationController.CreateReservationRequest;
import com.bvoa.facilitymanagement.models.StaffUser;
import com.bvoa.facilitymanagement.repositories.GuestSuspensionRepository;
import com.bvoa.facilitymanagement.repositories.StaffUserRepository;
import java.sql.Date;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.Locale;
import java.util.List;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/**
 * Uses row locks plus PostgreSQL partial unique indexes. The indexes remain the
 * final protection if another future code path bypasses this service.
 */
@Service
public class ReservationService {

    private static final ZoneId GUEST_LIST_ZONE = ZoneId.of("America/New_York");

    private final JdbcTemplate jdbc;
    private final StaffUserRepository staffUsers;
    private final GuestSuspensionRepository suspensions;

    public ReservationService(JdbcTemplate jdbc, StaffUserRepository staffUsers,
            GuestSuspensionRepository suspensions) {
        this.jdbc = jdbc;
        this.staffUsers = staffUsers;
        this.suspensions = suspensions;
    }

    @Transactional
    public ReservationSummary createRequest(
            Long facilityId, CreateReservationRequest request, String staffEmail) {
        if (request.serviceDate().isAfter(currentServiceDate(Instant.now()))) {
            throw badRequest("The Guest List for that date opens at 12:00 PM Eastern that day");
        }
        long staffId = staffId(staffEmail);
        String requestedName = request.requestedName().trim();
        if (requestedName.isEmpty()) {
            throw badRequest("Requested name is required");
        }
        String normalizedName = normalizeName(requestedName);
        String programCode = request.programCode() == null || request.programCode().isBlank()
            ? "EMERGENCY_SHELTER" : request.programCode().trim();
        String lateReason = normalizeLateArrivalReason(request.lateArrivalReason());
        Long guestProfileId = request.guestProfileId();
        if (guestProfileId != null) {
            lockGuestProfile(guestProfileId);
            if (suspensions.existsByFacilityIdAndGuestIdAndLiftedAtIsNullAndStartsOnLessThanEqualAndReturnsOnGreaterThan(
                    facilityId, guestProfileId, request.serviceDate(), request.serviceDate())) {
                throw conflict("This guest is suspended for the selected service date");
            }
            if (guestAlreadyOnList(facilityId, request.serviceDate(), guestProfileId)) {
                throw conflict("This guest is already on the Guest List for that date");
            }
        }

        Long requestId = jdbc.queryForObject("""
                INSERT INTO reservation_requests
                    (facility_id, service_date, requested_name, requested_name_normalized,
                     program_code, late_arrival_reason, notes, created_by_staff_user_id)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                RETURNING id
                """, Long.class, facilityId, Date.valueOf(request.serviceDate()), requestedName,
                normalizedName, programCode, lateReason, blankToNull(request.notes()), staffId);
        Long reservationId = jdbc.queryForObject("""
                INSERT INTO reservations (request_id, facility_id, service_date, listed_guest_id)
                VALUES (?, ?, ?, ?)
                RETURNING id
                """, Long.class, requestId, facilityId, Date.valueOf(request.serviceDate()), guestProfileId);
        return new ReservationSummary(reservationId, requestId, request.serviceDate(), requestedName, "CALLED_IN");
    }

    @Transactional
    public List<ReservationListItem> getNightlyReservations(Long facilityId, LocalDate serviceDate) {
        releaseCompletedStays(facilityId, currentServiceDate(Instant.now()));
        return jdbc.query("""
                SELECT r.id, r.service_date,
                       CASE
                           WHEN NULLIF(BTRIM(listed_guest.preferred_name), '') IS NOT NULL
                                AND NULLIF(BTRIM(listed_guest.last_name), '') IS NOT NULL
                           THEN CONCAT_WS(' ', NULLIF(BTRIM(listed_guest.preferred_name), ''),
                                              NULLIF(BTRIM(listed_guest.last_name), ''))
                           WHEN NULLIF(BTRIM(listed_guest.preferred_name), '') IS NOT NULL
                           THEN BTRIM(listed_guest.preferred_name)
                           WHEN NULLIF(BTRIM(listed_guest.first_name), '') IS NOT NULL
                                AND NULLIF(BTRIM(listed_guest.last_name), '') IS NOT NULL
                           THEN CONCAT_WS(' ', NULLIF(BTRIM(listed_guest.first_name), ''),
                                              NULLIF(BTRIM(listed_guest.last_name), ''))
                           WHEN NULLIF(BTRIM(listed_guest.name), '') IS NOT NULL
                           THEN listed_guest.name
                           ELSE q.requested_name
                       END AS display_name,
                       q.program_code,
                       q.late_arrival_reason, q.notes, r.status, r.listed_guest_id, r.checked_in_guest_id,
                       r.guest_profile_deleted,
                       active_bin.storage_bin_id, active_bin.bin_number,
                       last_bin.bin_number AS last_assigned_bin_number,
                       r.last_bin_selection_was_unassigned AS last_bin_was_unassigned,
                       r.bin_selection_made_at IS NOT NULL AS bin_selection_made,
                       (SELECT COUNT(*) FROM check_in_confirmations c WHERE c.reservation_id = r.id) AS confirmation_count,
                       NULLIF(BTRIM(listed_guest.preferred_name), '') AS listed_preferred_name,
                       NULLIF(BTRIM(listed_guest.last_name), '') AS listed_last_name
                FROM reservations r JOIN reservation_requests q ON q.id = r.request_id
                LEFT JOIN guests listed_guest ON listed_guest.id = r.listed_guest_id
                LEFT JOIN LATERAL (
                    SELECT a.storage_bin_id, b.bin_number
                    FROM bin_assignments a JOIN storage_bin b ON b.id = a.storage_bin_id
                    WHERE a.reservation_id = r.id AND a.released_at IS NULL
                ) active_bin ON TRUE
                LEFT JOIN LATERAL (
                    SELECT b.bin_number
                    FROM bin_assignments a JOIN storage_bin b ON b.id = a.storage_bin_id
                    WHERE a.reservation_id = r.id
                    ORDER BY a.assigned_at DESC, a.id DESC
                    LIMIT 1
                ) last_bin ON TRUE
                WHERE r.facility_id = ? AND r.service_date = ? AND r.removed_from_list_at IS NULL
                ORDER BY q.created_at, r.id
                """, (resultSet, rowNum) -> new ReservationListItem(
                    resultSet.getLong(1), resultSet.getObject(2, LocalDate.class), resultSet.getString(3),
                    resultSet.getString(4), resultSet.getString(5), resultSet.getString(6),
                    resultSet.getString(7), nullableLong(resultSet, "listed_guest_id"),
                    nullableLong(resultSet, "checked_in_guest_id"),
                    resultSet.getBoolean("guest_profile_deleted"), nullableLong(resultSet, "storage_bin_id"),
                    nullableLong(resultSet, "bin_number"), nullableLong(resultSet, "last_assigned_bin_number"),
                    resultSet.getBoolean("last_bin_was_unassigned"),
                    resultSet.getBoolean("bin_selection_made"),
                    resultSet.getInt("confirmation_count"),
                    resultSet.getString("listed_preferred_name"), resultSet.getString("listed_last_name")),
                facilityId, Date.valueOf(serviceDate));
    }

    @Transactional
    public List<StorageBinOption> getStorageBins(Long facilityId) {
        releaseCompletedStays(facilityId, currentServiceDate(Instant.now()));
        return jdbc.query("""
                SELECT b.id, b.bin_number, a.id IS NULL AS available
                FROM storage_bin b
                LEFT JOIN bin_assignments a ON a.storage_bin_id = b.id AND a.released_at IS NULL
                WHERE b.facility_id = ?
                ORDER BY (a.id IS NOT NULL), b.bin_number NULLS LAST, b.id
                """, (resultSet, rowNum) -> new StorageBinOption(
                    resultSet.getLong("id"), resultSet.getLong("bin_number"), resultSet.getBoolean("available")),
                facilityId);
    }

    @Transactional
    public List<StorageBinInventoryItem> getStorageBinInventory(Long facilityId) {
        return jdbc.query("""
                SELECT b.id, b.bin_number, b.last_used_date, b.last_washed_date, b.linens_fresh,
                       a.id IS NULL AS available
                FROM storage_bin b
                LEFT JOIN bin_assignments a ON a.storage_bin_id = b.id AND a.released_at IS NULL
                WHERE b.facility_id = ?
                ORDER BY b.bin_number NULLS LAST, b.id
                """, (resultSet, rowNum) -> new StorageBinInventoryItem(
                    resultSet.getLong("id"),
                    resultSet.getObject("bin_number", Integer.class),
                    resultSet.getObject("last_used_date", LocalDate.class),
                    resultSet.getObject("last_washed_date", LocalDate.class),
                    resultSet.getObject("linens_fresh", Boolean.class),
                    resultSet.getBoolean("available")),
                facilityId);
    }

    @Transactional
    public void markStorageBinClean(Long facilityId, Long storageBinId) {
        Long binId = jdbc.query("""
                SELECT id FROM storage_bin WHERE id = ? AND facility_id = ? FOR UPDATE
                """, resultSet -> resultSet.next() ? resultSet.getLong("id") : null,
            storageBinId, facilityId);
        if (binId == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Storage bin not found at this facility");
        }

        Integer activeAssignments = jdbc.queryForObject("""
                SELECT COUNT(*) FROM bin_assignments
                WHERE storage_bin_id = ? AND released_at IS NULL
                """, Integer.class, binId);
        if (activeAssignments != null && activeAssignments > 0) {
            throw conflict("Cannot mark a storage bin clean while it is assigned");
        }

        jdbc.update("""
                UPDATE storage_bin
                SET last_washed_date = CURRENT_DATE, linens_fresh = TRUE
                WHERE id = ? AND facility_id = ?
                """, binId, facilityId);
    }

    @Transactional
    public ReservationListItem updateReservation(
            Long facilityId, Long reservationId,
            com.bvoa.facilitymanagement.controllers.ReservationController.UpdateReservation update) {
        ReservationRow reservation = lockReservation(facilityId, reservationId);
        if (update.requestedName() != null && update.requestedName().trim().isEmpty()) {
            throw badRequest("Requested name cannot be blank");
        }
        jdbc.update("""
                UPDATE reservation_requests SET
                    requested_name = COALESCE(?, requested_name),
                    requested_name_normalized = COALESCE(?, requested_name_normalized),
                    program_code = COALESCE(?, program_code),
                    late_arrival_reason = ?, notes = ?
                WHERE id = ?
                """, blankToNull(update.requestedName()),
                update.requestedName() == null ? null : normalizeName(update.requestedName()),
                blankToNull(update.programCode()), normalizeLateArrivalReason(update.lateArrivalReason()),
                blankToNull(update.notes()), reservation.requestId());
        return getNightlyReservations(facilityId, jdbc.queryForObject(
            "SELECT service_date FROM reservations WHERE id = ?", LocalDate.class, reservationId)).stream()
            .filter(item -> item.reservationId() == reservationId).findFirst().orElseThrow();
    }

    @Transactional
    public BinAssignmentSummary assignLongestUnusedBin(Long facilityId, Long reservationId, String staffEmail) {
        ReservationRow reservation = lockReservation(facilityId, reservationId);
        ensureAssignable(reservation);
        Integer existing = jdbc.queryForObject(
            "SELECT COUNT(*) FROM bin_assignments WHERE reservation_id = ? AND released_at IS NULL",
            Integer.class, reservationId);
        if (existing != null && existing > 0) {
            throw conflict("Reservation already has an active bin assignment");
        }

        long staffId = staffId(staffEmail);
        // SKIP LOCKED allows concurrent tablets to choose separate available bins.
        Long binId = jdbc.query("""
                SELECT b.id FROM storage_bin b
                WHERE b.facility_id = ?
                  AND NOT EXISTS (
                    SELECT 1 FROM bin_assignments a
                    WHERE a.storage_bin_id = b.id AND a.released_at IS NULL)
                ORDER BY b.last_used_date ASC NULLS FIRST, b.id ASC
                FOR UPDATE SKIP LOCKED
                LIMIT 1
                """, resultSet -> resultSet.next() ? resultSet.getLong(1) : null, facilityId);
        if (binId == null) {
            throw conflict("No storage bin is available at this facility");
        }

        try {
            Long assignmentId = jdbc.queryForObject("""
                    INSERT INTO bin_assignments
                        (reservation_id, storage_bin_id, assigned_by_staff_user_id)
                    VALUES (?, ?, ?)
                    RETURNING id
                    """, Long.class, reservationId, binId, staffId);
            jdbc.update("""
                    UPDATE storage_bin
                    SET last_used_date = CURRENT_DATE, linens_fresh = FALSE, linen_cleaning_count = 0
                    WHERE id = ?
                    """, binId);
            jdbc.update("UPDATE reservations SET bin_selection_made_at = NOW() WHERE id = ?", reservationId);
            insertConfirmation(reservationId, "STORAGE_AREA", staffId);
            return new BinAssignmentSummary(assignmentId, reservationId, binId, reservation.status());
        } catch (DataIntegrityViolationException exception) {
            // The partial unique indexes are deliberately authoritative under races.
            throw conflict("The selected bin was just assigned; please try again");
        }
    }

    @Transactional
    public void updateBinAssignment(Long facilityId, Long reservationId, Long storageBinId, String staffEmail) {
        ReservationRow reservation = lockReservation(facilityId, reservationId);
        LocalDate serviceDate = jdbc.queryForObject(
            "SELECT service_date FROM reservations WHERE id = ?", LocalDate.class, reservation.id());
        Long currentBinId = jdbc.query("""
                SELECT storage_bin_id FROM bin_assignments
                WHERE reservation_id = ? AND released_at IS NULL
                """, resultSet -> resultSet.next() ? resultSet.getLong(1) : null, reservation.id());
        if (storageBinId == null) {
            Integer priorBinAssignments = jdbc.queryForObject(
                "SELECT COUNT(*) FROM bin_assignments WHERE reservation_id = ?", Integer.class, reservation.id());
            boolean hasPriorPhysicalBin = priorBinAssignments != null && priorBinAssignments > 0;
            jdbc.update("""
                    UPDATE storage_bin SET linens_fresh = FALSE
                    WHERE id IN (
                        SELECT storage_bin_id FROM bin_assignments
                        WHERE reservation_id = ? AND released_at IS NULL
                    )
                    """, reservation.id());
            jdbc.update("""
                    UPDATE bin_assignments SET released_at = NOW(), release_reason = 'UNASSIGNED'
                    WHERE reservation_id = ? AND released_at IS NULL
                    """, reservation.id());
            if ("BIN_ASSIGNED".equals(reservation.status())) {
                jdbc.update("""
                        UPDATE reservations SET status = 'CHECKED_IN', bin_selection_made_at = NOW(),
                            last_bin_selection_was_unassigned = ?
                        WHERE id = ?
                        """, !hasPriorPhysicalBin, reservation.id());
            } else {
                jdbc.update("""
                        UPDATE reservations SET bin_selection_made_at = NOW(),
                            last_bin_selection_was_unassigned = ?
                        WHERE id = ?
                        """, !hasPriorPhysicalBin, reservation.id());
            }
            insertConfirmation(reservation.id(), "STORAGE_AREA", staffId(staffEmail));
            return;
        }

        ensureAssignable(reservation);
        Long selectedBinId = jdbc.query("""
                SELECT id FROM storage_bin WHERE id = ? AND facility_id = ? FOR UPDATE
                """, resultSet -> resultSet.next() ? resultSet.getLong(1) : null, storageBinId, facilityId);
        if (selectedBinId == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Storage bin not found at this facility");
        }

        if (selectedBinId.equals(currentBinId)) return;

        if (currentBinId != null) {
            jdbc.update("UPDATE storage_bin SET linens_fresh = FALSE WHERE id = ?", currentBinId);
        }
        jdbc.update("""
                UPDATE bin_assignments SET released_at = NOW(), release_reason = 'REASSIGNED'
                WHERE reservation_id = ? AND released_at IS NULL
                """, reservation.id());
        try {
            jdbc.update("""
                    INSERT INTO bin_assignments
                        (reservation_id, storage_bin_id, assigned_by_staff_user_id)
                    VALUES (?, ?, ?)
                    """, reservation.id(), selectedBinId, staffId(staffEmail));
            jdbc.update("""
                    UPDATE storage_bin
                    SET last_used_date = CASE
                            WHEN last_used_date IS NULL OR last_used_date < ? THEN ?
                            ELSE last_used_date
                        END,
                        linens_fresh = FALSE, linen_cleaning_count = 0
                    WHERE id = ?
                    """, Date.valueOf(serviceDate), Date.valueOf(serviceDate), selectedBinId);
            jdbc.update("""
                    UPDATE reservations SET bin_selection_made_at = NOW(), last_bin_selection_was_unassigned = FALSE
                    WHERE id = ?
                    """, reservation.id());
            insertConfirmation(reservation.id(), "STORAGE_AREA", staffId(staffEmail));
        } catch (DataIntegrityViolationException exception) {
            throw conflict("This bin was just assigned to another guest; choose another bin");
        }
    }

    @Transactional
    public CheckInSummary confirmFrontEntrance(
            Long facilityId, Long reservationId, Long guestId, boolean createNameOnlyProfile, String staffEmail) {
        ReservationRow reservation = lockReservation(facilityId, reservationId);
        ensureCheckInAllowed(reservation);
        if (guestId != null && createNameOnlyProfile) {
            throw badRequest("Choose an existing guest profile or create a name-only profile, not both");
        }
        Long resolvedGuestId = guestId;
        if (resolvedGuestId != null) {
            Integer found = jdbc.queryForObject("SELECT COUNT(*) FROM guests WHERE id = ?", Integer.class, resolvedGuestId);
            if (found == null || found == 0) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Guest not found");
        } else if (createNameOnlyProfile) {
            resolvedGuestId = jdbc.queryForObject(
                "INSERT INTO guests (name) VALUES (?) RETURNING id", Long.class, reservation.requestedName());
        } else {
            throw badRequest("A guest profile must be selected or explicitly created at front-entrance check-in");
        }
        jdbc.update("UPDATE reservations SET checked_in_guest_id = ?, status = 'CHECKED_IN' WHERE id = ?",
            resolvedGuestId, reservationId);
        insertConfirmation(reservationId, "FRONT_ENTRANCE", staffId(staffEmail));
        return checkInSummary(reservationId, resolvedGuestId);
    }

    @Transactional
    public CheckInSummary confirmStorageArea(Long facilityId, Long reservationId, String staffEmail) {
        ReservationRow reservation = lockReservation(facilityId, reservationId);
        ensureCheckInAllowed(reservation);
        Integer activeAssignmentCount = jdbc.queryForObject("""
                SELECT COUNT(*) FROM bin_assignments
                WHERE reservation_id = ? AND released_at IS NULL
                """, Integer.class, reservation.id());
        if (activeAssignmentCount == null || activeAssignmentCount == 0) {
            throw conflict("Assign a bin before recording the storage-area confirmation");
        }
        insertConfirmation(reservationId, "STORAGE_AREA", staffId(staffEmail));
        return checkInSummary(reservationId, reservation.checkedInGuestId());
    }

    /** Releases an active bin while retaining the reservation, request, and audit trail. */
    @Transactional
    public ReservationStatusSummary updateOperationalStatus(
            Long facilityId, Long reservationId, String requestedStatus, String staffEmail) {
        ReservationRow reservation = lockReservation(facilityId, reservationId);
        String status = requestedStatus.trim().toUpperCase(Locale.ROOT);
        if (!("CALLED_IN".equals(status) || "CHECKED_IN".equals(status) || "OVERFLOW".equals(status)
                || "NO_SHOW".equals(status) || "CANCELLED_EARLY".equals(status)
                || "CANCELLED_LATE".equals(status) || "LEFT_EARLY".equals(status)
                || "LEFT_LATE".equals(status))) {
            throw badRequest("Status must be CALLED_IN, CHECKED_IN, OVERFLOW, NO_SHOW, CANCELLED_EARLY, CANCELLED_LATE, LEFT_EARLY, or LEFT_LATE");
        }
        if (("CHECKED_IN".equals(status) || "OVERFLOW".equals(status)) && reservation.checkedInGuestId() == null) {
            if (reservation.listedGuestId() == null) {
                throw badRequest("Link or create a guest profile before checking this guest in");
            }
            jdbc.update("UPDATE reservations SET checked_in_guest_id = ? WHERE id = ?",
                reservation.listedGuestId(), reservation.id());
        }
        if (clearsBinSelectionStatus(status)) {
            if (isCheckoutStatus(status)) {
                jdbc.update("""
                        UPDATE storage_bin
                        SET linens_fresh = FALSE
                        WHERE id IN (
                            SELECT storage_bin_id FROM bin_assignments
                            WHERE reservation_id = ? AND released_at IS NULL
                        )
                        """, reservation.id());
            }
            jdbc.update("""
                    UPDATE bin_assignments SET released_at = NOW(), release_reason = ?
                    WHERE reservation_id = ? AND released_at IS NULL
                    """, status, reservation.id());
            jdbc.update("UPDATE reservations SET bin_selection_made_at = NULL WHERE id = ?", reservation.id());
        }
        if ("CALLED_IN".equals(status)) {
            jdbc.update("DELETE FROM check_in_confirmations WHERE reservation_id = ?", reservation.id());
        } else if (clearsBinSelectionStatus(status)) {
            jdbc.update("""
                    DELETE FROM check_in_confirmations
                    WHERE reservation_id = ? AND station = 'STORAGE_AREA'
                    """, reservation.id());
        }
        jdbc.update("""
                UPDATE reservations SET status = ?, checked_in_guest_id =
                    CASE WHEN ? = 'CALLED_IN' THEN NULL ELSE checked_in_guest_id END,
                    cancelled_or_released_at = CASE WHEN ? IN ('CALLED_IN', 'CHECKED_IN', 'OVERFLOW') THEN NULL ELSE NOW() END
                WHERE id = ?
                """, status, status, status, reservation.id());
        if ("CHECKED_IN".equals(status) || "OVERFLOW".equals(status)) {
            insertConfirmation(reservation.id(), "FRONT_ENTRANCE", staffId(staffEmail));
            if (hasActiveBinOrExplicitSelection(reservation.id())) {
                insertConfirmation(reservation.id(), "STORAGE_AREA", staffId(staffEmail));
            }
        }
        return new ReservationStatusSummary(reservation.id(), status);
    }

    @Transactional
    public void removeFromGuestList(Long facilityId, Long reservationId) {
        ReservationRow reservation = lockReservation(facilityId, reservationId);
        jdbc.update("""
                UPDATE bin_assignments SET released_at = NOW(), release_reason = 'CANCELLED_EARLY'
                WHERE reservation_id = ? AND released_at IS NULL
                """, reservation.id());
        jdbc.update("""
                UPDATE reservations SET status = 'CANCELLED_EARLY',
                    cancelled_or_released_at = NOW(), removed_from_list_at = NOW()
                WHERE id = ?
                """, reservation.id());
    }

    private ReservationRow lockReservation(Long facilityId, Long reservationId) {
        return jdbc.query("""
                SELECT r.id, r.request_id, r.status, r.listed_guest_id, r.checked_in_guest_id, q.requested_name
                FROM reservations r JOIN reservation_requests q ON q.id = r.request_id
                WHERE r.id = ? AND r.facility_id = ?
                FOR UPDATE
                """, resultSet -> {
                    if (!resultSet.next()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Reservation not found");
                    long listedGuestId = resultSet.getLong("listed_guest_id");
                    Long nullableListedGuestId = resultSet.wasNull() ? null : listedGuestId;
                    long guestId = resultSet.getLong("checked_in_guest_id");
                    return new ReservationRow(resultSet.getLong("id"), resultSet.getLong("request_id"),
                        resultSet.getString("status"), nullableListedGuestId, resultSet.wasNull() ? null : guestId,
                        resultSet.getString("requested_name"));
                }, reservationId, facilityId);
    }

    private void insertConfirmation(Long reservationId, String station, long staffId) {
        jdbc.update("""
                INSERT INTO check_in_confirmations (reservation_id, station, confirmed_by_staff_user_id)
                VALUES (?, ?, ?)
                ON CONFLICT (reservation_id, station) DO NOTHING
                """, reservationId, station, staffId);
    }

    private CheckInSummary checkInSummary(Long reservationId, Long guestId) {
        Integer confirmations = jdbc.queryForObject(
            "SELECT COUNT(*) FROM check_in_confirmations WHERE reservation_id = ?", Integer.class, reservationId);
        return new CheckInSummary(reservationId, guestId, confirmations == null ? 0 : confirmations,
            confirmations != null && confirmations == 2);
    }

    private long staffId(String email) {
        StaffUser staff = staffUsers.findByEmailIgnoreCase(email)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Staff account not found"));
        return staff.getId();
    }

    private boolean guestExists(Long guestId) {
        Integer found = jdbc.queryForObject("SELECT COUNT(*) FROM guests WHERE id = ?", Integer.class, guestId);
        return found != null && found > 0;
    }

    /** Serializes same-profile additions while the database index protects all other write paths. */
    private void lockGuestProfile(Long guestId) {
        Long lockedId = jdbc.query("SELECT id FROM guests WHERE id = ? FOR UPDATE", resultSet ->
            resultSet.next() ? resultSet.getLong(1) : null, guestId);
        if (lockedId == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Guest profile not found");
        }
    }

    /**
     * A date's Guest List opens at 12:00 PM Eastern; before then the previous
     * day's list is still the current one. Package-private for tests.
     */
    public static LocalDate currentServiceDate(Instant now) {
        ZonedDateTime eastern = now.atZone(GUEST_LIST_ZONE);
        LocalDate date = eastern.toLocalDate();
        return eastern.getHour() < 12 ? date.minusDays(1) : date;
    }

    private boolean guestAlreadyOnList(Long facilityId, LocalDate serviceDate, Long guestId) {
        Integer count = jdbc.queryForObject("""
                SELECT COUNT(*) FROM reservations
                WHERE facility_id = ? AND service_date = ? AND listed_guest_id = ?
                  AND removed_from_list_at IS NULL
                """, Integer.class, facilityId, Date.valueOf(serviceDate), guestId);
        return count != null && count > 0;
    }

    /**
     * A checked-in or overflow guest is assumed to have departed normally once
     * a later Guest List is open. Preserve the status and assignment history so
     * the prior list can show "Last assigned", but make the bin available.
     */
    private void releaseCompletedStays(Long facilityId, LocalDate currentServiceDate) {
        // Clear only rows whose active bin is about to be released. A later
        // explicit Unassigned choice on an older list must remain visible.
        jdbc.update("""
                UPDATE reservations r SET bin_selection_made_at = NULL
                WHERE r.facility_id = ? AND r.service_date < ? AND r.status IN ('CHECKED_IN', 'OVERFLOW')
                  AND EXISTS (
                    SELECT 1 FROM bin_assignments a
                    WHERE a.reservation_id = r.id AND a.released_at IS NULL
                  )
                """, facilityId, Date.valueOf(currentServiceDate));
        jdbc.update("""
                UPDATE storage_bin SET linens_fresh = FALSE
                WHERE id IN (
                    SELECT a.storage_bin_id
                    FROM bin_assignments a
                    JOIN reservations r ON r.id = a.reservation_id
                    WHERE r.facility_id = ? AND r.service_date < ?
                      AND r.status IN ('CHECKED_IN', 'OVERFLOW') AND a.released_at IS NULL
                )
                """, facilityId, Date.valueOf(currentServiceDate));
        jdbc.update("""
                UPDATE bin_assignments a SET released_at = NOW(), release_reason = 'OVERNIGHT_COMPLETED'
                FROM reservations r
                WHERE r.id = a.reservation_id AND r.facility_id = ? AND r.service_date < ?
                  AND r.status IN ('CHECKED_IN', 'OVERFLOW') AND a.released_at IS NULL
                """, facilityId, Date.valueOf(currentServiceDate));
    }

    private boolean hasActiveBinOrExplicitSelection(long reservationId) {
        Integer count = jdbc.queryForObject("""
                SELECT COUNT(*) FROM reservations r
                WHERE r.id = ? AND (r.bin_selection_made_at IS NOT NULL OR EXISTS (
                    SELECT 1 FROM bin_assignments a
                    WHERE a.reservation_id = r.id AND a.released_at IS NULL))
                """, Integer.class, reservationId);
        return count != null && count > 0;
    }

    /** PostgreSQL returns SERIAL/INTEGER columns as Integer, not Long. */
    private static Long nullableLong(ResultSet resultSet, String column) throws SQLException {
        Number value = (Number) resultSet.getObject(column);
        return value == null ? null : value.longValue();
    }

    private static void ensureAssignable(ReservationRow reservation) {
        if (!("CHECKED_IN".equals(reservation.status()) || "OVERFLOW".equals(reservation.status())
                || "BIN_ASSIGNED".equals(reservation.status()))) {
            throw conflict("Reservation is not eligible for a bin assignment");
        }
    }

    private static boolean clearsBinSelectionStatus(String status) {
        return "CALLED_IN".equals(status) || "NO_SHOW".equals(status) || status.startsWith("CANCELLED")
            || isCheckoutStatus(status);
    }

    private static boolean isCheckoutStatus(String status) {
        return "LEFT_EARLY".equals(status) || "LEFT_LATE".equals(status);
    }

    private static void ensureCheckInAllowed(ReservationRow reservation) {
        if ("NO_SHOW".equals(reservation.status()) || reservation.status().startsWith("CANCELLED")
                || reservation.status().startsWith("LEFT")) {
            throw conflict("Reservation is no longer eligible for check-in");
        }
    }

    private static String normalizeName(String name) {
        return name.trim().replaceAll("\\s+", " ").toLowerCase(Locale.ROOT);
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private static String normalizeLateArrivalReason(String value) {
        String reason = blankToNull(value);
        if (reason == null) return null;
        reason = reason.toUpperCase(Locale.ROOT);
        if (!("EDUCATION".equals(reason) || "RELIGION".equals(reason) || "WORK".equals(reason))) {
            throw badRequest("Late-arrival reason must be EDUCATION, RELIGION, or WORK");
        }
        return reason;
    }

    private static ResponseStatusException conflict(String message) {
        return new ResponseStatusException(HttpStatus.CONFLICT, message);
    }

    private static ResponseStatusException badRequest(String message) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }

    private record ReservationRow(long id, long requestId, String status, Long listedGuestId,
                                  Long checkedInGuestId, String requestedName) {}

    public record ReservationSummary(long reservationId, long requestId, LocalDate serviceDate,
                                     String requestedName, String status) {}
    public record BinAssignmentSummary(long assignmentId, long reservationId, long storageBinId, String status) {}
    public record CheckInSummary(long reservationId, Long checkedInGuestId, int confirmationCount,
                                 boolean fullyConfirmed) {}
    public record ReservationStatusSummary(long reservationId, String status) {}
    public record StorageBinOption(long id, long label, boolean available) {}
    public record StorageBinInventoryItem(long id, Integer binNumber, LocalDate lastUsedDate,
                                          LocalDate lastWashedDate, Boolean linensFresh, boolean available) {}
    public record ReservationListItem(long reservationId, LocalDate serviceDate, String requestedName,
                                      String programCode, String lateArrivalReason, String notes,
                                      String status, Long listedGuestId, Long checkedInGuestId,
                                      boolean guestProfileDeleted,
                                      Long assignedBinId, Long assignedBinLabel, Long lastAssignedBinLabel,
                                      boolean lastBinWasUnassigned,
                                      boolean binSelectionMade,
                                      int confirmationCount, String preferredName, String lastName) {}
}
