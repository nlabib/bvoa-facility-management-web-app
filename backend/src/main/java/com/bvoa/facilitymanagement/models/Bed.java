package com.bvoa.facilitymanagement.models;

import jakarta.persistence.*;

/**
 * Beds exist inside rooms.
 * Beds are NOT assigned in the main facility but may be used in future expansions.
 */
@Entity
public class Bed {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String guestTypeAllowed; // Emergency, CIP, Reserved
    private String reservedCutoffTime; // Reserved bed deadline (e.g., 19:45)
    private Integer bedNumber;

    @ManyToOne
    private Room room; // Parent room

    // getters and setters
}
