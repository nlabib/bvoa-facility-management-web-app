package com.bvoa.facilitymanagement.services;

import com.bvoa.facilitymanagement.models.EmergencyContact;
import com.bvoa.facilitymanagement.models.Guest;
import com.bvoa.facilitymanagement.repositories.ActivityRepository;
import com.bvoa.facilitymanagement.repositories.EmergencyContactRepository;
import com.bvoa.facilitymanagement.repositories.GuestRepository;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class GuestService {

    private final GuestRepository guestRepository;
    private final EmergencyContactRepository emergencyContactRepository;
    private final ActivityRepository activityRepository;

    public GuestService(
        GuestRepository guestRepository,
        EmergencyContactRepository emergencyContactRepository,
        ActivityRepository activityRepository
    ) {
        this.guestRepository = guestRepository;
        this.emergencyContactRepository = emergencyContactRepository;
        this.activityRepository = activityRepository;
    }

    public Guest createGuest(Guest guest) {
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
        Guest existingGuest = getGuest(id);
        existingGuest.setFirstName(guest.getFirstName());
        existingGuest.setLastName(guest.getLastName());
        existingGuest.setDateOfBirth(guest.getDateOfBirth());
        existingGuest.setGender(guest.getGender());
        existingGuest.setDisabilityAffectsMovement(guest.getDisabilityAffectsMovement());
        existingGuest.setProfilePhotoUrl(guest.getProfilePhotoUrl());
        return guestRepository.save(existingGuest);
    }

    public void deleteGuest(Long id) {
        guestRepository.delete(getGuest(id));
    }

    public Page<Guest> searchGuests(String name, int page, int size) {
        return guestRepository.findByNameContainingIgnoreCaseAndMergedIntoGuestIsNull(
            name.trim(), createPageRequest(page, size)
        );
    }

    public List<Guest> findPotentialDuplicates(Long id) {
        Guest guest = getGuest(id);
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
}
