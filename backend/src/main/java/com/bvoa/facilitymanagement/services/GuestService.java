package com.bvoa.facilitymanagement.services;

import com.bvoa.facilitymanagement.models.Guest;
import com.bvoa.facilitymanagement.repositories.GuestRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class GuestService {

    private final GuestRepository guestRepository;

    public GuestService(GuestRepository guestRepository) {
        this.guestRepository = guestRepository;
    }

    public Guest createGuest(Guest guest) {
        return guestRepository.save(guest);
    }

    public Page<Guest> getGuests(int page, int size) {
        return guestRepository.findAll(createPageRequest(page, size));
    }

    public Guest getGuest(Long id) {
        return guestRepository.findById(id)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Guest not found"));
    }

    public Guest updateGuest(Long id, Guest guest) {
        Guest existingGuest = getGuest(id);
        existingGuest.setName(guest.getName());
        return guestRepository.save(existingGuest);
    }

    public void deleteGuest(Long id) {
        guestRepository.delete(getGuest(id));
    }

    public Page<Guest> searchGuests(String name, int page, int size) {
        return guestRepository.findByNameContainingIgnoreCase(name.trim(), createPageRequest(page, size));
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
