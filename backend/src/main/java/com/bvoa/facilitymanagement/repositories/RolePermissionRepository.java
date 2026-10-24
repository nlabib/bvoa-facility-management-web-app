package com.bvoa.facilitymanagement.repositories;

import com.bvoa.facilitymanagement.models.RolePermission;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface RolePermissionRepository extends JpaRepository<RolePermission, Long> {

    @Query("""
        select count(rolePermission) > 0
        from FacilityStaffRole assignment, RolePermission rolePermission
        where lower(assignment.staffUser.email) = lower(:email)
          and assignment.facility.id = :facilityId
          and assignment.role = rolePermission.role
          and assignment.role.enabled = true
          and rolePermission.permission.code = :permissionCode
        """)
    boolean hasRoleDerivedPermission(
        @Param("email") String email,
        @Param("facilityId") Long facilityId,
        @Param("permissionCode") String permissionCode
    );
}
