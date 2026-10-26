package com.bvoa.facilitymanagement.config;

import com.bvoa.facilitymanagement.models.ApplicationRole;
import com.bvoa.facilitymanagement.models.Facility;
import com.bvoa.facilitymanagement.models.FacilityStaffRole;
import com.bvoa.facilitymanagement.models.StaffUser;
import com.bvoa.facilitymanagement.repositories.FacilityRepository;
import com.bvoa.facilitymanagement.repositories.FacilityStaffRoleRepository;
import com.bvoa.facilitymanagement.repositories.StaffUserRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@Profile("local")
public class LocalAdminInitializer implements ApplicationRunner {

    private final StaffUserRepository staffUsers;
    private final FacilityRepository facilities;
    private final FacilityStaffRoleRepository facilityStaffRoles;
    private final PasswordEncoder passwordEncoder;

    @PersistenceContext
    private EntityManager entityManager;

    @Value("${local.admin.email}")
    private String adminEmail;

    @Value("${local.admin.password}")
    private String adminPassword;

    public LocalAdminInitializer(
            StaffUserRepository staffUsers,
            FacilityRepository facilities,
            FacilityStaffRoleRepository facilityStaffRoles,
            PasswordEncoder passwordEncoder) {
        this.staffUsers = staffUsers;
        this.facilities = facilities;
        this.facilityStaffRoles = facilityStaffRoles;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (adminEmail.isBlank() || adminPassword.isBlank()) {
            throw new IllegalStateException("Local admin email and password must not be blank");
        }

        StaffUser admin = staffUsers.findByEmailIgnoreCase(adminEmail).orElseGet(() -> {
            StaffUser user = new StaffUser();
            user.setEmail(adminEmail);
            user.setPasswordHash(passwordEncoder.encode(adminPassword));
            user.setEnabled(true);
            return staffUsers.save(user);
        });

        ApplicationRole adminRole = findOrCreateAdminRole();
        List<Facility> localFacilities = facilities.findAll();
        if (localFacilities.isEmpty()) {
            localFacilities = List.of(facilities.save(new Facility("Local Development Facility")));
        }

        for (Facility facility : localFacilities) {
            if (!facilityStaffRoles.existsByStaffUserEmailIgnoreCaseAndFacilityIdAndRoleCodeIn(
                    admin.getEmail(), facility.getId(), List.of("ADMIN"))) {
                FacilityStaffRole assignment = new FacilityStaffRole();
                assignment.setStaffUser(admin);
                assignment.setFacility(facility);
                assignment.setRole(adminRole);
                entityManager.persist(assignment);
            }
        }
    }

    private ApplicationRole findOrCreateAdminRole() {
        List<ApplicationRole> roles = entityManager.createQuery(
                "select role from ApplicationRole role where role.code = :code",
                ApplicationRole.class)
            .setParameter("code", "ADMIN")
            .getResultList();
        if (!roles.isEmpty()) {
            return roles.get(0);
        }

        ApplicationRole role = new ApplicationRole();
        role.setCode("ADMIN");
        role.setDisplayName("Administrator");
        role.setDescription("Grants all permissions for local development.");
        role.setEnabled(true);
        entityManager.persist(role);
        return role;
    }
}
