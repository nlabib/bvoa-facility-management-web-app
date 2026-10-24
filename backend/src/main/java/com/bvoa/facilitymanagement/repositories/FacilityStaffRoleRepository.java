package com.bvoa.facilitymanagement.repositories;

import com.bvoa.facilitymanagement.models.FacilityRole;
import com.bvoa.facilitymanagement.models.FacilityStaffRole;
import java.util.Collection;
import org.springframework.data.jpa.repository.JpaRepository;

/** Queries used by future authorization services to enforce facility scope. */
public interface FacilityStaffRoleRepository extends JpaRepository<FacilityStaffRole, Long> {

    boolean existsByStaffUserEmailIgnoreCaseAndFacilityIdAndRoleIn(
        String email,
        Long facilityId,
        Collection<FacilityRole> roles
    );
}
