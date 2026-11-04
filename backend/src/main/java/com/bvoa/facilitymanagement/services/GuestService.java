package com.bvoa.facilitymanagement.services;

import com.bvoa.facilitymanagement.models.EmergencyContact;
import com.bvoa.facilitymanagement.models.Guest;
import com.bvoa.facilitymanagement.repositories.ActivityRepository;
import com.bvoa.facilitymanagement.repositories.GuestSuspensionRepository;
import com.bvoa.facilitymanagement.repositories.EmergencyContactRepository;
import com.bvoa.facilitymanagement.repositories.GuestRepository;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class GuestService {

    private final GuestRepository guestRepository;
    private final EmergencyContactRepository emergencyContactRepository;
    private final ActivityRepository activityRepository;
    private final GuestSuspensionRepository suspensionRepository;
    private final JdbcTemplate jdbc;

    public GuestService(
        GuestRepository guestRepository,
        EmergencyContactRepository emergencyContactRepository,
        ActivityRepository activityRepository,
        GuestSuspensionRepository suspensionRepository,
        JdbcTemplate jdbc
    ) {
        this.guestRepository = guestRepository;
        this.emergencyContactRepository = emergencyContactRepository;
        this.activityRepository = activityRepository;
        this.suspensionRepository = suspensionRepository;
        this.jdbc = jdbc;
    }

    public Guest createGuest(Guest guest) {
        validateName(guest);
        normalizeOptionalFields(guest);
        return guestRepository.save(guest);
    }

    public Page<Guest> getGuests(int page, int size) {
        return guestRepository.findByMergedIntoGuestIsNull(createPageRequest(page, size));
    }

    public Guest getGuest(Long id) {
        return guestRepository.findById(id)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Guest not found"));
    }

    public Guest updateGuest(Long id, Guest guest) {
        validateName(guest);
        Guest existingGuest = getGuest(id);
        existingGuest.setFirstName(guest.getFirstName());
        existingGuest.setPreferredName(guest.getPreferredName());
        existingGuest.setMiddleNames(guest.getMiddleNames());
        existingGuest.setLastName(guest.getLastName());
        existingGuest.setDateOfBirth(guest.getDateOfBirth());
        existingGuest.setGender(guest.getGender());
        existingGuest.setDisabilityAffectsMovement(guest.getDisabilityAffectsMovement());
        existingGuest.setMobilityDisabilityDetails(guest.getMobilityDisabilityDetails());
        existingGuest.setProfilePhotoUrl(guest.getProfilePhotoUrl());
        normalizeOptionalFields(existingGuest);
        return guestRepository.save(existingGuest);
    }

    @Transactional
    public void deleteGuest(Long id) {
        // Lock the profile before touching dependent records. Reservation
        // creation uses the same guest-first lock order, so concurrent work
        // on one guest serializes instead of racing through cleanup.
        Guest guest = guestRepository.findByIdForUpdate(id)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Guest not found"));
        if (guestRepository.existsByMergedIntoGuestId(id)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                "A merged guest profile depends on this guest and must be retained");
        }

        // Keep the reservation history and its recorded name, but remove the
        // deleted profile from the operational links that would block deletion.
        jdbc.update("""
                UPDATE reservations
                SET listed_guest_id = NULL, guest_profile_deleted = TRUE
                WHERE listed_guest_id = ?
                """, id);
        jdbc.update("""
                UPDATE reservations
                SET checked_in_guest_id = NULL, guest_profile_deleted = TRUE
                WHERE checked_in_guest_id = ?
                """, id);
        activityRepository.deleteByGuestId(id);
        suspensionRepository.deleteByGuestId(id);
        emergencyContactRepository.deleteByGuestId(id);
        guestRepository.delete(guest);
    }

    public Page<Guest> searchGuests(String name, int page, int size) {
        String[] nameParts = name.trim().split("\\s+");
        Specification<Guest> specification = (root, query, criteriaBuilder) -> {
            var predicates = new java.util.ArrayList<jakarta.persistence.criteria.Predicate>();
            predicates.add(criteriaBuilder.isNull(root.get("mergedIntoGuest")));
            for (String namePart : nameParts) {
                String pattern = "%" + namePart.toLowerCase(java.util.Locale.ROOT) + "%";
                predicates.add(criteriaBuilder.or(
                    criteriaBuilder.like(criteriaBuilder.lower(root.get("firstName")), pattern),
                    criteriaBuilder.like(criteriaBuilder.lower(root.get("lastName")), pattern),
                    criteriaBuilder.like(criteriaBuilder.lower(root.get("preferredName")), pattern),
                    criteriaBuilder.like(criteriaBuilder.lower(root.get("middleNames")), pattern),
                    criteriaBuilder.like(criteriaBuilder.lower(root.get("name")), pattern)
                ));
            }
            return criteriaBuilder.and(predicates.toArray(jakarta.persistence.criteria.Predicate[]::new));
        };
        return guestRepository.findAll(specification, createPageRequest(page, size));
    }

    public List<Guest> findPotentialDuplicates(Long id) {
        Guest guest = getGuest(id);
        if (guest.getDateOfBirth() == null) {
            return guestRepository.findPotentialDuplicatesByName(
                id, guest.getFirstName(), guest.getLastName()
            );
        }
        return guestRepository.findPotentialDuplicates(
            id, guest.getFirstName(), guest.getLastName(), guest.getDateOfBirth()
        );
    }

    public List<EmergencyContact> getEmergencyContacts(Long id) {
        getGuest(id);
        return emergencyContactRepository.findByGuestIdOrderByPrimaryDescIdAsc(id);
    }

    @Transactional
    public EmergencyContact addEmergencyContact(Long guestId, EmergencyContact contact) {
        Guest guest = getGuest(guestId);
        if (Boolean.TRUE.equals(contact.getPrimary())) {
            emergencyContactRepository.clearPrimaryContact(guestId);
        }
        contact.setGuest(guest);
        return emergencyContactRepository.save(contact);
    }

    /**
     * Retains the source profile for traceability while moving operational
     * activity and contacts to the profile selected as the source of truth.
     */
    @Transactional
    public Guest mergeGuest(Long sourceGuestId, Long targetGuestId) {
        if (sourceGuestId.equals(targetGuestId)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A guest cannot be merged into itself");
        }

        Guest sourceGuest = getGuest(sourceGuestId);
        Guest targetGuest = getGuest(targetGuestId);
        if (sourceGuest.getMergedIntoGuest() != null || targetGuest.getMergedIntoGuest() != null) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Both profiles must be active before merging");
        }

        if (emergencyContactRepository.existsByGuestIdAndPrimaryTrue(targetGuestId)) {
            emergencyContactRepository.clearPrimaryContact(sourceGuestId);
        }
        emergencyContactRepository.moveContacts(sourceGuestId, targetGuest);
        activityRepository.moveActivities(sourceGuestId, targetGuest);
        suspensionRepository.moveSuspensions(sourceGuestId, targetGuestId);
        sourceGuest.mergeInto(targetGuest);
        guestRepository.save(sourceGuest);
        return targetGuest;
    }

    private Pageable createPageRequest(int page, int size) {
        if (page < 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Page must be zero or greater");
        }
        if (size < 1 || size > 100) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Size must be between 1 and 100");
        }
        return PageRequest.of(page, size, Sort.by(Sort.Direction.ASC, "id"));
    }

    private void validateName(Guest guest) {
        if (guest.getFirstName() == null || guest.getFirstName().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Guest first name is required");
        }
        guest.setFirstName(guest.getFirstName().trim());
        guest.setLastName(guest.getLastName() == null ? "" : guest.getLastName().trim());
    }

    private void normalizeOptionalFields(Guest guest) {
        guest.setMiddleNames(guest.getMiddleNames() == null || guest.getMiddleNames().isBlank()
            ? null : guest.getMiddleNames().trim());
        guest.setMobilityDisabilityDetails(Boolean.TRUE.equals(guest.getDisabilityAffectsMovement())
            && guest.getMobilityDisabilityDetails() != null
            && !guest.getMobilityDisabilityDetails().isBlank()
                ? guest.getMobilityDisabilityDetails().trim() : null);
    }
}
