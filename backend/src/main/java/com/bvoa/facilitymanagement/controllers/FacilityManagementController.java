package com.bvoa.facilitymanagement.controllers;

import com.bvoa.facilitymanagement.services.FacilityManagementService;
import com.bvoa.facilitymanagement.services.FacilityManagementService.CreateFacility;
import com.bvoa.facilitymanagement.services.FacilityManagementService.FacilityView;
import com.bvoa.facilitymanagement.services.FacilityManagementService.RoomConfiguration;
import com.bvoa.facilitymanagement.services.FacilityManagementService.RoomView;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Facility creation and its room-capacity configuration endpoints. */
@RestController
@RequestMapping("/api/facilities")
public class FacilityManagementController {

    private final FacilityManagementService facilities;

    public FacilityManagementController(FacilityManagementService facilities) {
        this.facilities = facilities;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@facilityPermissionService.isFacilityAdministrator(authentication)")
    public FacilityView createFacility(Authentication authentication, @Valid @RequestBody CreateFacilityPayload payload) {
        return facilities.createFacility(authentication.getName(), new CreateFacility(payload.name(), payload.address()));
    }

    @GetMapping("/{facilityId}")
    @PreAuthorize("@facilityPermissionService.hasPermission(authentication, #facilityId, 'FACILITY_CONFIGURE')")
    public FacilityView getFacility(@PathVariable Long facilityId) {
        return facilities.getFacility(facilityId);
    }

    @PostMapping("/{facilityId}/rooms")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@facilityPermissionService.hasPermission(authentication, #facilityId, 'FACILITY_CONFIGURE')")
    public RoomView addRoom(@PathVariable Long facilityId, @Valid @RequestBody RoomPayload payload) {
        return facilities.addRoom(facilityId, toConfiguration(payload));
    }

    @PutMapping("/{facilityId}/rooms/{roomId}")
    @PreAuthorize("@facilityPermissionService.hasPermission(authentication, #facilityId, 'FACILITY_CONFIGURE')")
    public RoomView updateRoom(
            @PathVariable Long facilityId,
            @PathVariable Long roomId,
            @Valid @RequestBody RoomPayload payload) {
        return facilities.updateRoom(facilityId, roomId, toConfiguration(payload));
    }

    private static RoomConfiguration toConfiguration(RoomPayload payload) {
        return new RoomConfiguration(payload.name(), payload.gender(), payload.capacity());
    }

    public record CreateFacilityPayload(
        @NotBlank @Size(max = 255) String name,
        @Size(max = 255) String address
    ) {}

    public record RoomPayload(
        @NotBlank @Size(max = 255) String name,
        @Size(max = 50) String gender,
        @NotNull @Max(1000) Integer capacity
    ) {}
}
