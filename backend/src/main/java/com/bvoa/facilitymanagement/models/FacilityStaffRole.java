package com.bvoa.facilitymanagement.models;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

/**
 * Grants one role to one staff account at one facility.
 * A separate row is stored for each role so a user may have multiple roles at
 * a facility and different roles at different facilities.
 */
@Entity
@Table(
    name = "facility_staff_roles",
    uniqueConstraints = @UniqueConstraint(
        name = "uq_facility_staff_role",
        columnNames = {"staff_user_id", "facility_id", "role"}
    )
)
public class FacilityStaffRole {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "staff_user_id", nullable = false)
    private StaffUser staffUser;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "facility_id", nullable = false)
    private Facility facility;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 50)
    private FacilityRole role;

    public Long getId() {
        return id;
    }

    public StaffUser getStaffUser() {
        return staffUser;
    }

    public void setStaffUser(StaffUser staffUser) {
        this.staffUser = staffUser;
    }

    public Facility getFacility() {
        return facility;
    }

    public void setFacility(Facility facility) {
        this.facility = facility;
    }

    public FacilityRole getRole() {
        return role;
    }

    public void setRole(FacilityRole role) {
        this.role = role;
    }
}
