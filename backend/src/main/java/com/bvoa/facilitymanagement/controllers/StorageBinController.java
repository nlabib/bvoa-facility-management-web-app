package com.bvoa.facilitymanagement.controllers;

import com.bvoa.facilitymanagement.services.ReservationService;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/facilities/{facilityId}/storage-bins")
public class StorageBinController {

    private final ReservationService reservationService;

    public StorageBinController(ReservationService reservationService) {
        this.reservationService = reservationService;
    }

    @GetMapping
    @PreAuthorize("@facilityPermissionService.hasPermission(authentication, #facilityId, 'STORAGE_BIN_MANAGE')")
    public java.util.List<ReservationService.StorageBinInventoryItem> getInventory(
            @PathVariable Long facilityId) {
        return reservationService.getStorageBinInventory(facilityId);
    }

    @PutMapping("/{storageBinId}/clean")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("@facilityPermissionService.hasPermission(authentication, #facilityId, 'STORAGE_BIN_MANAGE')")
    public void markClean(
            @PathVariable Long facilityId,
            @PathVariable Long storageBinId) {
        reservationService.markStorageBinClean(facilityId, storageBinId);
    }
}
