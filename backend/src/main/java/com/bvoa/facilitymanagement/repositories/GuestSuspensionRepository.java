package com.bvoa.facilitymanagement.repositories;

import com.bvoa.facilitymanagement.models.GuestSuspension;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface GuestSuspensionRepository extends JpaRepository<GuestSuspension, Long> {

    List<GuestSuspension> findByGuestIdAndFacilityIdOrderByStartsOnDescIdDesc(Long guestId, Long facilityId);

    Optional<GuestSuspension> findByIdAndFacilityId(Long id, Long facilityId);

    @Query("select s from GuestSuspension s where s.facilityId = :facilityId and s.guestId in :guestIds and s.liftedAt is null and s.startsOn <= :today and s.returnsOn > :today order by s.returnsOn desc")
    List<GuestSuspension> findActive(@Param("facilityId") Long facilityId, @Param("guestIds") Collection<Long> guestIds, @Param("today") LocalDate today);

    /** A guest cannot be reserved for a date covered by an unlifted suspension. */
    boolean existsByFacilityIdAndGuestIdAndLiftedAtIsNullAndStartsOnLessThanEqualAndReturnsOnGreaterThan(
        Long facilityId, Long guestId, LocalDate serviceDate, LocalDate returnDate);

    @Modifying
    @Query("delete from GuestSuspension s where s.guestId = :guestId")
    void deleteByGuestId(@Param("guestId") Long guestId);

    /** Merging profiles must not let a guest shed a suspension. */
    @Modifying
    @Query("update GuestSuspension s set s.guestId = :targetGuestId where s.guestId = :sourceGuestId")
    void moveSuspensions(@Param("sourceGuestId") Long sourceGuestId, @Param("targetGuestId") Long targetGuestId);
}
