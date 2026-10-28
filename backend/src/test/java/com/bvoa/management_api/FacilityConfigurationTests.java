package com.bvoa.management_api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.bvoa.facilitymanagement.services.FacilityConfigurationService;
import com.bvoa.facilitymanagement.services.FacilityConfigurationService.FacilityConfiguration;
import com.bvoa.facilitymanagement.services.FacilityConfigurationService.SuspensionRuleView;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.server.ResponseStatusException;

@SpringBootTest
class FacilityConfigurationTests {

    private static final long FACILITY_ID = 201L;

    @Autowired
    private FacilityConfigurationService configuration;

    @Autowired
    private JdbcTemplate jdbc;

    @BeforeEach
    void createFacility() {
        jdbc.update("DELETE FROM suspension_rules");
        jdbc.update("MERGE INTO facility (id, name) KEY (id) VALUES (?, 'Config Facility')", FACILITY_ID);
    }

    /** Other test classes reset the facility table. */
    @AfterEach
    void removeRules() {
        jdbc.update("DELETE FROM suspension_rules");
    }

    @Test
    void savesSettingsAndRulesInOrder() {
        FacilityConfiguration saved = configuration.updateConfiguration(FACILITY_ID, new FacilityConfiguration(
            "  Main Shelter ", " ", 24, "18:30",
            List.of(new SuspensionRuleView("Fighting", 30), new SuspensionRuleView(" Curfew violation ", 3))));

        assertEquals("Main Shelter", saved.name());
        assertNull(saved.address());
        assertEquals(24, saved.binCount());
        assertEquals("18:30", saved.dinnerCutoffTime());
        assertEquals(List.of(new SuspensionRuleView("Fighting", 30), new SuspensionRuleView("Curfew violation", 3)),
            configuration.getConfiguration(FACILITY_ID).suspensionRules());
    }

    @Test
    void savingReplacesTheRuleList() {
        configuration.updateConfiguration(FACILITY_ID, new FacilityConfiguration(
            "Main Shelter", null, null, null, List.of(new SuspensionRuleView("Fighting", 30))));
        configuration.updateConfiguration(FACILITY_ID, new FacilityConfiguration(
            "Main Shelter", null, null, null, List.of(new SuspensionRuleView("Theft", 14))));

        assertEquals(List.of(new SuspensionRuleView("Theft", 14)),
            configuration.getConfiguration(FACILITY_ID).suspensionRules());
    }

    @Test
    void rejectsInvalidInput() {
        assertBadRequest(new FacilityConfiguration(" ", null, null, null, List.of()));
        assertBadRequest(new FacilityConfiguration("Shelter", null, -1, null, List.of()));
        assertBadRequest(new FacilityConfiguration("Shelter", null, null, "6pm", List.of()));
        assertBadRequest(new FacilityConfiguration("Shelter", null, null, null, List.of(new SuspensionRuleView("", 3))));
        assertBadRequest(new FacilityConfiguration("Shelter", null, null, null, List.of(new SuspensionRuleView("Theft", 4000))));
        assertBadRequest(new FacilityConfiguration("Shelter", null, null, null,
            List.of(new SuspensionRuleView("Theft", 3), new SuspensionRuleView("theft", 5))));
    }

    @Test
    void unknownFacilityIsNotFound() {
        ResponseStatusException error = assertThrows(ResponseStatusException.class,
            () -> configuration.getConfiguration(-1L));
        assertEquals(HttpStatus.NOT_FOUND, error.getStatusCode());
    }

    private void assertBadRequest(FacilityConfiguration update) {
        ResponseStatusException error = assertThrows(ResponseStatusException.class,
            () -> configuration.updateConfiguration(FACILITY_ID, update));
        assertEquals(HttpStatus.BAD_REQUEST, error.getStatusCode());
    }
}
