package com.bvoa.management_api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.bvoa.facilitymanagement.models.Guest;
import com.bvoa.facilitymanagement.models.GuestSuspension;
import com.bvoa.facilitymanagement.repositories.GuestRepository;
import com.bvoa.facilitymanagement.services.GuestService;
import com.bvoa.facilitymanagement.services.GuestSuspensionService;
import com.bvoa.facilitymanagement.services.GuestSuspensionService.ActiveSuspension;
import com.bvoa.facilitymanagement.services.GuestSuspensionService.CreateSuspension;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.server.ResponseStatusException;

@SpringBootTest
class GuestSuspensionTests {

    private static final long FACILITY_ID = 301L;
    private static final long OTHER_FACILITY_ID = 302L;
    private static final String STAFF = "staff@example.org";

    @Autowired
    private GuestSuspensionService suspensions;

    @Autowired
    private GuestService guestService;

    @Autowired
    private GuestRepository guests;

    @Autowired
    private JdbcTemplate jdbc;

    private Guest guest;
    private Guest otherGuest;

    @BeforeEach
    void setUp() {
        jdbc.update("DELETE FROM guest_suspensions");
        jdbc.update("MERGE INTO facility (id, name) KEY (id) VALUES (?, 'Suspension Facility')", FACILITY_ID);
        jdbc.update("MERGE INTO facility (id, name) KEY (id) VALUES (?, 'Other Facility')", OTHER_FACILITY_ID);
        guest = guests.save(newGuest("Sam"));
        otherGuest = guests.save(newGuest("Pat"));
    }

    /** Other test classes reset the facility table. */
    @AfterEach
    void cleanUp() {
        jdbc.update("DELETE FROM guest_suspensions");
    }

    @Test
    void suspensionIsActiveUntilItsReturnDate() {
        LocalDate today = suspensions.today();
        GuestSuspension created = suspensions.create(FACILITY_ID, guest.getId(),
            new CreateSuspension("  Fighting ", 30, null, " "), STAFF);

        assertEquals("Fighting", created.getReason());
        assertEquals(today, created.getStartsOn());
        assertEquals(today.plusDays(30), created.getReturnsOn());
        assertEquals(List.of(new ActiveSuspension(guest.getId(), "Fighting", today.plusDays(30))),
            suspensions.active(FACILITY_ID, List.of(guest.getId(), otherGuest.getId())));
    }

    @Test
    void endedFutureAndOtherFacilitySuspensionsAreNotActive() {
        LocalDate today = suspensions.today();
        suspensions.create(FACILITY_ID, guest.getId(), new CreateSuspension("Theft", 3, today.minusDays(3), null), STAFF);
        suspensions.create(FACILITY_ID, guest.getId(), new CreateSuspension("Curfew", 3, today.plusDays(1), null), STAFF);
        suspensions.create(OTHER_FACILITY_ID, guest.getId(), new CreateSuspension("Theft", 30, today, null), STAFF);

        assertEquals(List.of(), suspensions.active(FACILITY_ID, List.of(guest.getId())));
    }

    @Test
    void liftingEndsTheSuspensionAndCannotRepeat() {
        GuestSuspension created = suspensions.create(FACILITY_ID, guest.getId(),
            new CreateSuspension("Fighting", 30, null, null), STAFF);

        GuestSuspension lifted = suspensions.lift(FACILITY_ID, created.getId(), STAFF);

        assertNotNull(lifted.getLiftedAt());
        assertEquals(List.of(), suspensions.active(FACILITY_ID, List.of(guest.getId())));
        ResponseStatusException again = assertThrows(ResponseStatusException.class,
            () -> suspensions.lift(FACILITY_ID, created.getId(), STAFF));
        assertEquals(HttpStatus.CONFLICT, again.getStatusCode());
    }

    @Test
    void rejectsInvalidSuspensions() {
        assertStatus(HttpStatus.BAD_REQUEST, () -> suspensions.create(FACILITY_ID, guest.getId(),
            new CreateSuspension(" ", 3, null, null), STAFF));
        assertStatus(HttpStatus.BAD_REQUEST, () -> suspensions.create(FACILITY_ID, guest.getId(),
            new CreateSuspension("Theft", 0, null, null), STAFF));
        assertStatus(HttpStatus.BAD_REQUEST, () -> suspensions.create(FACILITY_ID, guest.getId(),
            new CreateSuspension("Theft", 3, suspensions.today().plusYears(2), null), STAFF));
        assertStatus(HttpStatus.NOT_FOUND, () -> suspensions.create(FACILITY_ID, -1L,
            new CreateSuspension("Theft", 3, null, null), STAFF));
    }

    @Test
    void mergingMovesSuspensionsToTheKeptProfile() {
        suspensions.create(FACILITY_ID, guest.getId(), new CreateSuspension("Fighting", 30, null, null), STAFF);

        guestService.mergeGuest(guest.getId(), otherGuest.getId());

        assertEquals(1, suspensions.active(FACILITY_ID, List.of(otherGuest.getId())).size());
    }

    private void assertStatus(HttpStatus status, Runnable action) {
        ResponseStatusException error = assertThrows(ResponseStatusException.class, action::run);
        assertEquals(status, error.getStatusCode());
    }

    private static Guest newGuest(String firstName) {
        Guest newGuest = new Guest();
        newGuest.setFirstName(firstName);
        newGuest.setLastName("Suspended");
        return newGuest;
    }
}
