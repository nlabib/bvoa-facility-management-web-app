package com.bvoa.management_api;

import static org.junit.jupiter.api.Assertions.assertTrue;

import com.bvoa.facilitymanagement.repositories.FacilityRepository;
import com.bvoa.facilitymanagement.repositories.FacilityStaffRoleRepository;
import com.bvoa.facilitymanagement.repositories.RolePermissionRepository;
import com.bvoa.facilitymanagement.repositories.StaffUserRepository;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;

@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:local-admin;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1",
    "spring.flyway.enabled=false",
    "spring.datasource.username=sa", "spring.datasource.password=",
    "spring.jpa.hibernate.ddl-auto=create-drop", "local.admin.password=test-local-admin"
})
@ActiveProfiles("local")
class LocalAdminInitializerTests {
    @Autowired private StaffUserRepository staffUsers;
    @Autowired private FacilityRepository facilities;
    @Autowired private FacilityStaffRoleRepository facilityStaffRoles;
    @Autowired private RolePermissionRepository rolePermissions;
    @Autowired private PasswordEncoder passwordEncoder;

    @Test
    void createsLoginAndGrantsSeededPermissionsAtTheLocalFacility() {
        var admin = staffUsers.findByEmailIgnoreCase("admin@localhost").orElseThrow();
        var facility = facilities.findAll().stream().findFirst().orElseThrow();
        assertTrue(passwordEncoder.matches("test-local-admin", admin.getPasswordHash()));
        assertTrue(facilityStaffRoles.existsByStaffUserEmailIgnoreCaseAndFacilityIdAndRoleCodeIn(
            admin.getEmail(), facility.getId(), List.of("ADMIN")));
        assertTrue(rolePermissions.hasRoleDerivedPermission(admin.getEmail(), facility.getId(), "GUEST_READ"));
        assertTrue(rolePermissions.hasRoleDerivedPermission(admin.getEmail(), facility.getId(), "STORAGE_BIN_MANAGE"));
        assertTrue(rolePermissions.hasRoleDerivedPermission(admin.getEmail(), facility.getId(), "FACILITY_CONFIGURE"));
        assertTrue(rolePermissions.hasRoleDerivedPermission(admin.getEmail(), facility.getId(), "STAFF_ROLE_MANAGE"));
    }
}
