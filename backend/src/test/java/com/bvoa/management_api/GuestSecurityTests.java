package com.bvoa.management_api;

import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.cookie;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.bvoa.facilitymanagement.models.StaffUser;
import com.bvoa.facilitymanagement.repositories.StaffUserRepository;
import jakarta.servlet.http.Cookie;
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
    private PasswordEncoder passwordEncoder;

    @Autowired
    private JdbcTemplate jdbc;

    @BeforeEach
    void createStaffAccount() {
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
        jdbc.update("INSERT INTO facility_staff_permission_overrides "
            + "(staff_user_id, facility_id, permission_id, granted) VALUES (?, 1, 1, TRUE)", staffUser.getId());
        jdbc.update("INSERT INTO facility_staff_permission_overrides "
            + "(staff_user_id, facility_id, permission_id, granted) VALUES (?, 1, 2, TRUE)", staffUser.getId());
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
                .content("{\"firstName\":\"Casey\",\"lastName\":\"Guest\"}"))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.name").value("Casey Guest"));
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

    private Cookie requestCsrfCookie() throws Exception {
        MvcResult result = mockMvc.perform(get("/api/auth/csrf"))
            .andExpect(status().isOk())
            .andExpect(cookie().exists("XSRF-TOKEN"))
            .andReturn();

        Cookie csrfCookie = result.getResponse().getCookie("XSRF-TOKEN");
        assertNotNull(csrfCookie);
        return csrfCookie;
    }
}
