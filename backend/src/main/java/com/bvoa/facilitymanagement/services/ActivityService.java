package com.bvoa.facilitymanagement.services;

import com.bvoa.facilitymanagement.models.Activity;
import com.bvoa.facilitymanagement.models.Facility;
import com.bvoa.facilitymanagement.models.Guest;
import com.bvoa.facilitymanagement.repositories.ActivityRepository;
import com.bvoa.facilitymanagement.repositories.FacilityRepository;
import com.bvoa.facilitymanagement.repositories.GuestRepository;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.Instant;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class ActivityService {
    private final ActivityRepository activities;
    private final GuestRepository guests;
    private final FacilityRepository facilities;

    public ActivityService(ActivityRepository activities, GuestRepository guests, FacilityRepository facilities) {
        this.activities = activities;
        this.guests = guests;
        this.facilities = facilities;
    }

    @Transactional
    public Activity recordActivity(Long facilityId, Long guestId, String activityType) {
        return recordActivity(facilityId, guestId, activityType, LocalDate.now(), false);
    }

    @Transactional
    public Activity recordActivity(Long facilityId, Long guestId, String activityType, LocalDate attendanceDate) {
        return recordActivity(facilityId, guestId, activityType, attendanceDate, true);
    }

    private Activity recordActivity(
            Long facilityId, Long guestId, String activityType, LocalDate attendanceDate, boolean enforceServiceDate) {
        if (attendanceDate == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Attendance date is required");
        }
        if (enforceServiceDate && attendanceDate.isAfter(ReservationService.currentServiceDate(Instant.now()))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                "Attendance for that date opens at 12:00 PM Eastern that day");
        }
        // Serializing records for one guest ensures two browser pages cannot
        // create the same attendance record at the same time.
        Guest guest = guests.findByIdForUpdate(guestId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Guest not found"));
        Facility facility = facilities.findById(facilityId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Facility not found"));
        if (activityType == null || activityType.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Activity type is required");
        }
        String normalizedActivityType = activityType.trim();
        LocalDateTime startOfAttendanceDate = attendanceDate.atStartOfDay();
        if (activities.existsByGuestIdAndFacilityIdAndActivityTypeIgnoreCaseAndRecordedAtGreaterThanEqualAndRecordedAtLessThan(
                guestId, facilityId, normalizedActivityType, startOfAttendanceDate, attendanceDate.plusDays(1).atStartOfDay())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                "Attendance for this guest and activity has already been recorded on that date");
        }
        Activity activity = new Activity();
        activity.setGuest(guest);
        activity.setFacility(facility);
        activity.setActivityType(normalizedActivityType);
        activity.setRecordedAt(LocalDateTime.of(attendanceDate, LocalTime.now()));
        return activities.save(activity);
    }

    /** A guest's attendance history at one facility, most recent first. */
    public List<Activity> getGuestActivities(Long facilityId, Long guestId) {
        if (!guests.existsById(guestId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Guest not found");
        }
        return activities.findByGuestIdAndFacilityIdOrderByRecordedAtDescIdDesc(guestId, facilityId);
    }

    /** Everything recorded at a facility on one calendar day, most recent first. */
    public List<Activity> getActivitiesOn(Long facilityId, LocalDate date) {
        return activities.findByFacilityIdAndRecordedAtGreaterThanEqualAndRecordedAtLessThanOrderByRecordedAtDescIdDesc(
            facilityId, date.atStartOfDay(), date.plusDays(1).atStartOfDay());
    }

    @Transactional
    public void removeActivity(Long facilityId, Long activityId) {
        Activity activity = activities.findByIdAndFacilityId(activityId, facilityId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Attendance record not found"));
        activities.delete(activity);
    }
}
