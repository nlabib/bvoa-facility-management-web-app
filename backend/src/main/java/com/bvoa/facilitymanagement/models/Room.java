package com.bvoa.facilitymanagement.models;

import jakarta.persistence.*;
import java.util.List;

/**
 * Rooms exist only in facilities that assign rooms (not beds).
 * Rooms may be gender-specific and contain multiple beds.
 */
@Entity
public class Room {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String name; // Room name or number
    private String gender; // Optional: Male, Female, Non-Binary
    private Integer capacity; // Number of beds in the room

    @ManyToOne
    private Facility facility; // Parent facility

    /**
     * Room → Beds (1-to-many)
     * Beds exist but are NOT assigned in the main facility.
     */
    @OneToMany(mappedBy = "room", cascade = CascadeType.ALL)
    private List<Bed> beds;

    // getters and setters
}
