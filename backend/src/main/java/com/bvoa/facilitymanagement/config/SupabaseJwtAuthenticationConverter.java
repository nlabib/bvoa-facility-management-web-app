package com.bvoa.facilitymanagement.config;

import com.bvoa.facilitymanagement.services.StaffAccountService;
import org.springframework.core.convert.converter.Converter;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.util.StringUtils;

/**
 * Turns a verified Supabase access token into the same principal the rest of
 * the API already uses: a UserDetails named by the staff member's email.
 * Facility permissions are still resolved per request from staff roles.
 */
public class SupabaseJwtAuthenticationConverter implements Converter<Jwt, AbstractAuthenticationToken> {

    private final StaffAccountService staffAccounts;

    public SupabaseJwtAuthenticationConverter(StaffAccountService staffAccounts) {
        this.staffAccounts = staffAccounts;
    }

    @Override
    public AbstractAuthenticationToken convert(Jwt jwt) {
        String email = jwt.getClaimAsString("email");
        if (!StringUtils.hasText(email)) {
            throw new BadCredentialsException("Token has no email");
        }
        UserDetails staff = staffAccounts.signedInStaff(email);
        return UsernamePasswordAuthenticationToken.authenticated(staff, jwt, staff.getAuthorities());
    }
}
