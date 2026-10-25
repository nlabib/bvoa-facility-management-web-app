package com.bvoa.facilitymanagement.services;

import com.bvoa.facilitymanagement.models.StaffUser;
import com.bvoa.facilitymanagement.repositories.StaffUserRepository;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;

/** Loads staff credentials; facility permissions are resolved per request/resource. */
@Service
public class StaffUserDetailsService implements UserDetailsService {

    private final StaffUserRepository staffUsers;

    public StaffUserDetailsService(StaffUserRepository staffUsers) {
        this.staffUsers = staffUsers;
    }

    @Override
    public UserDetails loadUserByUsername(String email) throws UsernameNotFoundException {
        StaffUser staffUser = staffUsers.findByEmailIgnoreCase(email)
            .orElseThrow(() -> new UsernameNotFoundException("Staff account not found"));

        return User.withUsername(staffUser.getEmail())
            .password(staffUser.getPasswordHash())
            .disabled(!staffUser.isEnabled())
            .authorities("AUTHENTICATED_STAFF")
            .build();
    }
}
