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
import org.springframework.transaction.annotation.Transactional;

/**
 * Regression test for the complete shelter workflow:
 * Guest -> Reservation -> Storage Assignment -> Activity.
 */
@SpringBootTest
@Transactional
class CoreFlowRegressionTests {

    private static final long FACILITY_ID = 90503L;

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

        // STEP 1: Set up a fictional facility and storage bin.
        jdbc.update(
            "MERGE INTO facility (id, name) KEY (id) VALUES (?, ?)",
            FACILITY_ID,
            "Core Flow Regression Facility"
        );

        jdbc.update(
            """
            INSERT INTO storage_bin
                (facility_id, bin_number, linens_fresh)
            VALUES (?, ?, ?)
            """,
            FACILITY_ID, 1, true
        );

        // Create a staff account for the test.
        StaffUser staff = new StaffUser();

        String email = "core-flow-"
            + UUID.randomUUID()
            + "@example.invalid";

        staff.setEmail(email);
        staff.setPasswordHash("test-only-not-a-login");

        staffUsers.saveAndFlush(staff);

        // STEP 2: Create a guest profile.
        Guest input = new Guest();

        input.setFirstName("Regression");
        input.setLastName("Guest");

        Guest guest = guests.createGuest(input);

        assertNotNull(guest.getId());

        assertEquals(
            "Regression",
            guests.getGuest(guest.getId()).getFirstName()
        );

        // STEP 3: Create a reservation for the guest.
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

        // Verify the reservation belongs to our guest.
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

        // STEP 4: Assign a storage bin.
        var assignment = reservations.assignLongestUnusedBin(
            FACILITY_ID,
            reservation.reservationId(),
            email
        );

        assertEquals(
            reservation.reservationId(),
            assignment.reservationId()
        );

        // Verify the storage bin assignment was saved.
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

        // Verify the storage-area check-in was recorded.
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

        // STEP 5: Record the guest's dinner activity.
        var activity = activities.recordActivity(
            FACILITY_ID,
            guest.getId(),
            "Dinner"
        );

        assertNotNull(activity.getId());

        // STEP 6: Verify the activity appears in guest history.
        assertTrue(
            activities.getGuestActivities(
                FACILITY_ID,
                guest.getId()
            ).stream().anyMatch(a ->
                a.getId().equals(activity.getId())
                    && a.getGuest().getId().equals(guest.getId())
                    && "Dinner".equals(a.getActivityType())
            )
        );
    }
}
