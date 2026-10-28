package com.bvoa.facilitymanagement.controllers;

import com.bvoa.facilitymanagement.models.Activity;
import com.bvoa.facilitymanagement.services.ActivityService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDateTime;
import java.util.List;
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

@RestController
@RequestMapping("/api/facilities/{facilityId}/activities")
public class ActivityController {
    private final ActivityService activityService;

    public ActivityController(ActivityService activityService) { this.activityService = activityService; }

    public record CreateActivityRequest(@NotNull Long guestId, @NotBlank String activityType) {}
    public record ActivityResponse(Long id, Long guestId, Long facilityId, String activityType, LocalDateTime recordedAt) {}

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@facilityPermissionService.hasPermission(authentication, #facilityId, 'ACTIVITY_CREATE')")
    public ActivityResponse recordActivity(@PathVariable Long facilityId, @Valid @RequestBody CreateActivityRequest request) {
        Activity activity = activityService.recordActivity(facilityId, request.guestId(), request.activityType());
        return new ActivityResponse(activity.getId(), request.guestId(), facilityId,
            activity.getActivityType(), activity.getRecordedAt());
    }

    @GetMapping
    @PreAuthorize("@facilityPermissionService.hasPermission(authentication, #facilityId, 'GUEST_READ')")
    public List<ActivityResponse> getGuestActivities(@PathVariable Long facilityId, @RequestParam Long guestId) {
        return activityService.getGuestActivities(facilityId, guestId).stream()
            .map(activity -> new ActivityResponse(activity.getId(), guestId, facilityId,
                activity.getActivityType(), activity.getRecordedAt()))
            .toList();
    }
}
