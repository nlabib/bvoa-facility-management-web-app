package com.bvoa.facilitymanagement.repositories;

import com.bvoa.facilitymanagement.models.Facility;
import org.springframework.data.jpa.repository.JpaRepository;

public interface FacilityRepository extends JpaRepository<Facility, Long> {
}
