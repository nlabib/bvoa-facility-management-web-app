package com.bvoa.management_api;

import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.bvoa.facilitymanagement.models.Guest;
import com.bvoa.facilitymanagement.models.StaffUser;
import com.bvoa.facilitymanagement.repositories.GuestRepository;
import com.bvoa.facilitymanagement.repositories.StaffUserRepository;
import java.time.Instant;
import java.util.stream.Stream;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.jwt.BadJwtException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/*
 * The mocked JwtDecoder gives this class its own application context, so it
 * also gets its own in-memory database instead of recreating the shared one.
 */
@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:bvoa_security;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1")
@AutoConfigureMockMvc
class GuestSecurityTests {

    @Autowired
    private MockMvc mockMvc;

    /** Stands in for Supabase's signing keys so tests can present chosen tokens. */
    @MockitoBean
    private JwtDecoder jwtDecoder;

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
        jdbc.update("DELETE FROM storage_bin");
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
        jdbc.update("INSERT INTO facility (id, name) VALUES (1, 'Facility A')");
        jdbc.update("INSERT INTO facility (id, name) VALUES (2, 'Facility B')");
        for (String permission : new String[] {
            "GUEST_READ", "GUEST_CREATE", "GUEST_UPDATE", "RESERVATION_READ",
            "RESERVATION_UPDATE", "STORAGE_BIN_MANAGE", "ACTIVITY_CREATE",
            "FACILITY_CONFIGURE", "STAFF_ROLE_MANAGE"
        }) {
            jdbc.update("INSERT INTO permissions (code) VALUES (?)", permission);
        }
        grantPermission(staffUser.getId(), 1, "GUEST_READ");
        grantPermission(staffUser.getId(), 1, "GUEST_CREATE");
        grantPermission(staffUser.getId(), 1, "GUEST_UPDATE");
        grantPermission(staffUser.getId(), 1, "RESERVATION_READ");
        grantPermission(staffUser.getId(), 1, "STORAGE_BIN_MANAGE");
        grantPermission(staffUser.getId(), 1, "FACILITY_CONFIGURE");
        grantPermission(staffUser.getId(), 1, "STAFF_ROLE_MANAGE");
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
    void staffWithPermissionCanReadFacilityBGuests() throws Exception {
        StaffUser staffUser = staffUsers.findByEmailIgnoreCase("staff@example.org")
                .orElseThrow();

        jdbc.update("INSERT INTO facility_staff_permission_overrides "
                        + "(staff_user_id, facility_id, permission_id, granted) "
                        + "SELECT ?, 2, id, TRUE FROM permissions WHERE code = 'GUEST_READ'",
                staffUser.getId());

        mockMvc.perform(get("/api/facilities/2/guests")
                        .with(user("staff@example.org").authorities(() -> "AUTHENTICATED_STAFF")))
                .andExpect(status().isOk());
    }

    @Test
    void staffPermissionAtOneFacilityDoesNotAuthorizeAnotherFacility() throws Exception {
        mockMvc.perform(get("/api/facilities/2/guests")
                .with(user("staff@example.org").authorities(() -> "AUTHENTICATED_STAFF")))
            .andExpect(status().isForbidden());
    }

    @ParameterizedTest(name = "{0} rejects a caller with permission only at another facility")
    @MethodSource("facilityScopedRequests")
    void everyPermissionFamilyRejectsCrossFacilityAccess(
            String route, MockHttpServletRequestBuilder request) throws Exception {
        mockMvc.perform(request.with(user("staff@example.org").authorities(() -> "AUTHENTICATED_STAFF")))
            .andExpect(status().isForbidden());
    }

    static Stream<Arguments> facilityScopedRequests() {
        return Stream.of(
            Arguments.of("guests", get("/api/facilities/2/guests")),
            Arguments.of("reservations", get("/api/facilities/2/reservations").param("serviceDate", "2026-11-08")),
            Arguments.of("storage bins", get("/api/facilities/2/storage-bins")),
            Arguments.of("activities", get("/api/facilities/2/activities").param("date", "2026-11-08")),
            Arguments.of("configuration", get("/api/facilities/2/configuration")),
            Arguments.of("staff management", get("/api/facilities/2/staff-management")),
            Arguments.of("suspensions", get("/api/facilities/2/suspension-rules"))
        );
    }

