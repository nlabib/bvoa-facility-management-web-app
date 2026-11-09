package com.bvoa.management_api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.bvoa.facilitymanagement.controllers.FacilityAdminAccessController;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.mvc.method.RequestMappingInfo;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;

/**
 * Policy guard for the facility boundary. New routes below
 * /api/facilities/{facilityId} must authorize against that same route value;
 * a permission at one facility must never authorize a request at another.
 *
 * The sole exception is admin-access: it intentionally reports the caller's
 * two facility-specific capabilities and exposes no facility data or mutation.
 * Runtime rejection is exercised in GuestSecurityTests.
 */
@SpringBootTest
class FacilityScopedAuthorizationContractTests {

    private static final String FACILITY_ROUTE = "/api/facilities/{facilityId}";

    @Autowired
    @Qualifier("requestMappingHandlerMapping")
    private RequestMappingHandlerMapping handlerMappings;

    @Test
    void everyFacilityResourceRouteUsesTheRouteFacilityInItsPermissionCheck() {
        List<Map.Entry<RequestMappingInfo, HandlerMethod>> facilityHandlers = handlerMappings
            .getHandlerMethods()
            .entrySet()
            .stream()
            .filter(entry -> entry.getKey().getPatternValues().stream()
                .anyMatch(pattern -> pattern.contains(FACILITY_ROUTE)))
            .toList();

        List<HandlerMethod> protectedHandlers = facilityHandlers.stream()
            .map(Map.Entry::getValue)
            .filter(handler -> handler.getBeanType() != FacilityAdminAccessController.class)
            .toList();

        // Update this count deliberately when adding a facility resource route.
        assertEquals(43, protectedHandlers.size(), "Unexpected facility API route inventory");

        for (HandlerMethod handler : protectedHandlers) {
            PreAuthorize authorization = handler.getMethodAnnotation(PreAuthorize.class);
            assertNotNull(authorization, () -> handler + " must be facility-authorized");
            assertTrue(
                authorization.value().contains("@facilityPermissionService.hasPermission(authentication, #facilityId,"),
                () -> handler + " must authorize using its route facilityId");
        }

        List<HandlerMethod> adminAccessHandlers = facilityHandlers.stream()
            .map(Map.Entry::getValue)
            .filter(handler -> handler.getBeanType() == FacilityAdminAccessController.class)
            .toList();
        assertEquals(1, adminAccessHandlers.size(), "Only admin-access may report permissions without denying access");
        assertTrue(adminAccessHandlers.getFirst().getMethodAnnotation(PreAuthorize.class) == null);
    }
}
