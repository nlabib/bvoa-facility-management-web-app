package com.bvoa.facilitymanagement.repositories;

import com.bvoa.facilitymanagement.models.FacilityStaffRole;
import java.util.Collection;
import org.springframework.data.jpa.repository.JpaRepository;

/** Queries used by future authorization services to enforce facility scope. */
public interface FacilityStaffRoleRepository extends JpaRepository<FacilityStaffRole, Long> {

    boolean existsByStaffUserEmailIgnoreCaseAndFacilityIdAndRoleCodeIn(
        String email,
        Long facilityId,
        Collection<String> roleCodes
    );
}
