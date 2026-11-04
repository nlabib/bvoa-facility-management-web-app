package com.bvoa.management_api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.bvoa.facilitymanagement.services.ReservationService;
import java.sql.Date;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.stream.IntStream;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.server.ResponseStatusException;

/**
 * Exercises PostgreSQL row locking and partial unique indexes with two
 * independent transactions.  It runs in CI only after the Supabase migrations
 * have been applied to the disposable schema-validation database.
 */
@EnabledIfEnvironmentVariable(named = "SCHEMA_VALIDATION_DB_URL", matches = ".+")
@SpringBootTest(properties = {
    "spring.datasource.url=${SCHEMA_VALIDATION_DB_URL}",
    "spring.datasource.username=${SCHEMA_VALIDATION_DB_USERNAME}",
    "spring.datasource.password=${SCHEMA_VALIDATION_DB_PASSWORD}",
    "spring.jpa.hibernate.ddl-auto=validate"
})
class ReservationBinAssignmentConcurrencyIT {

    @Autowired
    private ReservationService reservationService;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private String testId;
    private Long facilityId;
    private Long storageBinId;
    private Long staffId;
    private String staffEmail;
    private List<Long> reservationIds;
    private List<Long> requestIds;

    @BeforeEach
    void setUp() {
        testId = UUID.randomUUID().toString();
        staffEmail = "scrum-140-" + testId + "@example.test";
        facilityId = jdbcTemplate.queryForObject(
            "INSERT INTO facility (name) VALUES (?) RETURNING id", Long.class, "SCRUM-140 " + testId
        );
        storageBinId = jdbcTemplate.queryForObject(
            "INSERT INTO storage_bin (bin_number, facility_id) VALUES (?, ?) RETURNING id",
            Long.class, 1, facilityId
        );
        staffId = jdbcTemplate.queryForObject(
            "INSERT INTO staff_users (email, password_hash) VALUES (?, ?) RETURNING id",
            Long.class, staffEmail, "not-used-by-this-test"
        );

        requestIds = IntStream.rangeClosed(1, 2).mapToObj(number -> jdbcTemplate.queryForObject("""
                INSERT INTO reservation_requests
                    (facility_id, service_date, requested_name, requested_name_normalized,
                     created_by_staff_user_id)
                VALUES (?, ?, ?, ?, ?)
                RETURNING id
                """, Long.class, facilityId, Date.valueOf(LocalDate.now()),
                "SCRUM-140 guest " + number, "scrum-140-guest-" + number, staffId)).toList();
        reservationIds = requestIds.stream().map(requestId -> jdbcTemplate.queryForObject("""
                INSERT INTO reservations (request_id, facility_id, service_date, status)
                VALUES (?, ?, ?, 'CHECKED_IN')
                RETURNING id
                """, Long.class, requestId, facilityId, Date.valueOf(LocalDate.now()))).toList();
    }

    @AfterEach
    void tearDown() {
        if (reservationIds == null) return;
        jdbcTemplate.update("DELETE FROM bin_assignments WHERE reservation_id IN (?, ?)",
            reservationIds.get(0), reservationIds.get(1));
        jdbcTemplate.update("DELETE FROM reservations WHERE id IN (?, ?)",
            reservationIds.get(0), reservationIds.get(1));
        jdbcTemplate.update("DELETE FROM reservation_requests WHERE id IN (?, ?)",
            requestIds.get(0), requestIds.get(1));
        jdbcTemplate.update("DELETE FROM storage_bin WHERE id = ?", storageBinId);
        jdbcTemplate.update("DELETE FROM staff_users WHERE id = ?", staffId);
        jdbcTemplate.update("DELETE FROM facility WHERE id = ?", facilityId);
    }

    @Test
    void concurrentAssignmentsAllowOnlyOneReservationToClaimABin() throws Exception {
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        ExecutorService executor = Executors.newFixedThreadPool(2);
        try {
            List<Future<AttemptResult>> results = reservationIds.stream()
                .map(reservationId -> executor.submit(assignWhenBothRequestsAreReady(reservationId, ready, start)))
                .toList();

            assertTrue(ready.await(5, TimeUnit.SECONDS), "Both requests should be ready");
            start.countDown();

            List<AttemptResult> attempts = results.stream().map(this::getResult).toList();
            assertEquals(1, attempts.stream().filter(AttemptResult::succeeded).count());
            assertEquals(1, attempts.stream().filter(AttemptResult::conflicted).count());
            assertEquals(1, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM bin_assignments WHERE storage_bin_id = ? AND released_at IS NULL",
                Integer.class, storageBinId
            ));
        } finally {
            executor.shutdownNow();
        }
    }

    private Callable<AttemptResult> assignWhenBothRequestsAreReady(
            Long reservationId, CountDownLatch ready, CountDownLatch start) {
        return () -> {
            ready.countDown();
            start.await(5, TimeUnit.SECONDS);
            try {
                reservationService.assignLongestUnusedBin(facilityId, reservationId, staffEmail);
                return AttemptResult.success();
            } catch (ResponseStatusException exception) {
                return AttemptResult.failure(exception.getStatusCode() == HttpStatus.CONFLICT);
            }
        };
    }

    private AttemptResult getResult(Future<AttemptResult> result) {
        try {
            return result.get(10, TimeUnit.SECONDS);
        } catch (Exception exception) {
            throw new AssertionError("Concurrent assignment task did not complete", exception);
        }
    }

    private record AttemptResult(boolean succeeded, boolean conflicted) {
        static AttemptResult success() {
            return new AttemptResult(true, false);
        }

        static AttemptResult failure(boolean conflicted) {
            return new AttemptResult(false, conflicted);
        }
    }
}
