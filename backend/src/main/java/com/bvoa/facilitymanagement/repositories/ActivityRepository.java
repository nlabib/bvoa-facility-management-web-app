package com.bvoa.facilitymanagement.repositories;

import com.bvoa.facilitymanagement.models.Activity;
import com.bvoa.facilitymanagement.models.Guest;
import java.time.LocalDateTime;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ActivityRepository extends JpaRepository<Activity, Long> {

    void deleteByGuestId(Long guestId);

    List<Activity> findByGuestIdAndFacilityIdOrderByRecordedAtDescIdDesc(Long guestId, Long facilityId);

    List<Activity> findByFacilityIdAndRecordedAtGreaterThanEqualAndRecordedAtLessThanOrderByRecordedAtDescIdDesc(
        Long facilityId, LocalDateTime start, LocalDateTime end);

    @Modifying
    @Query("update Activity activity set activity.guest = :targetGuest where activity.guest.id = :sourceGuestId")
    void moveActivities(@Param("sourceGuestId") Long sourceGuestId, @Param("targetGuest") Guest targetGuest);
}
