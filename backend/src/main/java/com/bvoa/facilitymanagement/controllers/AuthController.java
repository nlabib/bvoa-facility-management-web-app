package com.bvoa.facilitymanagement.controllers;

import java.util.Map;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Endpoints supporting the browser session workflow. */
@RestController
@RequestMapping("/api/auth")
public class AuthController {

    /**
     * Causes Spring Security to expose a CSRF token before a browser submits
     * the form-login request or another state-changing request.
     */
    @GetMapping("/csrf")
    public CsrfToken csrf(CsrfToken csrfToken) {
        return csrfToken;
    }

    @GetMapping("/me")
    public Map<String, String> currentStaffMember(@AuthenticationPrincipal UserDetails user) {
        return Map.of("email", user.getUsername());
    }
}
