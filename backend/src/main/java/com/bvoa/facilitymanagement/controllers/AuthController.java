package com.bvoa.facilitymanagement.controllers;

import com.bvoa.facilitymanagement.services.StaffAccountService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Sign-in itself happens in Supabase Auth; this reports the signed-in staff account. */
@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final StaffAccountService staffAccounts;

    public AuthController(StaffAccountService staffAccounts) {
        this.staffAccounts = staffAccounts;
    }

    /** approved is false until an administrator gives the account a role. */
    public record CurrentStaffMember(String email, boolean approved) {}

    @GetMapping("/me")
    public CurrentStaffMember currentStaffMember(@AuthenticationPrincipal UserDetails user) {
        return new CurrentStaffMember(user.getUsername(), staffAccounts.isApproved(user.getUsername()));
    }
}
