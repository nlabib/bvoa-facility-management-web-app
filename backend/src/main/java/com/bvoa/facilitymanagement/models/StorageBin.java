package com.bvoa.facilitymanagement.models;

import jakarta.persistence.*;
import java.time.LocalDate;
import java.util.List;

/**
 * Storage bins are facility resources. Their nightly occupant is recorded in
 * bin_assignments, not on a guest profile, so assignment history is retained.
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
