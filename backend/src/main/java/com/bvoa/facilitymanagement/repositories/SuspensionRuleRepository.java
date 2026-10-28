package com.bvoa.facilitymanagement.repositories;

import com.bvoa.facilitymanagement.models.SuspensionRule;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface SuspensionRuleRepository extends JpaRepository<SuspensionRule, Long> {

    List<SuspensionRule> findByFacilityIdOrderBySortOrderAscIdAsc(Long facilityId);

    @Modifying
    @Query("delete from SuspensionRule rule where rule.facilityId = :facilityId")
    void deleteByFacilityId(@Param("facilityId") Long facilityId);
}
