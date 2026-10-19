package com.bvoa.facilitymanagement.services;

import com.bvoa.facilitymanagement.models.Guest;
import com.bvoa.facilitymanagement.repositories.GuestRepository;
import java.util.List;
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

    public List<Guest> getGuests() {
        return guestRepository.findAll();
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

    public List<Guest> searchGuests(String name) {
        return guestRepository.findByNameContainingIgnoreCase(name.trim());
    }
}
