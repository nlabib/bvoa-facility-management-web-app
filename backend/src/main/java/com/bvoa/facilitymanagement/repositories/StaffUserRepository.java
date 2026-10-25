package com.bvoa.facilitymanagement.repositories;

import com.bvoa.facilitymanagement.models.StaffUser;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface StaffUserRepository extends JpaRepository<StaffUser, Long> {

    Optional<StaffUser> findByEmailIgnoreCase(String email);
}
