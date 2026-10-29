package com.bvoa.management_api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.bvoa.facilitymanagement.models.StaffUser;
import com.bvoa.facilitymanagement.repositories.StaffUserRepository;
import com.bvoa.facilitymanagement.services.StaffManagementService;
import com.bvoa.facilitymanagement.services.StaffManagementService.CreateRoleRequest;
import com.bvoa.facilitymanagement.services.StaffManagementService.CreateStaffRequest;
import com.bvoa.facilitymanagement.services.StaffManagementService.UpdateOwnAccountRequest;
import com.bvoa.facilitymanagement.services.StaffManagementService.UpdateRolePermissionsRequest;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.server.ResponseStatusException;

@SpringBootTest
class StaffManagementTests {

    private static final long FACILITY_ID = 907L;

    @Autowired
    private StaffManagementService staffManagement;

    @Autowired
    private StaffUserRepository staffUsers;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private JdbcTemplate jdbc;

    @BeforeEach
    void prepareFacilityAndCatalog() {
        jdbc.update("DELETE FROM facility_staff_roles WHERE facility_id IN (?, ?)", FACILITY_ID, 908L);
        jdbc.update("MERGE INTO facility (id, name) KEY (id) VALUES (?, 'Staff Management Test')", FACILITY_ID);
        jdbc.update("MERGE INTO facility (id, name) KEY (id) VALUES (?, 'Staff Management Other Test')", 908L);
        jdbc.update("MERGE INTO permissions (code, description) KEY (code) VALUES "
            + "('TEST_PERMISSION', 'Test permission')");
        jdbc.update("MERGE INTO permissions (code, description) KEY (code) VALUES "
            + "('OTHER_TEST_PERMISSION', 'Another test permission')");
        jdbc.update("DELETE FROM facility_staff_roles WHERE role_id IN "
            + "(SELECT id FROM roles WHERE code IN ('TEST_STAFF', 'TEST_OTHER', 'TEST_DELETE'))");
        jdbc.update("DELETE FROM role_permissions WHERE role_id IN "
            + "(SELECT id FROM roles WHERE code IN ('TEST_STAFF', 'TEST_OTHER', 'TEST_DELETE'))");
        jdbc.update("DELETE FROM roles WHERE code IN ('TEST_STAFF', 'TEST_OTHER', 'TEST_DELETE')");
        staffUsers.findByEmailIgnoreCase("new.staff@example.org").ifPresent(staffUsers::delete);
        staffUsers.findByEmailIgnoreCase("updated.staff@example.org").ifPresent(staffUsers::delete);
        staffUsers.findByEmailIgnoreCase("facility.edit@example.org").ifPresent(staffUsers::delete);
        staffUsers.findByEmailIgnoreCase("role.delete@example.org").ifPresent(staffUsers::delete);
    }

    @Test
    void createsGlobalRoleAndAssignsItOnlyAtSelectedFacility() {
        var role = staffManagement.createRole(new CreateRoleRequest(
            "test_staff", "Test Staff", "A test role", List.of("TEST_PERMISSION")));

        assertEquals("TEST_STAFF", role.code());
        assertEquals(List.of("TEST_PERMISSION"), role.permissions());

        var created = staffManagement.createStaffMember(FACILITY_ID, new CreateStaffRequest(
            " New.Staff@Example.org ", "long-enough-test-password", List.of(role.code())));

        assertEquals("new.staff@example.org", created.email());
        assertTrue(jdbc.queryForObject("""
            SELECT EXISTS (
                SELECT 1 FROM facility_staff_roles fsr
                JOIN staff_users s ON s.id = fsr.staff_user_id
                JOIN roles r ON r.id = fsr.role_id
                WHERE fsr.facility_id = ? AND s.email = ? AND r.code = ?
            )
            """, Boolean.class, FACILITY_ID, created.email(), role.code()));
        assertTrue(passwordEncoder.matches("long-enough-test-password",
            staffUsers.findByEmailIgnoreCase(created.email()).orElseThrow().getPasswordHash()));
        assertEquals(List.of(role.code()), staffManagement.getFacilityStaff(FACILITY_ID).staff().stream()
            .filter(member -> member.email().equals(created.email()))
            .findFirst().orElseThrow().roles());
    }

