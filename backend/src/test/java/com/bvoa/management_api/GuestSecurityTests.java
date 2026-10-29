package com.bvoa.management_api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.cookie;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.bvoa.facilitymanagement.models.Guest;
import com.bvoa.facilitymanagement.models.StaffUser;
import com.bvoa.facilitymanagement.repositories.GuestRepository;
import com.bvoa.facilitymanagement.repositories.StaffUserRepository;
import jakarta.servlet.http.Cookie;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

@SpringBootTest
@AutoConfigureMockMvc
class GuestSecurityTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private StaffUserRepository staffUsers;

    @Autowired
    private GuestRepository guests;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private JdbcTemplate jdbc;

    @BeforeEach
    void createStaffAccount() {
        guests.deleteAll();
        jdbc.update("DELETE FROM facility_staff_permission_overrides");
        jdbc.update("DELETE FROM facility_staff_roles");
        jdbc.update("DELETE FROM role_permissions");
        jdbc.update("DELETE FROM permissions");
        jdbc.update("DELETE FROM roles");
        jdbc.update("DELETE FROM facility");
        staffUsers.deleteAll();

        StaffUser staffUser = new StaffUser();
        staffUser.setEmail("staff@example.org");
        staffUser.setPasswordHash(passwordEncoder.encode("correct-horse-battery-staple"));
        staffUser.setEnabled(true);
        staffUsers.save(staffUser);
        jdbc.update("INSERT INTO facility (id, name) VALUES (1, 'Test Facility')");
        jdbc.update("INSERT INTO permissions (id, code) VALUES (1, 'GUEST_READ')");
        jdbc.update("INSERT INTO permissions (id, code) VALUES (2, 'GUEST_CREATE')");
        jdbc.update("INSERT INTO permissions (id, code) VALUES (3, 'GUEST_UPDATE')");
        jdbc.update("INSERT INTO facility_staff_permission_overrides "
            + "(staff_user_id, facility_id, permission_id, granted) VALUES (?, 1, 1, TRUE)", staffUser.getId());
        jdbc.update("INSERT INTO facility_staff_permission_overrides "
            + "(staff_user_id, facility_id, permission_id, granted) VALUES (?, 1, 2, TRUE)", staffUser.getId());
        jdbc.update("INSERT INTO facility_staff_permission_overrides "
            + "(staff_user_id, facility_id, permission_id, granted) VALUES (?, 1, 3, TRUE)", staffUser.getId());
    }

    @Test
    void unauthenticatedGuestLookupIsRejected() throws Exception {
        mockMvc.perform(get("/api/facilities/1/guests"))
            .andExpect(status().isUnauthorized());
    }

    @Test
    void authenticatedStaffCanReadGuests() throws Exception {
        mockMvc.perform(get("/api/facilities/1/guests")
                .with(user("staff@example.org").authorities(() -> "AUTHENTICATED_STAFF")))
            .andExpect(status().isOk());
    }

    @Test
    void staffPermissionAtOneFacilityDoesNotAuthorizeAnotherFacility() throws Exception {
        mockMvc.perform(get("/api/facilities/2/guests")
                .with(user("staff@example.org").authorities(() -> "AUTHENTICATED_STAFF")))
            .andExpect(status().isForbidden());
    }

    @Test
    void stateChangingRequestWithoutCsrfTokenIsRejected() throws Exception {
        mockMvc.perform(post("/api/facilities/1/guests")
                .with(user("staff@example.org").authorities(() -> "AUTHENTICATED_STAFF"))
                .contentType("application/json")
                .content("{\"firstName\":\"Casey\",\"lastName\":\"Guest\"}"))
            .andExpect(status().isForbidden());
    }

    @Test
    void authenticatedStateChangingRequestWithCsrfTokenIsAccepted() throws Exception {
        Cookie csrfCookie = requestCsrfCookie();

        mockMvc.perform(post("/api/facilities/1/guests")
                .with(user("staff@example.org").authorities(() -> "AUTHENTICATED_STAFF"))
                .cookie(csrfCookie)
                .header("X-XSRF-TOKEN", csrfCookie.getValue())
                .contentType("application/json")
                .content("{\"firstName\":\"Casey\",\"middleNames\":\"Taylor\",\"lastName\":\"Guest\"}"))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.name").value("Casey Taylor Guest"))
            .andExpect(jsonPath("$.lastName").value("Guest"));
    }

    @Test
    void authenticatedStaffCanCreateNameOnlyGuestFromGuestList() throws Exception {
        Cookie csrfCookie = requestCsrfCookie();

        mockMvc.perform(post("/api/facilities/1/guests")
                .with(user("staff@example.org").authorities(() -> "AUTHENTICATED_STAFF"))
                .cookie(csrfCookie)
                .header("X-XSRF-TOKEN", csrfCookie.getValue())
                .contentType("application/json")
                .content("{\"firstName\":\"Alice\",\"lastName\":\"\"}"))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.name").value("Alice"));
    }

    @Test
    void staffCanUpdateProfilesAndSearchByEverySupportedName() throws Exception {
        Guest guest = new Guest();
        guest.setFirstName("Morgan");
        guest.setLastName("Smith");
        guest = guests.save(guest);
        Cookie csrfCookie = requestCsrfCookie();

        mockMvc.perform(put("/api/facilities/1/guests/{id}", guest.getId())
                .with(user("staff@example.org").authorities(() -> "AUTHENTICATED_STAFF"))
                .cookie(csrfCookie)
                .header("X-XSRF-TOKEN", csrfCookie.getValue())
                .contentType("application/json")
                .content("""
                    {"firstName":"Morgan","preferredName":"MJ","middleNames":"Jordan","lastName":"Smith","dateOfBirth":"1990-01-02","gender":"Non-binary","disabilityAffectsMovement":true,"mobilityDisabilityDetails":"Uses a cane","profilePhotoUrl":"https://example.org/morgan.jpg"}
                    """))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.name").value("Morgan Jordan Smith"))
            .andExpect(jsonPath("$.preferredName").value("MJ"))
            .andExpect(jsonPath("$.middleNames").value("Jordan"))
            .andExpect(jsonPath("$.dateOfBirth").value("1990-01-02"))
            .andExpect(jsonPath("$.gender").value("Non-binary"))
            .andExpect(jsonPath("$.disabilityAffectsMovement").value(true))
            .andExpect(jsonPath("$.mobilityDisabilityDetails").value("Uses a cane"))
            .andExpect(jsonPath("$.profilePhotoUrl").value("https://example.org/morgan.jpg"));

        for (String searchableName : new String[] {
            "Morgan", "MJ", "Jordan", "Smith", "Morgan Smith", "MJ Smith",
            "MJ Morgan Jordan Smith", "Smith Jordan Morgan MJ"
        }) {
            mockMvc.perform(get("/api/facilities/1/guests/search").param("name", searchableName)
                    .with(user("staff@example.org").authorities(() -> "AUTHENTICATED_STAFF")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].id").value(guest.getId()));
        }
    }

    @Test
    void staffCanChangeALastNameWhenTheEditPayloadIncludesTheOldDisplayName() throws Exception {
        Guest guest = new Guest();
        guest.setFirstName("Morgan");
        guest.setMiddleNames("Jordan");
        guest.setLastName("Smith");
        guest = guests.save(guest);
        Cookie csrfCookie = requestCsrfCookie();

        mockMvc.perform(put("/api/facilities/1/guests/{id}", guest.getId())
                .with(user("staff@example.org").authorities(() -> "AUTHENTICATED_STAFF"))
                .cookie(csrfCookie)
                .header("X-XSRF-TOKEN", csrfCookie.getValue())
                .contentType("application/json")
                .content("""
                    {"id":%d,"name":"Morgan Jordan Smith","firstName":"Morgan","middleNames":"Jordan","lastName":"Jones","disabilityAffectsMovement":false}
                    """.formatted(guest.getId())))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.lastName").value("Jones"))
            .andExpect(jsonPath("$.name").value("Morgan Jordan Jones"));
    }

    @Test
    void potentialDuplicateLookupWorksWhenDateOfBirthIsMissing() throws Exception {
        Guest original = new Guest();
        original.setFirstName("Casey");
        original.setLastName("Guest");
        guests.save(original);

        Guest duplicate = new Guest();
        duplicate.setFirstName("Casey");
        duplicate.setLastName("Guest");
        duplicate = guests.save(duplicate);

        mockMvc.perform(get("/api/facilities/1/guests/{id}/potential-duplicates", original.getId())
                .with(user("staff@example.org").authorities(() -> "AUTHENTICATED_STAFF")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[0].id").value(duplicate.getId()));
    }

    @Test
    void successfulLoginCreatesASessionThatCanAccessProtectedApi() throws Exception {
        Cookie csrfCookie = requestCsrfCookie();

        MvcResult loginResult = mockMvc.perform(post("/api/auth/login")
                .cookie(csrfCookie)
                .header("X-XSRF-TOKEN", csrfCookie.getValue())
                .param("username", "staff@example.org")
                .param("password", "correct-horse-battery-staple"))
            .andExpect(status().isNoContent())
            .andReturn();

        MockHttpSession session = (MockHttpSession) loginResult.getRequest().getSession(false);
        assertNotNull(session);

        mockMvc.perform(get("/api/facilities/1/guests").session(session))
            .andExpect(status().isOk());
    }

    @Test
    void localAdminCanUpdateOwnAccountWithoutChangingLocalhostEmail() throws Exception {
        StaffUser staffUser = staffUsers.findByEmailIgnoreCase("staff@example.org").orElseThrow();
        staffUser.setEmail("admin@localhost");
        staffUsers.saveAndFlush(staffUser);
        Cookie csrfCookie = requestCsrfCookie();

        mockMvc.perform(put("/api/staff/me")
                .with(user("admin@localhost"))
                .cookie(csrfCookie)
                .header("X-XSRF-TOKEN", csrfCookie.getValue())
                .contentType("application/json")
                .content("""
                    {"currentPassword":"correct-horse-battery-staple","email":"admin@localhost"}
                    """))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.email").value("admin@localhost"))
            .andExpect(jsonPath("$.reauthenticate").value("true"));
    }

    @Test
    void loggedInStaffCanUpdateTheirOwnPasswordWithRefreshedCsrfToken() throws Exception {
        Cookie loginCsrfCookie = requestCsrfCookie();
        MvcResult loginResult = mockMvc.perform(post("/api/auth/login")
                .cookie(loginCsrfCookie)
                .header("X-XSRF-TOKEN", loginCsrfCookie.getValue())
                .param("username", "staff@example.org")
                .param("password", "correct-horse-battery-staple"))
            .andExpect(status().isNoContent())
            .andReturn();
        MockHttpSession session = (MockHttpSession) loginResult.getRequest().getSession(false);
        assertNotNull(session);

        Cookie updateCsrfCookie = requestCsrfCookie(session);
        mockMvc.perform(put("/api/staff/me")
                .session(session)
                .cookie(updateCsrfCookie)
                .header("X-XSRF-TOKEN", updateCsrfCookie.getValue())
                .contentType("application/json")
                .content("""
                    {"currentPassword":"correct-horse-battery-staple","email":"staff@example.org","newPassword":"replacement-password"}
                    """))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.reauthenticate").value("true"));

        assertTrue(passwordEncoder.matches("replacement-password",
            staffUsers.findByEmailIgnoreCase("staff@example.org").orElseThrow().getPasswordHash()));
    }

    private Cookie requestCsrfCookie() throws Exception {
        return requestCsrfCookie(null);
    }

    private Cookie requestCsrfCookie(MockHttpSession session) throws Exception {
        var request = get("/api/auth/csrf");
        if (session != null) {
            request.session(session);
        }
        MvcResult result = mockMvc.perform(request)
            .andExpect(status().isOk())
            .andExpect(cookie().exists("XSRF-TOKEN"))
            .andReturn();

        Cookie csrfCookie = result.getResponse().getCookie("XSRF-TOKEN");
        assertNotNull(csrfCookie);
        Matcher tokenMatcher = Pattern.compile("\"token\":\"([^\"]+)\"")
            .matcher(result.getResponse().getContentAsString());
        assertTrue(tokenMatcher.find());
        assertEquals(csrfCookie.getValue(), tokenMatcher.group(1));
        return csrfCookie;
    }
}
