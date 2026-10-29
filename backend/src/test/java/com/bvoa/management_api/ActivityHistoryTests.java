package com.bvoa.management_api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.bvoa.facilitymanagement.models.Activity;
import com.bvoa.facilitymanagement.models.Guest;
import com.bvoa.facilitymanagement.repositories.GuestRepository;
import com.bvoa.facilitymanagement.services.ActivityService;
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
class ActivityHistoryTests {

    @Autowired
    private ActivityService activityService;

    @Autowired
    private GuestRepository guestRepository;

    @Autowired
    private JdbcTemplate jdbc;

    private Guest guest;

    @BeforeEach
    void setUp() {
        jdbc.update("DELETE FROM activities");
        jdbc.update("MERGE INTO facility (id, name) KEY (id) VALUES (101, 'Attendance Facility')");
        jdbc.update("MERGE INTO facility (id, name) KEY (id) VALUES (102, 'Other Facility')");
        Guest newGuest = new Guest();
        newGuest.setFirstName("Avery");
        newGuest.setLastName("Attendee");
        guest = guestRepository.save(newGuest);
    }

    /** Other test classes reset the facility table, which activities reference. */
    @AfterEach
    void removeActivities() {
        jdbc.update("DELETE FROM activities");
    }

    @Test
    void listsGuestActivitiesAtFacilityMostRecentFirst() {
        activityService.recordActivity(101L, guest.getId(), "Shower");
        activityService.recordActivity(101L, guest.getId(), "Laundry");
        activityService.recordActivity(102L, guest.getId(), "Movie");

        List<String> types = activityService.getGuestActivities(101L, guest.getId()).stream()
            .map(Activity::getActivityType)
            .toList();

        assertEquals(List.of("Laundry", "Shower"), types);
    }

    @Test
    void listsFacilityActivitiesForOneDay() {
        activityService.recordActivity(101L, guest.getId(), "Shower");
        activityService.recordActivity(102L, guest.getId(), "Movie");
        java.time.LocalDate today = java.time.LocalDate.now();

        assertEquals(List.of("Shower"), activityService.getActivitiesOn(101L, today).stream()
            .map(Activity::getActivityType).toList());
        assertEquals(List.of(), activityService.getActivitiesOn(101L, today.minusDays(1)));
    }

    @Test
    void rejectsDuplicateAttendanceForTheSameGuestAndActivityToday() {
        activityService.recordActivity(101L, guest.getId(), "Shower");

        ResponseStatusException error = assertThrows(ResponseStatusException.class,
            () -> activityService.recordActivity(101L, guest.getId(), "shower"));

        assertEquals(HttpStatus.CONFLICT, error.getStatusCode());
    }

    @Test
    void removesAttendanceOnlyFromItsFacility() {
        Activity activity = activityService.recordActivity(101L, guest.getId(), "Shower");

        activityService.removeActivity(101L, activity.getId());

        assertEquals(List.of(), activityService.getActivitiesOn(101L, java.time.LocalDate.now()));
        assertThrows(ResponseStatusException.class, () -> activityService.removeActivity(102L, activity.getId()));
    }

    @Test
    void rejectsAttendanceForAnUnavailableFutureGuestListDate() {
        ResponseStatusException error = assertThrows(ResponseStatusException.class,
            () -> activityService.recordActivity(101L, guest.getId(), "Shower", java.time.LocalDate.now().plusDays(1)));

        assertEquals(HttpStatus.BAD_REQUEST, error.getStatusCode());
    }

    @Test
    void unknownGuestIsNotFound() {
        assertThrows(ResponseStatusException.class, () -> activityService.getGuestActivities(101L, -1L));
    }
}