    @Test
    void updatesOnlyTheAuthenticatedStaffAccountAfterVerifyingCurrentPassword() {
        StaffUser staffUser = new StaffUser();
        staffUser.setEmail("new.staff@example.org");
        staffUser.setPasswordHash(passwordEncoder.encode("original-password"));
        staffUser.setEnabled(true);
        staffUser = staffUsers.saveAndFlush(staffUser);

        String updatedEmail = staffManagement.updateOwnAccount(staffUser.getEmail(),
            new UpdateOwnAccountRequest("original-password", "updated.staff@example.org", "replacement-password"));

        StaffUser updated = staffUsers.findByEmailIgnoreCase(updatedEmail).orElseThrow();
        assertEquals("updated.staff@example.org", updated.getEmail());
        assertTrue(passwordEncoder.matches("replacement-password", updated.getPasswordHash()));
        assertTrue(staffUsers.findByEmailIgnoreCase("new.staff@example.org").isEmpty());
    }

    @Test
    void updatesRolePermissionsToMatchTheSelectedActivities() {
        staffManagement.createRole(new CreateRoleRequest(
            "test_staff", "Test Staff", "A test role", List.of("TEST_PERMISSION")));

        var updated = staffManagement.updateRolePermissions("test_staff",
            new UpdateRolePermissionsRequest(List.of("OTHER_TEST_PERMISSION")));

        assertEquals(List.of("OTHER_TEST_PERMISSION"), updated.permissions());
        assertEquals(1, jdbc.queryForObject("""
            SELECT COUNT(*)
            FROM role_permissions rp
            JOIN roles r ON r.id = rp.role_id
            JOIN permissions p ON p.id = rp.permission_id
            WHERE r.code = 'TEST_STAFF' AND p.code = 'OTHER_TEST_PERMISSION'
            """, Integer.class));
        assertEquals(0, jdbc.queryForObject("""
            SELECT COUNT(*)
            FROM role_permissions rp
            JOIN roles r ON r.id = rp.role_id
            JOIN permissions p ON p.id = rp.permission_id
            WHERE r.code = 'TEST_STAFF' AND p.code = 'TEST_PERMISSION'
            """, Integer.class));
    }

    @Test
    void preventsAdminRolePermissionsFromBeingChanged() {
        jdbc.update("MERGE INTO roles (code, display_name, description, enabled) KEY (code) "
            + "VALUES ('ADMIN', 'Administrator', 'Protected role', TRUE)");
        jdbc.update("DELETE FROM role_permissions WHERE role_id = (SELECT id FROM roles WHERE code = 'ADMIN')");
        jdbc.update("""
            INSERT INTO role_permissions (role_id, permission_id)
            SELECT role.id, permission.id
            FROM roles role CROSS JOIN permissions permission
            WHERE role.code = 'ADMIN' AND permission.code = 'TEST_PERMISSION'
            """);

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
            () -> staffManagement.updateRolePermissions("admin",
                new UpdateRolePermissionsRequest(List.of("OTHER_TEST_PERMISSION"))));

