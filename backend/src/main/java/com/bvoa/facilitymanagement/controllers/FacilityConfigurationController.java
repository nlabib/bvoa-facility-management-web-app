package com.bvoa.facilitymanagement.controllers;

import com.bvoa.facilitymanagement.services.FacilityConfigurationService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/facilities/{facilityId}/configuration")
public class FacilityConfigurationController {

    private final FacilityConfigurationService service;

    public FacilityConfigurationController(FacilityConfigurationService service) {
        this.service = service;
    }

    @GetMapping
    @PreAuthorize("@facilityPermissionService.hasPermission(authentication, #facilityId, 'FACILITY_CONFIGURE')")
    public FacilityConfigurationService.FacilityConfiguration getConfiguration(@PathVariable Long facilityId) {
        return service.getConfiguration(facilityId);
    }

    @PutMapping
    @PreAuthorize("@facilityPermissionService.hasPermission(authentication, #facilityId, 'FACILITY_CONFIGURE')")
    public FacilityConfigurationService.FacilityConfiguration updateConfiguration(
            @PathVariable Long facilityId,
            @RequestBody FacilityConfigurationService.FacilityConfiguration update) {
        return service.updateConfiguration(facilityId, update);
    }
}
