package com.bvoa.facilitymanagement.controllers;

import com.bvoa.facilitymanagement.services.StaffManagementService;
import com.bvoa.facilitymanagement.services.StaffManagementService.CreateRoleRequest;
import com.bvoa.facilitymanagement.services.StaffManagementService.CreateStaffRequest;
import com.bvoa.facilitymanagement.services.StaffManagementService.StaffManagementData;
import com.bvoa.facilitymanagement.services.StaffManagementService.StaffMemberView;
import com.bvoa.facilitymanagement.services.StaffManagementService.RoleView;
import com.bvoa.facilitymanagement.services.StaffManagementService.UpdateRoleDetailsRequest;
import com.bvoa.facilitymanagement.services.StaffManagementService.UpdateRolePermissionsRequest;
import com.bvoa.facilitymanagement.services.StaffManagementService.UpdateStaffRolesRequest;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class StaffManagementController {

    private final StaffManagementService staffManagement;

    public StaffManagementController(StaffManagementService staffManagement) {
        this.staffManagement = staffManagement;
    }

    @GetMapping("/api/facilities/{facilityId}/staff-management")
    @PreAuthorize("@facilityPermissionService.hasPermission(authentication, #facilityId, 'STAFF_ROLE_MANAGE')")
    public StaffManagementData getFacilityStaff(@PathVariable Long facilityId) {
        return staffManagement.getFacilityStaff(facilityId);
    }

    @PostMapping("/api/facilities/{facilityId}/staff-management/staff")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@facilityPermissionService.hasPermission(authentication, #facilityId, 'STAFF_ROLE_MANAGE')")
    public StaffMemberView createStaffMember(
            @PathVariable Long facilityId,
            @Valid @RequestBody CreateStaffPayload payload) {
        return staffManagement.createStaffMember(facilityId,
            new CreateStaffRequest(payload.email(), payload.password(), payload.roleCodes()));
    }

    @PostMapping("/api/facilities/{facilityId}/staff-management/roles")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@facilityPermissionService.hasPermission(authentication, #facilityId, 'STAFF_ROLE_MANAGE')")
    public RoleView createRole(
            @PathVariable Long facilityId,
            @Valid @RequestBody CreateRolePayload payload) {
        return staffManagement.createRole(new CreateRoleRequest(
            payload.code(), payload.displayName(), payload.description(), payload.permissionCodes()));
    }

    @PutMapping("/api/facilities/{facilityId}/staff-management/roles/{roleCode}/permissions")
    @PreAuthorize("@facilityPermissionService.hasPermission(authentication, #facilityId, 'STAFF_ROLE_MANAGE')")
    public RoleView updateRolePermissions(
            @PathVariable Long facilityId,
            @PathVariable String roleCode,
            @Valid @RequestBody UpdateRolePermissionsPayload payload) {
        return staffManagement.updateRolePermissions(
            roleCode, new UpdateRolePermissionsRequest(payload.permissionCodes()));
    }

    @PutMapping("/api/facilities/{facilityId}/staff-management/roles/{roleCode}")
    @PreAuthorize("@facilityPermissionService.hasPermission(authentication, #facilityId, 'STAFF_ROLE_MANAGE')")
    public RoleView updateRoleDetails(
            @PathVariable Long facilityId,
            @PathVariable String roleCode,
            @Valid @RequestBody UpdateRoleDetailsPayload payload) {
        return staffManagement.updateRoleDetails(
            roleCode, new UpdateRoleDetailsRequest(payload.displayName(), payload.description()));
    }

    @DeleteMapping("/api/facilities/{facilityId}/staff-management/roles/{roleCode}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("@facilityPermissionService.hasPermission(authentication, #facilityId, 'STAFF_ROLE_MANAGE')")
    public void deleteRole(@PathVariable Long facilityId, @PathVariable String roleCode) {
        staffManagement.deleteRole(roleCode);
    }

    @PutMapping("/api/facilities/{facilityId}/staff-management/staff/{email}/roles")
    @PreAuthorize("@facilityPermissionService.hasPermission(authentication, #facilityId, 'STAFF_ROLE_MANAGE')")
    public StaffMemberView updateFacilityStaffRoles(
            @PathVariable Long facilityId,
            @PathVariable String email,
            @Valid @RequestBody UpdateStaffRolesPayload payload) {
        return staffManagement.updateFacilityStaffRoles(
            facilityId, email, new UpdateStaffRolesRequest(payload.roleCodes()));
    }

    @DeleteMapping("/api/facilities/{facilityId}/staff-management/staff/{email}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("@facilityPermissionService.hasPermission(authentication, #facilityId, 'STAFF_ROLE_MANAGE')")
    public void removeStaffFromFacility(@PathVariable Long facilityId, @PathVariable String email) {
        staffManagement.removeStaffFromFacility(facilityId, email);
    }

    @PutMapping("/api/staff/me")
    public Map<String, String> updateOwnAccount(
            Authentication authentication,
            @Valid @RequestBody UpdateOwnAccountPayload payload,
            HttpServletRequest request) {
        String email = staffManagement.updateOwnAccount(authentication.getName(),
            new StaffManagementService.UpdateOwnAccountRequest(
                payload.currentPassword(), payload.email(), payload.newPassword()));
        var session = request.getSession(false);
        if (session != null) {
            session.invalidate();
        }
        SecurityContextHolder.clearContext();
        return Map.of("email", email, "reauthenticate", "true");
    }

    public record CreateStaffPayload(
        @NotBlank @Email @Size(max = 320) String email,
        @NotBlank @Size(min = 12, max = 72) String password,
        @NotEmpty List<@NotBlank String> roleCodes
    ) {}

    public record CreateRolePayload(
        @NotBlank @Size(max = 100) String code,
        @NotBlank @Size(max = 100) String displayName,
        @Size(max = 2000) String description,
        @NotEmpty List<@NotBlank String> permissionCodes
    ) {}

    public record UpdateRolePermissionsPayload(List<@NotBlank String> permissionCodes) {}

    public record UpdateRoleDetailsPayload(
        @NotBlank @Size(max = 100) String displayName,
        @Size(max = 2000) String description
    ) {}

    public record UpdateStaffRolesPayload(@NotEmpty List<@NotBlank String> roleCodes) {}

    public record UpdateOwnAccountPayload(
        @NotBlank @Size(max = 72) String currentPassword,
        @NotBlank @Email @Size(max = 320) String email,
        @Size(min = 12, max = 72) String newPassword
    ) {}
}
