package com.bvoa.facilitymanagement.models;

import jakarta.persistence.*;

/**
 * Stores configurable rules for each facility.
 * Includes activity schedule, no-show rules, dinner cutoff, etc.
 */
@Entity
public class FacilitySettings {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String dinnerCutoffTime; // Admin-editable dinner cutoff

    /**
     * JSONB fields allow flexible storage of:
     * - Shower nights
     * - Laundry nights
     * - Art nights
     * - Movie nights
     */
    @Column(columnDefinition = "jsonb")
    private String activityScheduleJson;

    /**
     * JSONB field for no-show rules:
     * - CIP exempt
     * - Reserved bed rules
     */
    @Column(columnDefinition = "jsonb")
    private String noShowRulesJson;

    @OneToOne
    private Facility facility; // Parent facility

    // getters and setters
}
