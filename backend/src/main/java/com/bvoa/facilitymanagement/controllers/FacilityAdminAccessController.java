package com.bvoa.facilitymanagement.controllers;

import com.bvoa.facilitymanagement.services.FacilityPermissionService;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class FacilityAdminAccessController {

    private final FacilityPermissionService facilityPermissions;

    public FacilityAdminAccessController(FacilityPermissionService facilityPermissions) {
        this.facilityPermissions = facilityPermissions;
    }

    @GetMapping("/api/facilities/{facilityId}/admin-access")
    public AdminAccess getAdminAccess(@PathVariable Long facilityId, Authentication authentication) {
        return new AdminAccess(
            facilityPermissions.hasPermission(authentication, facilityId, "FACILITY_CONFIGURE"),
            facilityPermissions.hasPermission(authentication, facilityId, "STAFF_ROLE_MANAGE"));
    }

    public record AdminAccess(boolean canConfigureFacility, boolean canManageStaff) {}
}
