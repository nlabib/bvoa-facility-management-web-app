package com.bvoa.facilitymanagement.models;

import jakarta.persistence.*;
import java.time.LocalDate;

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

    @ManyToOne
    private Facility facility; // Parent facility

    // getters and setters
}
