package com.bvoa.facilitymanagement.controllers;

import com.bvoa.facilitymanagement.models.Activity;
import com.bvoa.facilitymanagement.services.ActivityService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;

@RestController
@RequestMapping("/api/activities")
public class ActivityController {

    private final ActivityService activityService;

    public ActivityController(ActivityService activityService) {
        this.activityService = activityService;
    }

    public record CreateActivityRequest(
            @NotNull Long guestId,
            @NotNull Long facilityId,
            @NotBlank String activityType
    ) {}

    public record ActivityResponse(
            Long id,
            Long guestId,
            Long facilityId,
            String activityType,
            LocalDateTime recordedAt
    ) {}

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ActivityResponse recordActivity(
            @Valid @RequestBody CreateActivityRequest request
    ) {
        Activity activity = activityService.recordActivity(
                request.guestId(),
                request.facilityId(),
                request.activityType()
        );

        return new ActivityResponse(
                activity.getId(),
                request.guestId(),
                request.facilityId(),
                activity.getActivityType(),
                activity.getRecordedAt()
        );
    }
}