    @Test
    void authorizedFacilityCannotMutateAnotherFacilityStorageBin() throws Exception {
        StaffUser staffUser = staffUsers.findByEmailIgnoreCase("staff@example.org").orElseThrow();
        grantPermission(staffUser.getId(), 2, "STORAGE_BIN_MANAGE");
        jdbc.update("INSERT INTO storage_bin (bin_number, facility_id, linens_fresh) VALUES (7, 1, FALSE)");
        Long storageBinId = jdbc.queryForObject(
            "SELECT id FROM storage_bin WHERE facility_id = 1 AND bin_number = 7", Long.class);

        mockMvc.perform(put("/api/facilities/2/storage-bins/{storageBinId}/clean", storageBinId)
                .with(user("staff@example.org").authorities(() -> "AUTHENTICATED_STAFF")))
            .andExpect(status().isNotFound());
    }


    @Test
    void authenticatedStaffCanCreateGuest() throws Exception {

        mockMvc.perform(post("/api/facilities/1/guests")
                .with(user("staff@example.org").authorities(() -> "AUTHENTICATED_STAFF"))
                .contentType("application/json")
                .content("{\"firstName\":\"Casey\",\"middleNames\":\"Taylor\",\"lastName\":\"Guest\"}"))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.name").value("Casey Taylor Guest"))
            .andExpect(jsonPath("$.lastName").value("Guest"));
    }

    @Test
    void authenticatedStaffCanCreateNameOnlyGuestFromGuestList() throws Exception {

        mockMvc.perform(post("/api/facilities/1/guests")
                .with(user("staff@example.org").authorities(() -> "AUTHENTICATED_STAFF"))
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

        mockMvc.perform(put("/api/facilities/1/guests/{id}", guest.getId())
                .with(user("staff@example.org").authorities(() -> "AUTHENTICATED_STAFF"))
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

        mockMvc.perform(put("/api/facilities/1/guests/{id}", guest.getId())
                .with(user("staff@example.org").authorities(() -> "AUTHENTICATED_STAFF"))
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
    void verifiedSupabaseTokenReachesTheApiAsTheStaffMember() throws Exception {
        givenSupabaseToken("valid-token", "Staff@Example.org");

        mockMvc.perform(get("/api/facilities/1/guests").header("Authorization", "Bearer valid-token"))
            .andExpect(status().isOk());
    }

    @Test
    void firstSignInCreatesAnAccountWithNoAccessUntilApproved() throws Exception {
        givenSupabaseToken("new-user-token", "new.signup@example.org");

        mockMvc.perform(get("/api/auth/me").header("Authorization", "Bearer new-user-token"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.email").value("new.signup@example.org"))
            .andExpect(jsonPath("$.approved").value(false));
        mockMvc.perform(get("/api/facilities/1/guests").header("Authorization", "Bearer new-user-token"))
            .andExpect(status().isForbidden());

        StaffUser created = staffUsers.findByEmailIgnoreCase("new.signup@example.org").orElseThrow();
        assertNull(created.getPasswordHash());
    }

    @Test
    void approvedStaffIsReportedAsApproved() throws Exception {
        givenSupabaseToken("valid-token", "staff@example.org");

        mockMvc.perform(get("/api/auth/me").header("Authorization", "Bearer valid-token"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.approved").value(true));
    }

    @Test
    void disabledStaffAccountIsRejected() throws Exception {
        StaffUser staffUser = staffUsers.findByEmailIgnoreCase("staff@example.org").orElseThrow();
        staffUser.setEnabled(false);
        staffUsers.saveAndFlush(staffUser);
        givenSupabaseToken("valid-token", "staff@example.org");

        mockMvc.perform(get("/api/facilities/1/guests").header("Authorization", "Bearer valid-token"))
            .andExpect(status().isUnauthorized());
    }

    @Test
    void invalidTokenIsRejected() throws Exception {
        when(jwtDecoder.decode("forged")).thenThrow(new BadJwtException("bad signature"));

        mockMvc.perform(get("/api/facilities/1/guests").header("Authorization", "Bearer forged"))
            .andExpect(status().isUnauthorized());
    }

    private void grantPermission(long staffUserId, long facilityId, String permissionCode) {
        jdbc.update("INSERT INTO facility_staff_permission_overrides "
                + "(staff_user_id, facility_id, permission_id, granted) "
                + "SELECT ?, ?, id, TRUE FROM permissions WHERE code = ?",
            staffUserId, facilityId, permissionCode);
    }

    private void givenSupabaseToken(String token, String email) {
        when(jwtDecoder.decode(token)).thenReturn(Jwt.withTokenValue(token)
            .header("alg", "ES256")
            .subject("supabase-user-id")
            .claim("email", email)
            .audience(List.of("authenticated"))
            .issuedAt(Instant.now())
            .expiresAt(Instant.now().plusSeconds(3600))
            .build());
    }
}
