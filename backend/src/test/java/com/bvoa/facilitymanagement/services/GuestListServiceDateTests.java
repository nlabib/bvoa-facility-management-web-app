package com.bvoa.facilitymanagement.services;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.time.Instant;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;

class GuestListServiceDateTests {

    @Test
    void previousDaysListStaysCurrentUntilNoonEastern() {
        // 11:59 AM EST on December 25 (16:59 UTC).
        assertEquals(LocalDate.of(2026, 12, 24),
            ReservationService.currentServiceDate(Instant.parse("2026-12-25T16:59:00Z")));
    }

    @Test
    void newDaysListOpensAtNoonEastern() {
        // 12:00 PM EST on December 25 (17:00 UTC).
        assertEquals(LocalDate.of(2026, 12, 25),
            ReservationService.currentServiceDate(Instant.parse("2026-12-25T17:00:00Z")));
    }

    @Test
    void usesDaylightTimeInSummer() {
        // 12:00 PM EDT on July 4 is 16:00 UTC; 11:59 AM EDT is still July 3's list.
        assertEquals(LocalDate.of(2026, 7, 4),
            ReservationService.currentServiceDate(Instant.parse("2026-07-04T16:00:00Z")));
        assertEquals(LocalDate.of(2026, 7, 3),
            ReservationService.currentServiceDate(Instant.parse("2026-07-04T15:59:00Z")));
    }
}
