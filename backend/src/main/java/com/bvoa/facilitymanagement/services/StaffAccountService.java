package com.bvoa.facilitymanagement.services;

import com.bvoa.facilitymanagement.models.StaffUser;
import com.bvoa.facilitymanagement.repositories.StaffUserRepository;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.stereotype.Service;

/**
 * Links Supabase Auth users to staff accounts. Anyone may sign up with
 * Supabase, but a new account gets no facility roles, so it can call nothing
 * beyond /api/auth/me until an administrator assigns a role.
 */
@Service
public class StaffAccountService {

    private final StaffUserRepository staffUsers;
    private final JdbcTemplate jdbc;

    public StaffAccountService(StaffUserRepository staffUsers, JdbcTemplate jdbc) {
        this.staffUsers = staffUsers;
        this.jdbc = jdbc;
    }

    /** The staff account for a verified sign-in, created on first sign-in. */
    public UserDetails signedInStaff(String email) {
        StaffUser staffUser = staffUsers.findByEmailIgnoreCase(email).orElseGet(() -> createAccount(email));
        if (!staffUser.isEnabled()) {
            throw new DisabledException("Staff account is disabled");
        }
        return User.withUsername(staffUser.getEmail())
            .password("")
            .authorities("AUTHENTICATED_STAFF")
            .build();
    }

    /** True once an administrator has given the account a role or permission at any facility. */
    public boolean isApproved(String email) {
        Boolean approved = jdbc.queryForObject("""
                SELECT EXISTS (
                    SELECT 1 FROM facility_staff_roles r
                    JOIN staff_users u ON u.id = r.staff_user_id
                    WHERE LOWER(u.email) = LOWER(?)
                ) OR EXISTS (
                    SELECT 1 FROM facility_staff_permission_overrides o
                    JOIN staff_users u ON u.id = o.staff_user_id
                    WHERE LOWER(u.email) = LOWER(?) AND o.granted
                )
                """, Boolean.class, email, email);
        return Boolean.TRUE.equals(approved);
    }

    private StaffUser createAccount(String email) {
        StaffUser staffUser = new StaffUser();
        staffUser.setEmail(email.trim().toLowerCase());
        staffUser.setEnabled(true);
        try {
            return staffUsers.saveAndFlush(staffUser);
        } catch (DataIntegrityViolationException concurrentFirstSignIn) {
            // Two first requests raced; the other one created the account.
            return staffUsers.findByEmailIgnoreCase(email).orElseThrow(() -> concurrentFirstSignIn);
        }
    }
}
