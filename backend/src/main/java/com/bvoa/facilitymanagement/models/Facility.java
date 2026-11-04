package com.bvoa.facilitymanagement.models;

import jakarta.persistence.*;
import java.util.List;

/**
 * Facility represents a physical shelter location.
 * This is the top-level entity that contains rooms, bins, and settings.
 */
@Entity
  public class Facility{

    public Facility() {
    }

    public Facility(String name) {
        this.name = name;
    }
    
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id; //Primary Key

    private String name; //Facility name
    private String address; //Physical address

    private String dinnerCutoffTime; //HH:MM, edited on the Admin page
    
    private Boolean roomAssignmentEnabled; //For future development
    private Integer binCount; //Number of storage bins available

    /**
     * List of guest types supported by this facility.
     * Example: ["Emergency", "CIP", "Reserved"]
     */
    @ElementCollection
    private List<String> guestTypesEnabled;

    /**
     * Facility → Rooms (1-to-many)
     * Only used in facilities that assign rooms (gender-based).
     */
    @OneToMany(mappedBy = "facility", cascade = CascadeType.ALL)
    private List<Room> rooms;

     /**
     * Facility → StorageBins (1-to-many)
     * Bins are the actual assigned resource (not beds).
     */
    @OneToMany(mappedBy = "facility", cascade = CascadeType.ALL)
    private List<StorageBin> bins;

     /**
     * Facility → FacilitySettings (1-to-1)
     * Stores configurable rules like activity schedule, no-show rules, etc.
     */
    @OneToOne(mappedBy = "facility", cascade = CascadeType.ALL)
    private FacilitySettings settings;

    public Long getId() {
        return id;
    }

    public void setName(String name) {
        this.name = name;
    }

    public void setAddress(String address) {
        this.address = address;
    }
    
  }








    
