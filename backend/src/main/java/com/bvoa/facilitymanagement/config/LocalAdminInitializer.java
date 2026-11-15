package com.bvoa.facilitymanagement.config;

import com.bvoa.facilitymanagement.models.ApplicationRole;
import com.bvoa.facilitymanagement.models.Facility;
import com.bvoa.facilitymanagement.models.FacilityStaffRole;
import com.bvoa.facilitymanagement.models.Permission;
import com.bvoa.facilitymanagement.models.RolePermission;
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

/** Seeds a usable local-only administrator without changing production authorization rules. */
@Component
@Profile("local")
public class LocalAdminInitializer implements ApplicationRunner {

    private static final List<String> LOCAL_PERMISSION_CODES = List.of(
        "GUEST_READ", "GUEST_CREATE", "GUEST_UPDATE", "ACTIVITY_CREATE",
        "RESERVATION_CREATE", "RESERVATION_READ", "RESERVATION_UPDATE",
        "BIN_ASSIGN", "CHECK_IN_CONFIRM", "FACILITY_CONFIGURE", "STORAGE_BIN_MANAGE", "REPORT_VIEW",
        "PROGRAM_MANAGE", "PROGRAM_PARTICIPATION_MANAGE",
        "SURVEY_ADMINISTER", "SURVEY_READ",
        "STAFF_ROLE_MANAGE");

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
        if (adminEmail.isBlank()) {
            throw new IllegalStateException("LOCAL_ADMIN_EMAIL must be set for the local profile");
        }
        StaffUser admin = staffUsers.findByEmailIgnoreCase(adminEmail).orElseGet(() -> {
            if (adminPassword.isBlank()) {
                throw new IllegalStateException(
                    "LOCAL_ADMIN_PASSWORD must be set when creating the local administrator");
            }
            StaffUser user = new StaffUser();
            user.setEmail(adminEmail);
            user.setPasswordHash(passwordEncoder.encode(adminPassword));
            user.setEnabled(true);
            return staffUsers.save(user);
        });
        ApplicationRole adminRole = findOrCreateAdminRole();
        grantLocalPermissions(adminRole);
        List<Facility> localFacilities = facilities.findAll();
        if (localFacilities.isEmpty()) localFacilities = List.of(facilities.save(new Facility("Local Development Facility")));
        for (Facility facility : localFacilities) assignRoleIfMissing(admin, facility, adminRole);
        entityManager.flush();
    }

    private ApplicationRole findOrCreateAdminRole() {
        List<ApplicationRole> roles = entityManager.createQuery(
                "select role from ApplicationRole role where role.code = :code", ApplicationRole.class)
            .setParameter("code", "ADMIN").getResultList();
        if (!roles.isEmpty()) return roles.get(0);
        ApplicationRole role = new ApplicationRole();
        role.setCode("ADMIN");
        role.setDisplayName("Local administrator");
        role.setDescription("Local-development role with explicitly seeded permissions.");
        role.setEnabled(true);
        entityManager.persist(role);
        return role;
    }

    private void grantLocalPermissions(ApplicationRole role) {
        for (String code : LOCAL_PERMISSION_CODES) {
            Permission permission = entityManager.createQuery(
                    "select permission from Permission permission where permission.code = :code", Permission.class)
                .setParameter("code", code).getResultStream().findFirst().orElseGet(() -> {
                    Permission created = new Permission();
                    created.setCode(code);
                    created.setDescription("Seeded for local development");
                    entityManager.persist(created);
                    return created;
                });
            boolean linked = !entityManager.createQuery("""
                    select rolePermission from RolePermission rolePermission
                    where rolePermission.role = :role and rolePermission.permission = :permission
                    """, RolePermission.class)
                .setParameter("role", role).setParameter("permission", permission).getResultList().isEmpty();
            if (linked) continue;
            RolePermission rolePermission = new RolePermission();
            rolePermission.setRole(role);
            rolePermission.setPermission(permission);
            entityManager.persist(rolePermission);
        }
    }

    private void assignRoleIfMissing(StaffUser user, Facility facility, ApplicationRole role) {
        if (facilityStaffRoles.existsByStaffUserEmailIgnoreCaseAndFacilityIdAndRoleCodeIn(
                user.getEmail(), facility.getId(), List.of("ADMIN"))) return;
        FacilityStaffRole assignment = new FacilityStaffRole();
        assignment.setStaffUser(user);
        assignment.setFacility(facility);
        assignment.setRole(role);
        entityManager.persist(assignment);
    }
}
