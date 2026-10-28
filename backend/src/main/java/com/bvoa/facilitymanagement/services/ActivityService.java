package com.bvoa.facilitymanagement.services;

import com.bvoa.facilitymanagement.models.Activity;
import com.bvoa.facilitymanagement.models.Facility;
import com.bvoa.facilitymanagement.models.Guest;
import com.bvoa.facilitymanagement.repositories.ActivityRepository;
import com.bvoa.facilitymanagement.repositories.FacilityRepository;
import com.bvoa.facilitymanagement.repositories.GuestRepository;
import java.time.LocalDate;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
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

    public Activity recordActivity(Long facilityId, Long guestId, String activityType) {
        Guest guest = guests.findById(guestId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Guest not found"));
        Facility facility = facilities.findById(facilityId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Facility not found"));
        if (activityType == null || activityType.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Activity type is required");
        }
        Activity activity = new Activity();
        activity.setGuest(guest);
        activity.setFacility(facility);
        activity.setActivityType(activityType.trim());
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
}