        assertEquals(403, exception.getStatusCode().value());
        ResponseStatusException deleteException = assertThrows(ResponseStatusException.class,
            () -> staffManagement.deleteRole("ADMIN"));
        assertEquals(403, deleteException.getStatusCode().value());
        assertEquals(1, jdbc.queryForObject("""
            SELECT COUNT(*)
            FROM role_permissions rp
            JOIN roles r ON r.id = rp.role_id
            JOIN permissions p ON p.id = rp.permission_id
            WHERE r.code = 'ADMIN' AND p.code = 'TEST_PERMISSION'
            """, Integer.class));
    }

    @Test
    void updatesRoleNameAndDescriptionWithoutChangingItsPermissions() {
        staffManagement.createRole(new CreateRoleRequest(
            "test_staff", "Test Staff", "Original description", List.of("TEST_PERMISSION")));

        var updated = staffManagement.updateRoleDetails("test_staff",
            new StaffManagementService.UpdateRoleDetailsRequest("Updated Staff", "Updated description"));

        assertEquals("Updated Staff", updated.displayName());
        assertEquals("Updated description", updated.description());
        assertEquals(List.of("TEST_PERMISSION"), updated.permissions());
    }

    @Test
    void deletesRoleAndItsAssignmentsGlobally() {
        staffManagement.createRole(new CreateRoleRequest(
            "test_delete", "Delete Test", null, List.of("TEST_PERMISSION")));
        StaffUser staffUser = createStaffUser("role.delete@example.org");
        Long roleId = jdbc.queryForObject("SELECT id FROM roles WHERE code = 'TEST_DELETE'", Long.class);
        jdbc.update("INSERT INTO facility_staff_roles (staff_user_id, facility_id, role_id) VALUES (?, ?, ?)",
            staffUser.getId(), FACILITY_ID, roleId);
        jdbc.update("INSERT INTO facility_staff_roles (staff_user_id, facility_id, role_id) VALUES (?, ?, ?)",
            staffUser.getId(), 908L, roleId);

        staffManagement.deleteRole("test_delete");

        assertEquals(0, jdbc.queryForObject(
            "SELECT COUNT(*) FROM roles WHERE code = 'TEST_DELETE'", Integer.class));
        assertEquals(0, jdbc.queryForObject(
            "SELECT COUNT(*) FROM facility_staff_roles WHERE role_id = ?", Integer.class, roleId));
        assertEquals(0, jdbc.queryForObject(
            "SELECT COUNT(*) FROM role_permissions WHERE role_id = ?", Integer.class, roleId));
    }

    @Test
    void updatesAndRemovesStaffRolesOnlyAtTheSelectedFacility() {
        staffManagement.createRole(new CreateRoleRequest(
            "test_staff", "Test Staff", null, List.of("TEST_PERMISSION")));
        staffManagement.createRole(new CreateRoleRequest(
            "test_other", "Other Test", null, List.of("OTHER_TEST_PERMISSION")));
        StaffUser staffUser = createStaffUser("facility.edit@example.org");
        Long testRoleId = jdbc.queryForObject("SELECT id FROM roles WHERE code = 'TEST_STAFF'", Long.class);
        Long otherRoleId = jdbc.queryForObject("SELECT id FROM roles WHERE code = 'TEST_OTHER'", Long.class);
        jdbc.update("INSERT INTO facility_staff_roles (staff_user_id, facility_id, role_id) VALUES (?, ?, ?)",
            staffUser.getId(), FACILITY_ID, testRoleId);
        jdbc.update("INSERT INTO facility_staff_roles (staff_user_id, facility_id, role_id) VALUES (?, ?, ?)",
            staffUser.getId(), 908L, testRoleId);
        jdbc.update("""
            INSERT INTO facility_staff_permission_overrides (staff_user_id, facility_id, permission_id, granted)
            SELECT s.id, ?, p.id, TRUE
            FROM staff_users s CROSS JOIN permissions p
            WHERE s.id = ? AND p.code = 'TEST_PERMISSION'
            """, FACILITY_ID, staffUser.getId());

        var updated = staffManagement.updateFacilityStaffRoles(FACILITY_ID, staffUser.getEmail(),
            new StaffManagementService.UpdateStaffRolesRequest(List.of("TEST_OTHER")));

        assertEquals(List.of("TEST_OTHER"), updated.roles());
        assertEquals(1, jdbc.queryForObject("""
            SELECT COUNT(*) FROM facility_staff_roles
            WHERE staff_user_id = ? AND facility_id = ? AND role_id = ?
            """, Integer.class, staffUser.getId(), FACILITY_ID, otherRoleId));
        assertEquals(1, jdbc.queryForObject("""
            SELECT COUNT(*) FROM facility_staff_roles
            WHERE staff_user_id = ? AND facility_id = ? AND role_id = ?
            """, Integer.class, staffUser.getId(), 908L, testRoleId));

        staffManagement.removeStaffFromFacility(FACILITY_ID, staffUser.getEmail());

        assertEquals(0, jdbc.queryForObject(
            "SELECT COUNT(*) FROM facility_staff_roles WHERE staff_user_id = ? AND facility_id = ?",
            Integer.class, staffUser.getId(), FACILITY_ID));
        assertEquals(1, jdbc.queryForObject(
            "SELECT COUNT(*) FROM facility_staff_roles WHERE staff_user_id = ? AND facility_id = ?",
            Integer.class, staffUser.getId(), 908L));
        assertEquals(0, jdbc.queryForObject(
            "SELECT COUNT(*) FROM facility_staff_permission_overrides WHERE staff_user_id = ? AND facility_id = ?",
            Integer.class, staffUser.getId(), FACILITY_ID));
        assertTrue(staffUsers.findByEmailIgnoreCase(staffUser.getEmail()).isPresent());
    }

    private StaffUser createStaffUser(String email) {
        StaffUser staffUser = new StaffUser();
        staffUser.setEmail(email);
        staffUser.setPasswordHash(passwordEncoder.encode("long-enough-test-password"));
        staffUser.setEnabled(true);
        return staffUsers.saveAndFlush(staffUser);
    }
}
