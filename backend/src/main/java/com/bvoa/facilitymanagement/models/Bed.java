package com.bvoa.facilitymanagement.models;

import jakarta.persistence.*;
import java.util.List;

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
    private Boolean disabilityAccessible;

    @ManyToOne
    private Room room; // Parent room

    @ManyToMany
    @JoinTable(
        name = "bed_tags",
        joinColumns = @JoinColumn(name = "bed_id"),
        inverseJoinColumns = @JoinColumn(name = "tag_id")
    )
    private List<Tag> tags;

    // getters and setters
}
