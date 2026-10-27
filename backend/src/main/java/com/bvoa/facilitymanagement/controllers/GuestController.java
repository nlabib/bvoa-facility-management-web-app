package com.bvoa.facilitymanagement.controllers;

import com.bvoa.facilitymanagement.models.EmergencyContact;
import com.bvoa.facilitymanagement.models.Guest;
import com.bvoa.facilitymanagement.services.GuestService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/guests")
public class GuestController {

    private final GuestService guestService;

    public GuestController(GuestService guestService) {
        this.guestService = guestService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Guest createGuest(@Valid @RequestBody Guest guest) {
        return guestService.createGuest(guest);
    }

    @GetMapping
    public Page<Guest> getGuests(
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size
    ) {
        return guestService.getGuests(page, size);
    }

    @GetMapping("/{id}")
    public Guest getGuest(@PathVariable Long id) {
        return guestService.getGuest(id);
    }

    @PutMapping("/{id}")
    public Guest updateGuest(@PathVariable Long id, @Valid @RequestBody Guest guest) {
        return guestService.updateGuest(id, guest);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteGuest(@PathVariable Long id) {
        guestService.deleteGuest(id);
    }

    @GetMapping("/search")
    public Page<Guest> searchGuests(
        @RequestParam String name,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size
    ) {
        return guestService.searchGuests(name, page, size);
    }

    @GetMapping("/{id}/potential-duplicates")
    public java.util.List<Guest> findPotentialDuplicates(@PathVariable Long id) {
        return guestService.findPotentialDuplicates(id);
    }

    @GetMapping("/{id}/emergency-contacts")
    public java.util.List<EmergencyContact> getEmergencyContacts(@PathVariable Long id) {
        return guestService.getEmergencyContacts(id);
    }

    @PostMapping("/{id}/emergency-contacts")
    @ResponseStatus(HttpStatus.CREATED)
    public EmergencyContact addEmergencyContact(
        @PathVariable Long id,
        @Valid @RequestBody EmergencyContact emergencyContact
    ) {
        return guestService.addEmergencyContact(id, emergencyContact);
    }

    @PostMapping("/{sourceGuestId}/merge-into/{targetGuestId}")
    public Guest mergeGuest(@PathVariable Long sourceGuestId, @PathVariable Long targetGuestId) {
        return guestService.mergeGuest(sourceGuestId, targetGuestId);
    }
}
