package com.bvoa.facilitymanagement.controllers;

import com.bvoa.facilitymanagement.models.EmergencyContact;
import com.bvoa.facilitymanagement.models.Guest;
import com.bvoa.facilitymanagement.services.GuestService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/facilities/{facilityId}/guests")
public class GuestController {

    private final GuestService guestService;

    public GuestController(GuestService guestService) {
        this.guestService = guestService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@facilityPermissionService.hasPermission(authentication, #facilityId, 'GUEST_CREATE')")
    public Guest createGuest(@PathVariable Long facilityId, @Valid @RequestBody Guest guest) {
        return guestService.createGuest(guest);
    }

    @GetMapping
    @PreAuthorize("@facilityPermissionService.hasPermission(authentication, #facilityId, 'GUEST_READ')")
    public Page<Guest> getGuests(
        @PathVariable Long facilityId,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size
    ) {
        return guestService.getGuests(page, size);
    }

    @GetMapping("/{id}")
    @PreAuthorize("@facilityPermissionService.hasPermission(authentication, #facilityId, 'GUEST_READ')")
    public Guest getGuest(@PathVariable Long facilityId, @PathVariable Long id) {
        return guestService.getGuest(id);
    }

    @PutMapping("/{id}")
    @PreAuthorize("@facilityPermissionService.hasPermission(authentication, #facilityId, 'GUEST_UPDATE')")
    public Guest updateGuest(
        @PathVariable Long facilityId, @PathVariable Long id, @Valid @RequestBody Guest guest) {
        return guestService.updateGuest(id, guest);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("@facilityPermissionService.hasPermission(authentication, #facilityId, 'GUEST_UPDATE')")
    public void deleteGuest(@PathVariable Long facilityId, @PathVariable Long id) {
        guestService.deleteGuest(id);
    }

    @GetMapping("/search")
    @PreAuthorize("@facilityPermissionService.hasPermission(authentication, #facilityId, 'GUEST_READ')")
    public Page<Guest> searchGuests(
        @PathVariable Long facilityId,
        @RequestParam String name,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size
    ) {
        return guestService.searchGuests(name, page, size);
    }

    @GetMapping("/{id}/potential-duplicates")
    @PreAuthorize("@facilityPermissionService.hasPermission(authentication, #facilityId, 'GUEST_READ')")
    public java.util.List<Guest> findPotentialDuplicates(@PathVariable Long facilityId, @PathVariable Long id) {
        return guestService.findPotentialDuplicates(id);
    }

    @GetMapping("/{id}/emergency-contacts")
    @PreAuthorize("@facilityPermissionService.hasPermission(authentication, #facilityId, 'GUEST_READ')")
    public java.util.List<EmergencyContact> getEmergencyContacts(@PathVariable Long facilityId, @PathVariable Long id) {
        return guestService.getEmergencyContacts(id);
    }

    @PostMapping("/{id}/emergency-contacts")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@facilityPermissionService.hasPermission(authentication, #facilityId, 'GUEST_UPDATE')")
    public EmergencyContact addEmergencyContact(
        @PathVariable Long facilityId, @PathVariable Long id,
        @Valid @RequestBody EmergencyContact emergencyContact
    ) {
        return guestService.addEmergencyContact(id, emergencyContact);
    }

    @PostMapping("/{sourceGuestId}/merge-into/{targetGuestId}")
    @PreAuthorize("@facilityPermissionService.hasPermission(authentication, #facilityId, 'GUEST_UPDATE')")
    public Guest mergeGuest(
        @PathVariable Long facilityId,
        @PathVariable Long sourceGuestId,
        @PathVariable Long targetGuestId
    ) {
        return guestService.mergeGuest(sourceGuestId, targetGuestId);
    }
}
