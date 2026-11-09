package com.bvoa.management_api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.bvoa.facilitymanagement.repositories.StaffUserRepository;
import com.bvoa.facilitymanagement.repositories.GuestSuspensionRepository;
import com.bvoa.facilitymanagement.services.ReservationService;
import java.sql.ResultSet;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.ResultSetExtractor;

class ReservationStatusTests {

    private static final long FACILITY_ID = 17L;
    private static final long RESERVATION_ID = 42L;

    private JdbcTemplate jdbc;
    private ReservationService reservationService;

    @BeforeEach
    void setUp() throws Exception {
        jdbc = mock(JdbcTemplate.class);
        reservationService = new ReservationService(jdbc, mock(StaffUserRepository.class),
            mock(GuestSuspensionRepository.class));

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
    void checkedOutIsNotAnOperationalStatus() {
        ResponseStatusException exception = assertThrows(ResponseStatusException.class, () ->
            reservationService.updateOperationalStatus(
                FACILITY_ID, RESERVATION_ID, "CHECKED_OUT", "staff@example.org"));

        assertEquals(400, exception.getStatusCode().value());
    }
}
