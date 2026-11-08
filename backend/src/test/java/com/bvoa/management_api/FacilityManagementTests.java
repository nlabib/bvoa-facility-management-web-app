package com.bvoa.management_api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.bvoa.facilitymanagement.services.FacilityManagementService;
import com.bvoa.facilitymanagement.services.FacilityManagementService.CreateFacility;
import com.bvoa.facilitymanagement.services.FacilityManagementService.RoomConfiguration;
import com.bvoa.facilitymanagement.services.FacilityConfigurationService;
import com.bvoa.facilitymanagement.services.FacilityPermissionService;
import com.bvoa.facilitymanagement.models.StaffUser;
import com.bvoa.facilitymanagement.repositories.StaffUserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@SpringBootTest
@Transactional
class FacilityManagementTests {

    @Autowired private FacilityManagementService facilities;
    @Autowired private FacilityConfigurationService configuration;
    @Autowired private FacilityPermissionService permissions;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private StaffUserRepository staffUsers;

    @BeforeEach
    void createAdministratorFixture() {
        jdbc.update("MERGE INTO roles (code, display_name, enabled) KEY (code) "
            + "VALUES ('ADMIN', 'Administrator', TRUE)");
        if (staffUsers.findByEmailIgnoreCase("facility.management.admin@example.test").isEmpty()) {
            StaffUser administrator = new StaffUser();
            administrator.setEmail("facility.management.admin@example.test");
            administrator.setPasswordHash("hash");
            administrator.setEnabled(true);
            staffUsers.saveAndFlush(administrator);
        }
    }

    @Test
    void createsFacilityGrantsCreatorAdminAccessAndTracksRoomCapacity() {
        var facility = facilities.createFacility("facility.management.admin@example.test", new CreateFacility("  Main Shelter  ", "  1 Main St  "));
        assertEquals("Main Shelter", facility.name());
        assertEquals("1 Main St", facility.address());
        assertEquals(0, facility.capacity());
        assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM facility_staff_roles WHERE facility_id = ?", Integer.class, facility.id()));

        var firstRoom = facilities.addRoom(facility.id(), new RoomConfiguration("A", "Female", 12));
        facilities.addRoom(facility.id(), new RoomConfiguration("B", null, 8));
        var configured = facilities.getFacility(facility.id());
        assertEquals(20, configured.capacity());
        assertEquals(2, configured.rooms().size());

        facilities.updateRoom(facility.id(), firstRoom.id(), new RoomConfiguration("A", "All", 15));
        assertEquals(23, facilities.getFacility(facility.id()).capacity());
    }

    @Test
    void rejectsDuplicateRoomNamesAndInvalidCapacity() {
        var facility = facilities.createFacility("facility.management.admin@example.test", new CreateFacility("Main Shelter", null));
        facilities.addRoom(facility.id(), new RoomConfiguration("A", null, 10));

        assertStatus(HttpStatus.CONFLICT,
            () -> facilities.addRoom(facility.id(), new RoomConfiguration(" a ", null, 10)));
        assertStatus(HttpStatus.BAD_REQUEST,
            () -> facilities.addRoom(facility.id(), new RoomConfiguration("B", null, 0)));
    }

    @Test
    void facilityOwnerCanCreateFacilitiesAndChangeRooms() {
        var ownedFacility = facilities.createFacility(
            "facility.management.admin@example.test", new CreateFacility("Owner's Facility", null));
        Authentication owner = authentication("facility.management.admin@example.test");
        assertTrue(permissions.isFacilityAdministrator(owner));
        assertTrue(permissions.hasPermission(owner, ownedFacility.id(), "FACILITY_CONFIGURE"));

        var secondFacility = facilities.createFacility(
            owner.getName(), new CreateFacility("Second Facility", "2 Main St"));
        assertEquals("Second Facility", secondFacility.name());
        assertEquals(10, facilities.addRoom(
            ownedFacility.id(), new RoomConfiguration("Owner Room", null, 10)).capacity());
    }

    @Test
    void workerWithFacilityConfigurePermissionCanChangeFacilityAndRoomCapacity() {
        var facility = facilities.createFacility(
            "facility.management.admin@example.test", new CreateFacility("Worker Facility", null));
        StaffUser worker = new StaffUser();
        worker.setEmail("facility.worker@example.test");
        worker.setPasswordHash("hash");
        worker.setEnabled(true);
        worker = staffUsers.saveAndFlush(worker);
        jdbc.update("MERGE INTO permissions (code, description) KEY (code) "
            + "VALUES ('FACILITY_CONFIGURE', 'Configure a facility')");
        Long permissionId = jdbc.queryForObject(
            "SELECT id FROM permissions WHERE code = 'FACILITY_CONFIGURE'", Long.class);
        jdbc.update("""
                INSERT INTO facility_staff_permission_overrides (staff_user_id, facility_id, permission_id, granted)
                VALUES (?, ?, ?, TRUE)
                """, worker.getId(), facility.id(), permissionId);
        Authentication workerAuthentication = authentication(worker.getEmail());
        assertTrue(permissions.hasPermission(workerAuthentication, facility.id(), "FACILITY_CONFIGURE"));

        assertEquals("Worker Updated Facility", configuration.updateConfiguration(facility.id(),
            new FacilityConfigurationService.FacilityConfiguration(
                "Worker Updated Facility", null, 5, null, java.util.List.of())).name());
        assertEquals(7, facilities.addRoom(
            facility.id(), new RoomConfiguration("Worker Room", null, 7)).capacity());
    }

    private static void assertStatus(HttpStatus status, Runnable action) {
        ResponseStatusException error = assertThrows(ResponseStatusException.class, action::run);
        assertEquals(status, error.getStatusCode());
    }

    private static Authentication authentication(String email) {
        return new UsernamePasswordAuthenticationToken(
            email, "not-used", java.util.List.of(new SimpleGrantedAuthority("AUTHENTICATED_STAFF")));
    }
}
