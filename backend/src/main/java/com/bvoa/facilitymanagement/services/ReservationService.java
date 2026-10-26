package com.bvoa.facilitymanagement.services;

import com.bvoa.facilitymanagement.controllers.ReservationController.CreateReservationRequest;
import com.bvoa.facilitymanagement.models.StaffUser;
import com.bvoa.facilitymanagement.repositories.StaffUserRepository;
import java.sql.Date;
import java.time.LocalDate;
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

    private final JdbcTemplate jdbc;
    private final StaffUserRepository staffUsers;

    public ReservationService(JdbcTemplate jdbc, StaffUserRepository staffUsers) {
        this.jdbc = jdbc;
        this.staffUsers = staffUsers;
    }

    @Transactional
    public ReservationSummary createRequest(
            Long facilityId, CreateReservationRequest request, String staffEmail) {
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
        if (guestProfileId != null && !guestExists(guestProfileId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Guest profile not found");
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

    @Transactional(readOnly = true)
    public List<ReservationListItem> getNightlyReservations(Long facilityId, LocalDate serviceDate) {
        return jdbc.query("""
                SELECT r.id, r.service_date, q.requested_name, q.program_code,
                       q.late_arrival_reason, q.notes, r.status, r.listed_guest_id, r.checked_in_guest_id,
                       (SELECT COUNT(*) FROM check_in_confirmations c WHERE c.reservation_id = r.id)
                FROM reservations r JOIN reservation_requests q ON q.id = r.request_id
                WHERE r.facility_id = ? AND r.service_date = ?
                ORDER BY q.created_at, r.id
                """, (resultSet, rowNum) -> new ReservationListItem(
                    resultSet.getLong(1), resultSet.getObject(2, LocalDate.class), resultSet.getString(3),
                    resultSet.getString(4), resultSet.getString(5), resultSet.getString(6),
                    resultSet.getString(7), resultSet.getObject(8, Long.class), resultSet.getObject(9, Long.class),
                    resultSet.getInt(10)),
                facilityId, Date.valueOf(serviceDate));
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
            jdbc.update("UPDATE reservations SET status = 'BIN_ASSIGNED' WHERE id = ?", reservationId);
            return new BinAssignmentSummary(assignmentId, reservationId, binId, "BIN_ASSIGNED");
        } catch (DataIntegrityViolationException exception) {
            // The partial unique indexes are deliberately authoritative under races.
            throw conflict("The selected bin was just assigned; please try again");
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
        insertConfirmation(reservationId, "STORAGE_AREA", staffId(staffEmail));
        return checkInSummary(reservationId, reservation.checkedInGuestId());
    }

    /** Releases an active bin while retaining the reservation, request, and audit trail. */
    @Transactional
    public ReservationStatusSummary updateOperationalStatus(
            Long facilityId, Long reservationId, String requestedStatus, String staffEmail) {
        ReservationRow reservation = lockReservation(facilityId, reservationId);
        String status = requestedStatus.trim().toUpperCase(Locale.ROOT);
        if (!("NO_SHOW".equals(status) || "CANCELLED_EARLY".equals(status)
                || "CANCELLED_LATE".equals(status) || "LEFT_EARLY".equals(status)
                || "LEFT_LATE".equals(status))) {
            throw badRequest("Status must be NO_SHOW, CANCELLED_EARLY, CANCELLED_LATE, LEFT_EARLY, or LEFT_LATE");
        }
        jdbc.update("""
                UPDATE bin_assignments SET released_at = NOW(), release_reason = ?
                WHERE reservation_id = ? AND released_at IS NULL
                """, status, reservation.id());
        jdbc.update("""
                UPDATE reservations SET status = ?, cancelled_or_released_at = NOW()
                WHERE id = ?
                """, status, reservation.id());
        return new ReservationStatusSummary(reservation.id(), status);
    }

    private ReservationRow lockReservation(Long facilityId, Long reservationId) {
        return jdbc.query("""
                SELECT r.id, r.request_id, r.status, r.checked_in_guest_id, q.requested_name
                FROM reservations r JOIN reservation_requests q ON q.id = r.request_id
                WHERE r.id = ? AND r.facility_id = ?
                FOR UPDATE
                """, resultSet -> {
                    if (!resultSet.next()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Reservation not found");
                    long guestId = resultSet.getLong("checked_in_guest_id");
                    return new ReservationRow(resultSet.getLong("id"), resultSet.getLong("request_id"),
                        resultSet.getString("status"), resultSet.wasNull() ? null : guestId,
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

    private static void ensureAssignable(ReservationRow reservation) {
        if (!("CHECKED_IN".equals(reservation.status()) || "BIN_ASSIGNED".equals(reservation.status()))) {
            throw conflict("Reservation is not eligible for a bin assignment");
        }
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

    private record ReservationRow(long id, long requestId, String status, Long checkedInGuestId, String requestedName) {}

    public record ReservationSummary(long reservationId, long requestId, LocalDate serviceDate,
                                     String requestedName, String status) {}
    public record BinAssignmentSummary(long assignmentId, long reservationId, long storageBinId, String status) {}
    public record CheckInSummary(long reservationId, Long checkedInGuestId, int confirmationCount,
                                 boolean fullyConfirmed) {}
    public record ReservationStatusSummary(long reservationId, String status) {}
    public record ReservationListItem(long reservationId, LocalDate serviceDate, String requestedName,
                                      String programCode, String lateArrivalReason, String notes,
                                      String status, Long listedGuestId, Long checkedInGuestId,
                                      int confirmationCount) {}
}
