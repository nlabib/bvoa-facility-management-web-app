package com.bvoa.facilitymanagement.controllers;

import com.bvoa.facilitymanagement.config.SecurityConfig;
import jakarta.servlet.http.HttpServletRequest;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.security.web.csrf.DefaultCsrfToken;
import org.springframework.web.server.ResponseStatusException;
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
    public CsrfToken csrf(CsrfToken csrfToken, HttpServletRequest request) {
        Object rawToken = request.getAttribute(SecurityConfig.RAW_CSRF_TOKEN_ATTRIBUTE);
        if (!(rawToken instanceof String token)) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "CSRF token was not initialized");
        }
        return new DefaultCsrfToken(
            csrfToken.getHeaderName(), csrfToken.getParameterName(), token);
    }

    @GetMapping("/me")
    public Map<String, String> currentStaffMember(@AuthenticationPrincipal UserDetails user) {
        return Map.of("email", user.getUsername());
    }
}
