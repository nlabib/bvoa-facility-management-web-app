package com.bvoa.facilitymanagement.models;

import jakarta.persistence.*;

/**
 * A minimal guest profile used when assigning a storage bin.
 * Additional profile fields can be added as the guest-management features are built.
 */
@Entity
@Table(name = "guests")
public class Guest {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String name;

    // getters and setters
}
