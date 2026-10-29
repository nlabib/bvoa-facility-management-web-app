package com.bvoa.management_api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.when;

import com.bvoa.facilitymanagement.repositories.StaffUserRepository;
import com.bvoa.facilitymanagement.services.ReservationService;
import java.sql.ResultSet;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.ResultSetExtractor;

class ReservationCheckoutTests {

    private static final long FACILITY_ID = 17L;
    private static final long RESERVATION_ID = 42L;

    private JdbcTemplate jdbc;
    private ReservationService reservationService;

    @BeforeEach
    void setUp() throws Exception {
        jdbc = mock(JdbcTemplate.class);
        reservationService = new ReservationService(jdbc, mock(StaffUserRepository.class));

        doAnswer(invocation -> {
            ResultSetExtractor<?> extractor = invocation.<ResultSetExtractor<?>>getArgument(1);
            ResultSet resultSet = mock(ResultSet.class);
            when(resultSet.next()).thenReturn(true);
            when(resultSet.getLong("listed_guest_id")).thenReturn(8L);
            when(resultSet.getLong("checked_in_guest_id")).thenReturn(8L);
            when(resultSet.wasNull()).thenReturn(false);
            when(resultSet.getLong("id")).thenReturn(RESERVATION_ID);
            when(resultSet.getLong("request_id")).thenReturn(91L);
            when(resultSet.getString("status")).thenReturn("CHECKED_IN");
            when(resultSet.getString("requested_name")).thenReturn("Test Guest");
            return extractor.extractData(resultSet);
        }).when(jdbc).query(
            anyString(), org.mockito.ArgumentMatchers.<ResultSetExtractor<?>>any(), any(Object[].class));
    }

    @Test
    void checkingOutReleasesTheBinMarksItDirtyAndKeepsCheckInHistory() {
        var result = reservationService.updateOperationalStatus(
            FACILITY_ID, RESERVATION_ID, "CHECKED_OUT", "staff@example.org");

        assertEquals("CHECKED_OUT", result.status());
        ArgumentCaptor<String> statements = ArgumentCaptor.forClass(String.class);
        verify(jdbc, times(4)).update(statements.capture(), any(Object[].class));
        List<String> sql = statements.getAllValues();
        assertTrue(sql.stream().anyMatch(statement ->
            statement.contains("UPDATE storage_bin") && statement.contains("linens_fresh = FALSE")));
        assertTrue(sql.stream().anyMatch(statement ->
            statement.contains("UPDATE bin_assignments") && statement.contains("release_reason = ?")));
        assertTrue(sql.stream().anyMatch(statement ->
            statement.contains("UPDATE reservations SET bin_selection_made_at = NULL")));
        assertTrue(sql.stream().anyMatch(statement ->
            statement.contains("cancelled_or_released_at = CASE")));
        verify(jdbc, times(0)).update(org.mockito.ArgumentMatchers.contains("DELETE FROM check_in_confirmations"),
            any(Object[].class));
    }
}
