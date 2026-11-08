package com.bvoa.facilitymanagement.services;

import com.bvoa.facilitymanagement.repositories.FacilityStaffPermissionOverrideRepository;
import com.bvoa.facilitymanagement.repositories.RolePermissionRepository;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;

/** Resolves effective permissions for one user at one facility. */
@Service
public class FacilityPermissionService {

    private final FacilityStaffPermissionOverrideRepository overrides;
    private final RolePermissionRepository rolePermissions;

    public FacilityPermissionService(
            FacilityStaffPermissionOverrideRepository overrides,
            RolePermissionRepository rolePermissions) {
        this.overrides = overrides;
        this.rolePermissions = rolePermissions;
    }

    /** Direct per-user overrides take precedence over permissions inherited from roles. */
    public boolean hasPermission(String email, Long facilityId, String permissionCode) {
        return overrides
            .findByStaffUserEmailIgnoreCaseAndFacilityIdAndPermissionCode(
                email, facilityId, permissionCode)
            .map(override -> override.isGranted())
            .orElseGet(() -> rolePermissions.hasRoleDerivedPermission(
                email, facilityId, permissionCode));
    }

    /** Usable from @PreAuthorize expressions on facility-scoped controller methods. */
    public boolean hasPermission(
            Authentication authentication, Long facilityId, String permissionCode) {
        return authentication != null
            && authentication.isAuthenticated()
            && hasPermission(authentication.getName(), facilityId, permissionCode);
    }

    /** A new facility has no scope yet, so creation is limited to an existing facility administrator. */
    public boolean isFacilityAdministrator(Authentication authentication) {
        return authentication != null
            && authentication.isAuthenticated()
            && rolePermissions.hasAdministratorRole(authentication.getName());
    }
}
