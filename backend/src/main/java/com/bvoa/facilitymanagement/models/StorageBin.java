package com.bvoa.facilitymanagement.models;

import jakarta.persistence.*;
import java.time.LocalDate;
import java.util.List;

/**
 * Storage bins are the REAL assigned resource.
 * Guests get bins, not beds.
 * Bins track linen status and usage history.
 */
@Entity
public class StorageBin {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private LocalDate lastUsedDate; // When the bin was last assigned
    private LocalDate lastWashedDate; // When linens were last washed
    private Boolean linensFresh; // True if linens are clean and unused
    private Integer binNumber;

    @OneToOne
    @JoinColumn(name = "assigned_guest_id", unique = true)
    private Guest assignedGuest;

    @ManyToOne
    private Facility facility; // Parent facility

    @ManyToMany
    @JoinTable(
        name = "storage_bin_tags",
        joinColumns = @JoinColumn(name = "storage_bin_id"),
        inverseJoinColumns = @JoinColumn(name = "tag_id")
    )
    private List<Tag> tags;

    // getters and setters
}
