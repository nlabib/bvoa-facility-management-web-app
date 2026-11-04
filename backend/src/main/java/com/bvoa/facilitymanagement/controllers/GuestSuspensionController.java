package com.bvoa.facilitymanagement.controllers;

import com.bvoa.facilitymanagement.models.GuestSuspension;
import com.bvoa.facilitymanagement.services.GuestSuspensionService;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Facility-scoped guest suspension API: create, lift, and query active bars. */
@RestController
@RequestMapping("/api/facilities/{facilityId}")
public class GuestSuspensionController {

    private final GuestSuspensionService suspensionService;

    public GuestSuspensionController(GuestSuspensionService suspensionService) {
        this.suspensionService = suspensionService;
    }

    public record SuspensionResponse(
            Long id,
            Long guestId,
            String reason,
            String notes,
            LocalDate startsOn,
            LocalDate returnsOn,
            String createdBy,
            OffsetDateTime createdAt,
            OffsetDateTime liftedAt,
            String liftedBy,
            boolean active) {

        public static SuspensionResponse from(GuestSuspension s, LocalDate today) {
            boolean active = s.getLiftedAt() == null && !s.getStartsOn().isAfter(today) && s.getReturnsOn().isAfter(today);
            return new SuspensionResponse(
                s.getId(),
                s.getGuestId(),
                s.getReason(),
                s.getNotes(),
                s.getStartsOn(),
                s.getReturnsOn(),
                s.getCreatedBy(),
                s.getCreatedAt(),
                s.getLiftedAt(),
                s.getLiftedBy(),
                active
            );
        }
    }

    @GetMapping("/guests/{guestId}/suspensions")
    @PreAuthorize("@facilityPermissionService.hasPermission(authentication, #facilityId, 'GUEST_READ')")
    public List<SuspensionResponse> listSuspensions(
            @PathVariable Long facilityId,
            @PathVariable Long guestId) {
        LocalDate today = suspensionService.today();
        return suspensionService.list(facilityId, guestId).stream()
            .map(s -> SuspensionResponse.from(s, today))
            .toList();
    }

    @PostMapping("/guests/{guestId}/suspensions")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@facilityPermissionService.hasPermission(authentication, #facilityId, 'GUEST_UPDATE')")
    public SuspensionResponse createSuspension(
            @PathVariable Long facilityId,
            @PathVariable Long guestId,
            @RequestBody GuestSuspensionService.CreateSuspension request,
            @AuthenticationPrincipal UserDetails staff) {
        GuestSuspension saved = suspensionService.create(facilityId, guestId, request, staff.getUsername());
        return SuspensionResponse.from(saved, suspensionService.today());
    }

    @PostMapping("/suspensions/{suspensionId}/lift")
    @PreAuthorize("@facilityPermissionService.hasPermission(authentication, #facilityId, 'GUEST_UPDATE')")
    public SuspensionResponse liftSuspension(
            @PathVariable Long facilityId,
            @PathVariable Long suspensionId,
            @AuthenticationPrincipal UserDetails staff) {
        GuestSuspension lifted = suspensionService.lift(facilityId, suspensionId, staff.getUsername());
        return SuspensionResponse.from(lifted, suspensionService.today());
    }

    @GetMapping("/suspensions/active")
    @PreAuthorize("@facilityPermissionService.hasPermission(authentication, #facilityId, 'GUEST_READ')")
    public List<GuestSuspensionService.ActiveSuspension> activeSuspensions(
            @PathVariable Long facilityId,
            @RequestParam List<Long> guestIds) {
        return suspensionService.active(facilityId, guestIds);
    }

    @GetMapping("/suspension-rules")
    @PreAuthorize("@facilityPermissionService.hasPermission(authentication, #facilityId, 'GUEST_READ')")
    public List<GuestSuspensionService.RuleOption> suspensionRules(@PathVariable Long facilityId) {
        return suspensionService.ruleOptions(facilityId);
    }
}
