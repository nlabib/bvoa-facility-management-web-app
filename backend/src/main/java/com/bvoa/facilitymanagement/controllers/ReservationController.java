package com.bvoa.facilitymanagement.controllers;

import com.bvoa.facilitymanagement.services.ReservationService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Facility-scoped nightly reservation and two-station check-in API. */
@RestController
@RequestMapping("/api/facilities/{facilityId}")
public class ReservationController {

    private final ReservationService reservationService;

    public ReservationController(ReservationService reservationService) {
        this.reservationService = reservationService;
    }

    @PostMapping("/reservation-requests")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@facilityPermissionService.hasPermission(authentication, #facilityId, 'RESERVATION_CREATE')")
    public ReservationService.ReservationSummary createReservationRequest(
            @PathVariable Long facilityId,
            @Valid @RequestBody CreateReservationRequest request,
            @AuthenticationPrincipal UserDetails staff) {
        return reservationService.createRequest(facilityId, request, staff.getUsername());
    }

    @GetMapping("/reservations")
    @PreAuthorize("@facilityPermissionService.hasPermission(authentication, #facilityId, 'RESERVATION_READ')")
    public java.util.List<ReservationService.ReservationListItem> getNightlyReservations(
            @PathVariable Long facilityId,
            @org.springframework.web.bind.annotation.RequestParam @NotNull LocalDate serviceDate) {
        return reservationService.getNightlyReservations(facilityId, serviceDate);
    }

    /** Edits the call-in details without forcing staff to leave the nightly list. */
    @PatchMapping("/reservations/{reservationId}")
    @PreAuthorize("@facilityPermissionService.hasPermission(authentication, #facilityId, 'RESERVATION_UPDATE')")
    public ReservationService.ReservationListItem updateReservation(
            @PathVariable Long facilityId,
            @PathVariable Long reservationId,
            @Valid @RequestBody UpdateReservation request) {
        return reservationService.updateReservation(facilityId, reservationId, request);
    }

    @PostMapping("/reservations/{reservationId}/assign-bin")
    @PreAuthorize("@facilityPermissionService.hasPermission(authentication, #facilityId, 'BIN_ASSIGN')")
    public ReservationService.BinAssignmentSummary assignBin(
            @PathVariable Long facilityId,
            @PathVariable Long reservationId,
            @AuthenticationPrincipal UserDetails staff) {
        return reservationService.assignLongestUnusedBin(facilityId, reservationId, staff.getUsername());
    }

    @GetMapping("/bins")
    @PreAuthorize("@facilityPermissionService.hasPermission(authentication, #facilityId, 'BIN_ASSIGN')")
    public java.util.List<ReservationService.StorageBinOption> getStorageBins(@PathVariable Long facilityId) {
        return reservationService.getStorageBins(facilityId);
    }

    @PutMapping("/reservations/{reservationId}/bin")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("@facilityPermissionService.hasPermission(authentication, #facilityId, 'BIN_ASSIGN')")
    public void updateBin(
            @PathVariable Long facilityId,
            @PathVariable Long reservationId,
            @RequestBody UpdateBinAssignment request,
            @AuthenticationPrincipal UserDetails staff) {
        reservationService.updateBinAssignment(facilityId, reservationId, request.storageBinId(), staff.getUsername());
    }

    @PostMapping("/reservations/{reservationId}/check-in/front-entrance")
    @PreAuthorize("@facilityPermissionService.hasPermission(authentication, #facilityId, 'CHECK_IN_CONFIRM')")
    public ReservationService.CheckInSummary confirmAtFrontEntrance(
            @PathVariable Long facilityId,
            @PathVariable Long reservationId,
            @Valid @RequestBody FrontEntranceCheckIn request,
            @AuthenticationPrincipal UserDetails staff) {
        return reservationService.confirmFrontEntrance(
            facilityId, reservationId, request.guestId(), request.createNameOnlyProfile(), staff.getUsername());
    }

    @PostMapping("/reservations/{reservationId}/check-in/storage-area")
    @PreAuthorize("@facilityPermissionService.hasPermission(authentication, #facilityId, 'CHECK_IN_CONFIRM')")
    public ReservationService.CheckInSummary confirmAtStorageArea(
            @PathVariable Long facilityId,
            @PathVariable Long reservationId,
            @AuthenticationPrincipal UserDetails staff) {
        return reservationService.confirmStorageArea(facilityId, reservationId, staff.getUsername());
    }

    @PatchMapping("/reservations/{reservationId}/status")
    @PreAuthorize("@facilityPermissionService.hasPermission(authentication, #facilityId, 'RESERVATION_UPDATE')")
    public ReservationService.ReservationStatusSummary updateStatus(
            @PathVariable Long facilityId,
            @PathVariable Long reservationId,
            @Valid @RequestBody UpdateReservationStatus request,
            @AuthenticationPrincipal UserDetails staff) {
        return reservationService.updateOperationalStatus(
            facilityId, reservationId, request.status(), staff.getUsername());
    }

    /** Removes an entry from the operational list without deleting its history. */
    @DeleteMapping("/reservations/{reservationId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("@facilityPermissionService.hasPermission(authentication, #facilityId, 'RESERVATION_UPDATE')")
    public void removeFromGuestList(
            @PathVariable Long facilityId,
            @PathVariable Long reservationId) {
        reservationService.removeFromGuestList(facilityId, reservationId);
    }

    public record CreateReservationRequest(
            @NotNull LocalDate serviceDate,
            @NotBlank @Size(max = 255) String requestedName,
            Long guestProfileId,
            @Size(max = 100) String programCode,
            @Size(max = 30) String lateArrivalReason,
            @Size(max = 4000) String notes) {}

    /** Select an existing profile, or explicitly make a name-only profile at arrival. */
    public record FrontEntranceCheckIn(Long guestId, boolean createNameOnlyProfile) {}

    public record UpdateReservationStatus(@NotBlank @Size(max = 30) String status) {}

    public record UpdateBinAssignment(Long storageBinId) {}

    public record UpdateReservation(
            @Size(max = 255) String requestedName,
            @Size(max = 100) String programCode,
            @Size(max = 30) String lateArrivalReason,
            @Size(max = 4000) String notes) {}
}
