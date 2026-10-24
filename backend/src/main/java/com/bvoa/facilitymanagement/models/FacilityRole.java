package com.bvoa.facilitymanagement.models;

/**
 * A staff member's authority within one facility.
 *
 * Roles are intentionally not global: every permission check must also use
 * the facility that owns the resource being accessed.
 */
public enum FacilityRole {
    ADMIN,
    STAFF,
    PROGRAM_MANAGER,
    PARTNER_PROGRAM,
    REPORTER
}
