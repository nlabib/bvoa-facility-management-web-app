package com.bvoa.facilitymanagement.repositories;

import com.bvoa.facilitymanagement.models.EmergencyContact;
import com.bvoa.facilitymanagement.models.Guest;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface EmergencyContactRepository extends JpaRepository<EmergencyContact, Long> {

    void deleteByGuestId(Long guestId);

    List<EmergencyContact> findByGuestIdOrderByPrimaryDescIdAsc(Long guestId);

    boolean existsByGuestIdAndPrimaryTrue(Long guestId);

    @Modifying
    @Query("update EmergencyContact contact set contact.primary = false where contact.guest.id = :guestId")
    void clearPrimaryContact(@Param("guestId") Long guestId);

    @Modifying
    @Query("update EmergencyContact contact set contact.guest = :targetGuest where contact.guest.id = :sourceGuestId")
    void moveContacts(@Param("sourceGuestId") Long sourceGuestId, @Param("targetGuest") Guest targetGuest);
}
