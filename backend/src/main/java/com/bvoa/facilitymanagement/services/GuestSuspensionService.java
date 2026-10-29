package com.bvoa.facilitymanagement.services;

import com.bvoa.facilitymanagement.models.GuestSuspension;
import com.bvoa.facilitymanagement.repositories.GuestSuspensionRepository;
import com.bvoa.facilitymanagement.repositories.GuestRepository;
import com.bvoa.facilitymanagement.repositories.SuspensionRuleRepository;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/** Manages guest suspensions: creating, lifting, and querying active bars per facility. */
@Service
public class GuestSuspensionService {

    public static final ZoneId FACILITY_ZONE = ZoneId.of("America/New_York");

    private final GuestSuspensionRepository suspensions;
    private final GuestRepository guests;
    private final SuspensionRuleRepository rules;

    public GuestSuspensionService(GuestSuspensionRepository suspensions, GuestRepository guests, SuspensionRuleRepository rules) {
        this.suspensions = suspensions;
        this.guests = guests;
        this.rules = rules;
    }

    public record CreateSuspension(String reason, Integer durationDays, LocalDate startsOn, String notes) {}

    public record ActiveSuspension(Long guestId, String reason, LocalDate returnsOn) {}

    public record RuleOption(String reason, int durationDays) {}

    public LocalDate today() {
        return LocalDate.now(FACILITY_ZONE);
    }

    public List<GuestSuspension> list(Long facilityId, Long guestId) {
        if (!guests.existsById(guestId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Guest not found");
        }
        return suspensions.findByGuestIdAndFacilityIdOrderByStartsOnDescIdDesc(guestId, facilityId);
    }

    @Transactional
    public GuestSuspension create(Long facilityId, Long guestId, CreateSuspension request, String staffEmail) {
        if (!guests.existsById(guestId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Guest not found");
        }

        String reason = request.reason() == null ? "" : request.reason().trim();
        if (reason.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Suspension reason is required");
        }
        if (reason.length() > 255) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Suspension reason must be at most 255 characters");
        }

        Integer durationDays = request.durationDays();
        if (durationDays == null || durationDays < 1 || durationDays > 3650) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Suspension length must be between 1 and 3650 days");
        }

        LocalDate today = today();
        LocalDate startsOn = request.startsOn() == null ? today : request.startsOn();
        if (startsOn.isAfter(today.plusDays(365)) || startsOn.isBefore(today.minusDays(365))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Start date must be within a year of today");
        }

        String notes = request.notes() == null ? null : request.notes().trim();
        if (notes != null && notes.isBlank()) {
            notes = null;
        }

        GuestSuspension suspension = new GuestSuspension();
        suspension.setGuestId(guestId);
        suspension.setFacilityId(facilityId);
        suspension.setReason(reason);
        suspension.setNotes(notes);
        suspension.setStartsOn(startsOn);
        suspension.setReturnsOn(startsOn.plusDays(durationDays));
        suspension.setCreatedBy(staffEmail);

        return suspensions.save(suspension);
    }

    @Transactional
    public GuestSuspension lift(Long facilityId, Long suspensionId, String staffEmail) {
        GuestSuspension suspension = suspensions.findByIdAndFacilityId(suspensionId, facilityId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Suspension not found"));

        if (suspension.getLiftedAt() != null) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Suspension was already lifted");
        }

        suspension.setLiftedAt(OffsetDateTime.now());
        suspension.setLiftedBy(staffEmail);

        return suspensions.save(suspension);
    }

    public List<ActiveSuspension> active(Long facilityId, Collection<Long> guestIds) {
        if (guestIds == null || guestIds.isEmpty()) {
            return List.of();
        }
        List<GuestSuspension> rows = suspensions.findActive(facilityId, guestIds, today());
        LinkedHashMap<Long, ActiveSuspension> byGuest = new LinkedHashMap<>();
        for (GuestSuspension s : rows) {
            byGuest.putIfAbsent(s.getGuestId(), new ActiveSuspension(s.getGuestId(), s.getReason(), s.getReturnsOn()));
        }
        return List.copyOf(byGuest.values());
    }

    public List<RuleOption> ruleOptions(Long facilityId) {
        return rules.findByFacilityIdOrderBySortOrderAscIdAsc(facilityId)
            .stream()
            .map(r -> new RuleOption(r.getReason(), r.getDurationDays()))
            .toList();
    }
}
