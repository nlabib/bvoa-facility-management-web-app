package com.bvoa.facilitymanagement.services;

import com.bvoa.facilitymanagement.models.Activity;
import com.bvoa.facilitymanagement.models.Facility;
import com.bvoa.facilitymanagement.models.Guest;
import com.bvoa.facilitymanagement.repositories.ActivityRepository;
import com.bvoa.facilitymanagement.repositories.FacilityRepository;
import com.bvoa.facilitymanagement.repositories.GuestRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class ActivityService {

    private final ActivityRepository activityRepository;
    private final GuestRepository guestRepository;
    private final FacilityRepository facilityRepository;

    public ActivityService(
            ActivityRepository activityRepository,
            GuestRepository guestRepository,
            FacilityRepository facilityRepository) {
        this.activityRepository = activityRepository;
        this.guestRepository = guestRepository;
        this.facilityRepository = facilityRepository;
    }

    public Activity recordActivity(Long guestId, Long facilityId, String activityType) {
        if (guestId == null || facilityId == null) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST, "Guest and facility are required");
        }

        if (activityType == null || activityType.isBlank()) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST, "Activity type is required");
        }

        Guest guest = guestRepository.findById(guestId)
            .orElseThrow(() -> new ResponseStatusException(
                HttpStatus.NOT_FOUND, "Guest not found"));

        Facility facility = facilityRepository.findById(facilityId)
            .orElseThrow(() -> new ResponseStatusException(
                HttpStatus.NOT_FOUND, "Facility not found"));

        Activity activity = new Activity();
        activity.setGuest(guest);
        activity.setFacility(facility);
        activity.setActivityType(activityType.trim());

        return activityRepository.save(activity);
    }
}
