package com.bvoa.facilitymanagement.repositories;

import com.bvoa.facilitymanagement.models.Guest;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface GuestRepository extends JpaRepository<Guest, Long>, JpaSpecificationExecutor<Guest> {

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
          and guest.dateOfBirth = :dateOfBirth
        order by guest.id
        """)
    List<Guest> findPotentialDuplicates(
        @Param("guestId") Long guestId,
        @Param("firstName") String firstName,
        @Param("lastName") String lastName,
        @Param("dateOfBirth") LocalDate dateOfBirth
    );

    @Query("""
        select guest from Guest guest
        where guest.id <> :guestId
          and guest.mergedIntoGuest is null
          and lower(guest.firstName) = lower(:firstName)
          and lower(guest.lastName) = lower(:lastName)
        order by guest.id
        """)
    List<Guest> findPotentialDuplicatesByName(
        @Param("guestId") Long guestId,
        @Param("firstName") String firstName,
        @Param("lastName") String lastName
    );
}
