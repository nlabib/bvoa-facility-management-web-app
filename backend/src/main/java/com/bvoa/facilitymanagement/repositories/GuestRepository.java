package com.bvoa.facilitymanagement.repositories;

import com.bvoa.facilitymanagement.models.Guest;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface GuestRepository extends JpaRepository<Guest, Long> {

    /**
     * Each non-empty term must appear in at least one of the guest's names, so
     * staff can find a profile using any combination of up to three names.
     * Callers pass lower-case LIKE patterns and an empty string for unused terms.
     */
    @Query("""
        select guest from Guest guest
        where guest.mergedIntoGuest is null
          and (:term1 = '' or lower(guest.firstName) like :term1 or lower(guest.middleName) like :term1
               or lower(guest.lastName) like :term1 or lower(guest.preferredName) like :term1)
          and (:term2 = '' or lower(guest.firstName) like :term2 or lower(guest.middleName) like :term2
               or lower(guest.lastName) like :term2 or lower(guest.preferredName) like :term2)
          and (:term3 = '' or lower(guest.firstName) like :term3 or lower(guest.middleName) like :term3
               or lower(guest.lastName) like :term3 or lower(guest.preferredName) like :term3)
        """)
    Page<Guest> searchActiveByNameTerms(
        @Param("term1") String term1,
        @Param("term2") String term2,
        @Param("term3") String term3,
        Pageable pageable
    );

    Page<Guest> findByMergedIntoGuestIsNull(Pageable pageable);

    boolean existsByMergedIntoGuestId(Long guestId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select guest from Guest guest where guest.id = :guestId")
    Optional<Guest> findByIdForUpdate(@Param("guestId") Long guestId);

    @Query("""
        select guest from Guest guest
        where guest.id <> :guestId
          and guest.mergedIntoGuest is null
          and lower(guest.firstName) = lower(:firstName)
          and lower(guest.lastName) = lower(:lastName)
          and (:dateOfBirth is null or guest.dateOfBirth = :dateOfBirth)
        order by guest.id
        """)
    List<Guest> findPotentialDuplicates(
        @Param("guestId") Long guestId,
        @Param("firstName") String firstName,
        @Param("lastName") String lastName,
        @Param("dateOfBirth") LocalDate dateOfBirth
    );
}
