
package com.bvoa.management_api;

import static org.junit.jupiter.api.Assertions.*;

import com.bvoa.facilitymanagement.controllers.ReservationController.CreateReservationRequest;
import com.bvoa.facilitymanagement.models.Guest;
import com.bvoa.facilitymanagement.models.StaffUser;
import com.bvoa.facilitymanagement.repositories.StaffUserRepository;
import com.bvoa.facilitymanagement.services.ActivityService;
import com.bvoa.facilitymanagement.services.GuestService;
import com.bvoa.facilitymanagement.services.ReservationService;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.test.context.jdbc.SqlConfig;
import org.springframework.transaction.annotation.Transactional;
import org.testcontainers.containers.PostgreSQLContainer;

/**
 * Regression coverage for:
 * guest -> reservation -> check-in -> storage assignment -> activity.
 */
@SpringBootTest
@Transactional
@Sql(
    scripts = "/core-flow-schema.sql",
    config = @SqlConfig(separator = "@@")
)
class CoreFlowRegressionTests {

    private static final long FACILITY_ID = 90503L;

    private static final PostgreSQLContainer<?> postgres =
            new PostgreSQLContainer<>("postgres:16-alpine")
                    .withDatabaseName("bvoa_test")
                    .withUsername("bvoa_test")
                    .withPassword("bvoa_test");

    @DynamicPropertySource
    static void configureDatabase(DynamicPropertyRegistry registry) {
        postgres.start();

        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
        registry.add("spring.jpa.hibernate.ddl-auto", () -> "create-drop");
    }

    @Autowired
    GuestService guests;

    @Autowired
    ReservationService reservations;

    @Autowired
    ActivityService activities;

    @Autowired
    StaffUserRepository staffUsers;

    @Autowired
    JdbcTemplate jdbc;

    @Test
    void guestReservationAssignmentAndActivityRemainLinked() {

        // Create a facility for this regression test.
        jdbc.update(
                """
                INSERT INTO facility (id, name)
                VALUES (?, ?)
                ON CONFLICT (id) DO NOTHING
                """,
                FACILITY_ID,
                "Core Flow Regression Facility"
        );

        // Create an available storage bin.
        jdbc.update(
                """
                INSERT INTO storage_bin
                    (facility_id, bin_number, linens_fresh)
                VALUES (?, ?, ?)
                """,
                FACILITY_ID,
                1,
                true
        );

        // Create a staff user.
        StaffUser staff = new StaffUser();

        String email =
                "core-flow-" + UUID.randomUUID() + "@example.invalid";

        staff.setEmail(email);
        staff.setPasswordHash("test-only-not-a-login");

        staffUsers.saveAndFlush(staff);

        // Create a guest profile.
        Guest input = new Guest();
        input.setFirstName("Regression");
        input.setLastName("Guest");

        Guest guest = guests.createGuest(input);

        assertNotNull(guest.getId());

        assertEquals(
                "Regression",
                guests.getGuest(guest.getId()).getFirstName()
        );

        // Create a reservation linked to the guest.
        LocalDate serviceDate =
                ReservationService.currentServiceDate(Instant.now());

        var reservation = reservations.createRequest(
                FACILITY_ID,
                new CreateReservationRequest(
                        serviceDate,
                        "Regression Guest",
                        guest.getId(),
                        null,
                        null,
                        "Automated regression test"
                ),
                email
        );

        assertNotNull(reservation.reservationId());

        assertEquals(
                guest.getId(),
                jdbc.queryForObject(
                        """
                        SELECT listed_guest_id
                        FROM reservations
                        WHERE id = ?
                        """,
                        Long.class,
                        reservation.reservationId()
                )
        );

        // Confirm front-entrance check-in before assigning a bin.
        var frontEntranceCheckIn = reservations.confirmFrontEntrance(
                FACILITY_ID,
                reservation.reservationId(),
                guest.getId(),
                false,
                email
        );

        assertEquals(
                reservation.reservationId(),
                frontEntranceCheckIn.reservationId()
        );

        assertEquals(
                guest.getId(),
                frontEntranceCheckIn.checkedInGuestId()
        );

        // Verify that the reservation is checked in.
        assertEquals(
                "CHECKED_IN",
                jdbc.queryForObject(
                        """
                        SELECT status
                        FROM reservations
                        WHERE id = ?
                        """,
                        String.class,
                        reservation.reservationId()
                )
        );

        // Assign a storage bin to the checked-in reservation.
        var assignment = reservations.assignLongestUnusedBin(
                FACILITY_ID,
                reservation.reservationId(),
                email
        );

        assertEquals(
                reservation.reservationId(),
                assignment.reservationId()
        );

        // Verify the bin assignment exists.
        assertEquals(
                1,
                jdbc.queryForObject(
                        """
                        SELECT COUNT(*)
                        FROM bin_assignments
                        WHERE reservation_id = ?
                          AND storage_bin_id = ?
                          AND released_at IS NULL
                        """,
                        Integer.class,
                        reservation.reservationId(),
                        assignment.storageBinId()
                )
        );

        // Verify front-entrance confirmation.
        assertEquals(
                1,
                jdbc.queryForObject(
                        """
                        SELECT COUNT(*)
                        FROM check_in_confirmations
                        WHERE reservation_id = ?
                          AND station = 'FRONT_ENTRANCE'
                        """,
                        Integer.class,
                        reservation.reservationId()
                )
        );

        // Verify storage-area confirmation.
        assertEquals(
                1,
                jdbc.queryForObject(
                        """
                        SELECT COUNT(*)
                        FROM check_in_confirmations
                        WHERE reservation_id = ?
                          AND station = 'STORAGE_AREA'
                        """,
                        Integer.class,
                        reservation.reservationId()
                )
        );

        // Record an activity for the same guest.
        var activity = activities.recordActivity(
                FACILITY_ID,
                guest.getId(),
                "Dinner"
        );

        assertNotNull(activity.getId());

        // Verify the activity remains linked to the guest.
        assertTrue(
                activities.getGuestActivities(
                        FACILITY_ID,
                        guest.getId()
                ).stream().anyMatch(
                        a -> a.getId().equals(activity.getId())
                                && a.getGuest().getId().equals(guest.getId())
                                && "Dinner".equals(a.getActivityType())
                )
        );
    }
}

