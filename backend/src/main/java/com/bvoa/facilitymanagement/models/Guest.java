package com.bvoa.facilitymanagement.models;

import jakarta.persistence.*;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import com.fasterxml.jackson.annotation.JsonIgnore;

/**
 * A guest profile starts with only a first and last name. Additional approved
 * profile fields may be completed later; confidential survey data is stored
 * separately and is never part of this entity's API representation.
 */
@Entity
@Table(name = "guests")
public class Guest {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** Backwards-compatible display name, kept in sync with first/last name. */
    @Column(nullable = false)
    private String name;

    @Column(name = "first_name")
    private String firstName;

    @Column(name = "preferred_name")
    private String preferredName;

    @Column(name = "middle_names")
    private String middleNames;

    @Column(name = "last_name")
    private String lastName;

    @Column(name = "middle_name")
    private String middleName;

    @Column(name = "preferred_name")
    private String preferredName;

    private LocalDate dateOfBirth;

    private String gender;

    private Boolean disabilityAffectsMovement = false;

    private String profilePhotoUrl;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "merged_into_guest_id")
    private Guest mergedIntoGuest;

    private OffsetDateTime mergedAt;

    public Long getId() {
        return id;
    }

    public String getName() {
        return name;
    }

    /** Supports old clients while new clients send firstName and lastName. */
    public void setName(String name) {
        String[] nameParts = (name == null ? "" : name.trim()).split("\\s+", 2);
        this.firstName = nameParts.length > 0 ? nameParts[0] : "";
        this.lastName = nameParts.length > 1 ? nameParts[1] : "";
        refreshDisplayName();
    }

    public String getFirstName() {
        return firstName;
    }

    public void setFirstName(String firstName) {
        this.firstName = firstName;
        refreshDisplayName();
    }

    public String getPreferredName() {
        return preferredName;
    }

    public void setPreferredName(String preferredName) {
        this.preferredName = preferredName;
    }

    public String getMiddleNames() {
        return middleNames;
    }

    public void setMiddleNames(String middleNames) {
        this.middleNames = middleNames;
        refreshDisplayName();
    }

    public String getLastName() {
        return lastName;
    }

    public void setLastName(String lastName) {
        this.lastName = lastName;
        refreshDisplayName();
    }

    public String getMiddleName() {
        return middleName;
    }

    public void setMiddleName(String middleName) {
        this.middleName = middleName;
    }

    public String getPreferredName() {
        return preferredName;
    }

    public void setPreferredName(String preferredName) {
        this.preferredName = preferredName;
    }

    public LocalDate getDateOfBirth() {
        return dateOfBirth;
    }

    public void setDateOfBirth(LocalDate dateOfBirth) {
        this.dateOfBirth = dateOfBirth;
    }

    public String getGender() {
        return gender;
    }

    public void setGender(String gender) {
        this.gender = gender;
    }

    public Boolean getDisabilityAffectsMovement() {
        return disabilityAffectsMovement;
    }

    public void setDisabilityAffectsMovement(Boolean disabilityAffectsMovement) {
        this.disabilityAffectsMovement = disabilityAffectsMovement;
    }

    public String getProfilePhotoUrl() {
        return profilePhotoUrl;
    }

    public void setProfilePhotoUrl(String profilePhotoUrl) {
        this.profilePhotoUrl = profilePhotoUrl;
    }

    @JsonIgnore
    public Guest getMergedIntoGuest() {
        return mergedIntoGuest;
    }

    public void mergeInto(Guest targetGuest) {
        this.mergedIntoGuest = targetGuest;
        this.mergedAt = OffsetDateTime.now();
    }

    private void refreshDisplayName() {
        if (firstName != null && lastName != null) {
            this.name = String.join(" ", firstName.trim(), middleNames == null ? "" : middleNames.trim(), lastName.trim())
                .trim()
                .replaceAll("\\s+", " ");
        }
    }
}
