package com.bvoa.facilitymanagement.repositories;

import com.bvoa.facilitymanagement.models.Guest;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface GuestRepository extends JpaRepository<Guest, Long> {

    List<Guest> findByNameContainingIgnoreCase(String name);
}
