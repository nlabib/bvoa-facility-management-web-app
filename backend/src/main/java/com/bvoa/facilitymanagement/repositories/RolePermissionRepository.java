package com.bvoa.facilitymanagement.repositories;

import com.bvoa.facilitymanagement.models.RolePermission;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface RolePermissionRepository extends JpaRepository<RolePermission, Long> {

    @Query("""
        select count(assignment) > 0
        from FacilityStaffRole assignment
        where lower(assignment.staffUser.email) = lower(:email)
          and assignment.role.code = 'ADMIN'
          and assignment.role.enabled = true
        """)
    boolean hasAdministratorRole(@Param("email") String email);

    @Query("""
        select count(assignment) > 0
        from FacilityStaffRole assignment
        where lower(assignment.staffUser.email) = lower(:email)
          and assignment.facility.id = :facilityId
          and assignment.role.enabled = true
          and (
            assignment.role.code = 'ADMIN'
            or exists (
                select rolePermission.id
                from RolePermission rolePermission
                where rolePermission.role = assignment.role
                  and rolePermission.permission.code = :permissionCode
            )
          )
        """)
    boolean hasRoleDerivedPermission(
        @Param("email") String email,
        @Param("facilityId") Long facilityId,
        @Param("permissionCode") String permissionCode
    );
}
