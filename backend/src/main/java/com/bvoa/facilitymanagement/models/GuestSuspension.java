package com.bvoa.facilitymanagement.models;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.time.LocalDate;
import java.time.OffsetDateTime;

/** Bars a guest from a facility from startsOn until returnsOn, the earliest date they may call in or stay again. */
@Entity
@Table(name = "guest_suspensions")
public class GuestSuspension {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "guest_id", nullable = false)
    private Long guestId;

    @Column(name = "facility_id", nullable = false)
    private Long facilityId;

    @Column(nullable = false)
    private String reason;

    @Column(columnDefinition = "TEXT")
    private String notes;

    @Column(name = "starts_on", nullable = false)
    private LocalDate startsOn;

    @Column(name = "returns_on", nullable = false)
    private LocalDate returnsOn;

    @Column(name = "created_by", nullable = false)
    private String createdBy;

    @Column(name = "created_at", nullable = false, updatable = false)
    private OffsetDateTime createdAt;

    @Column(name = "lifted_at")
    private OffsetDateTime liftedAt;

    @Column(name = "lifted_by")
    private String liftedBy;

    @PrePersist
    void setCreatedAt() {
        if (createdAt == null) createdAt = OffsetDateTime.now();
    }

    public Long getId() { return id; }
    public Long getGuestId() { return guestId; }
    public void setGuestId(Long guestId) { this.guestId = guestId; }
    public Long getFacilityId() { return facilityId; }
    public void setFacilityId(Long facilityId) { this.facilityId = facilityId; }
    public String getReason() { return reason; }
    public void setReason(String reason) { this.reason = reason; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    public LocalDate getStartsOn() { return startsOn; }
    public void setStartsOn(LocalDate startsOn) { this.startsOn = startsOn; }
    public LocalDate getReturnsOn() { return returnsOn; }
    public void setReturnsOn(LocalDate returnsOn) { this.returnsOn = returnsOn; }
    public String getCreatedBy() { return createdBy; }
    public void setCreatedBy(String createdBy) { this.createdBy = createdBy; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
    public OffsetDateTime getLiftedAt() { return liftedAt; }
    public void setLiftedAt(OffsetDateTime liftedAt) { this.liftedAt = liftedAt; }
    public String getLiftedBy() { return liftedBy; }
    public void setLiftedBy(String liftedBy) { this.liftedBy = liftedBy; }
}
