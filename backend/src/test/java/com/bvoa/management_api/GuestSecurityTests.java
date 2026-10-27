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

    @BeforeEach
    void createStaffAccount() {
        staffUsers.deleteAll();

        StaffUser staffUser = new StaffUser();
        staffUser.setEmail("staff@example.org");
        staffUser.setPasswordHash(passwordEncoder.encode("correct-horse-battery-staple"));
        staffUser.setEnabled(true);
        staffUsers.save(staffUser);
    }

    @Test
    void unauthenticatedGuestLookupIsRejected() throws Exception {
        mockMvc.perform(get("/api/guests"))
            .andExpect(status().isUnauthorized());
    }

    @Test
    void authenticatedStaffCanReadGuests() throws Exception {
        mockMvc.perform(get("/api/guests")
                .with(user("staff@example.org").authorities(() -> "AUTHENTICATED_STAFF")))
            .andExpect(status().isOk());
    }

    @Test
    void stateChangingRequestWithoutCsrfTokenIsRejected() throws Exception {
        mockMvc.perform(post("/api/guests")
                .with(user("staff@example.org").authorities(() -> "AUTHENTICATED_STAFF"))
                .contentType("application/json")
                .content("{\"firstName\":\"Casey\",\"lastName\":\"Guest\"}"))
            .andExpect(status().isForbidden());
    }

    @Test
    void authenticatedStateChangingRequestWithCsrfTokenIsAccepted() throws Exception {
        Cookie csrfCookie = requestCsrfCookie();

        mockMvc.perform(post("/api/guests")
                .with(user("staff@example.org").authorities(() -> "AUTHENTICATED_STAFF"))
                .cookie(csrfCookie)
                .header("X-XSRF-TOKEN", csrfCookie.getValue())
                .contentType("application/json")
                .content("{\"firstName\":\"Casey\",\"lastName\":\"Guest\"}"))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.name").value("Casey Guest"));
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

        mockMvc.perform(get("/api/guests").session(session))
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
