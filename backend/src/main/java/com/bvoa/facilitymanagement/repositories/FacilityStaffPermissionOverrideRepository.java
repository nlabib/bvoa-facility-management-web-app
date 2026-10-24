package com.bvoa.facilitymanagement.repositories;

import com.bvoa.facilitymanagement.models.FacilityStaffPermissionOverride;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface FacilityStaffPermissionOverrideRepository
        extends JpaRepository<FacilityStaffPermissionOverride, Long> {

    Optional<FacilityStaffPermissionOverride>
            findByStaffUserEmailIgnoreCaseAndFacilityIdAndPermissionCode(
                String email, Long facilityId, String permissionCode);
}
