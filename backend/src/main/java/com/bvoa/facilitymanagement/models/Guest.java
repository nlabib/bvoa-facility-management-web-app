package com.bvoa.facilitymanagement.models;

import jakarta.persistence.*;
import jakarta.validation.constraints.NotBlank;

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

    @NotBlank(message = "Guest name is required")
    @Column(nullable = false)
    private String name;

    public Long getId() {
        return id;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }
}
