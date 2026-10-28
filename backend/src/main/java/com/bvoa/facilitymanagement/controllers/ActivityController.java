package com.bvoa.facilitymanagement.controllers;

import com.bvoa.facilitymanagement.models.Activity;
import com.bvoa.facilitymanagement.services.ActivityService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/facilities/{facilityId}/activities")
public class ActivityController {
    private final ActivityService activityService;

    public ActivityController(ActivityService activityService) { this.activityService = activityService; }

    public record CreateActivityRequest(@NotNull Long guestId, @NotBlank String activityType) {}
    public record ActivityResponse(
        Long id, Long guestId, String guestName, Long facilityId, String activityType, LocalDateTime recordedAt) {

        static ActivityResponse from(Activity activity, Long facilityId) {
            return new ActivityResponse(activity.getId(), activity.getGuest().getId(), activity.getGuest().getName(),
                facilityId, activity.getActivityType(), activity.getRecordedAt());
        }
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@facilityPermissionService.hasPermission(authentication, #facilityId, 'ACTIVITY_CREATE')")
    public ActivityResponse recordActivity(@PathVariable Long facilityId, @Valid @RequestBody CreateActivityRequest request) {
        Activity activity = activityService.recordActivity(facilityId, request.guestId(), request.activityType());
        return ActivityResponse.from(activity, facilityId);
    }

    @GetMapping
    @PreAuthorize("@facilityPermissionService.hasPermission(authentication, #facilityId, 'GUEST_READ')")
    public List<ActivityResponse> getActivities(
        @PathVariable Long facilityId,
        @RequestParam(required = false) Long guestId,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date
    ) {
        // Either one guest's history, or the whole facility's log for one day.
        List<Activity> results;
        if (guestId != null) {
            results = activityService.getGuestActivities(facilityId, guestId);
        } else if (date != null) {
            results = activityService.getActivitiesOn(facilityId, date);
        } else {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Provide guestId or date");
        }
        return results.stream().map(activity -> ActivityResponse.from(activity, facilityId)).toList();
    }
}
