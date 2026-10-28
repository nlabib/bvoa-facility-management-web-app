package com.bvoa.management_api;

import com.bvoa.facilitymanagement.models.Guest;
import com.bvoa.facilitymanagement.repositories.GuestRepository;
import com.bvoa.facilitymanagement.services.GuestService;
import java.util.List;
import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;

@SpringBootTest
class GuestSearchTests {

    @Autowired
    private GuestService guestService;

    @Autowired
    private GuestRepository guestRepository;

    @Autowired
    private JdbcTemplate jdbc;

    @BeforeEach
    void setUp() {
        jdbc.update("DELETE FROM activities");
        jdbc.update("DELETE FROM guest_emergency_contact");
        guestRepository.deleteAll();

        Guest robert = new Guest();
        robert.setFirstName("Robert");
        robert.setMiddleName("James Allen");
        robert.setLastName("Smith");
        robert.setPreferredName("Bobby");
        guestService.createGuest(robert);

        Guest maria = new Guest();
        maria.setFirstName("Maria");
        maria.setMiddleName(null);
        maria.setLastName("Garcia");
        maria.setPreferredName(null);
        guestService.createGuest(maria);
    }

    @Test
    void preferredNameSearchFindsOnlyRobert() {
        List<Guest> guests = guestService.searchGuests("bobby", 0, 20).getContent();
        List<String> firstNames = guests.stream().map(Guest::getFirstName).toList();
        Assertions.assertEquals(List.of("Robert"), firstNames);
    }

    @Test
    void middleAndLastNameSearchFindsRobert() {
        List<Guest> guests = guestService.searchGuests("james smith", 0, 20).getContent();
        List<String> firstNames = guests.stream().map(Guest::getFirstName).toList();
        Assertions.assertEquals(List.of("Robert"), firstNames);
    }

    @Test
    void threeNameSearchFindsRobert() {
        List<Guest> guests = guestService.searchGuests("Bobby Allen Smith", 0, 20).getContent();
        List<String> firstNames = guests.stream().map(Guest::getFirstName).toList();
        Assertions.assertEquals(List.of("Robert"), firstNames);
    }

    @Test
    void crossGuestNameSearchFindsNobody() {
        List<Guest> guests = guestService.searchGuests("robert garcia", 0, 20).getContent();
        List<String> firstNames = guests.stream().map(Guest::getFirstName).toList();
        Assertions.assertEquals(List.of(), firstNames);
    }

    @Test
    void lastNamePrefixSearchFindsOnlyMaria() {
        List<Guest> guests = guestService.searchGuests("gar", 0, 20).getContent();
        List<String> firstNames = guests.stream().map(Guest::getFirstName).toList();
        Assertions.assertEquals(List.of("Maria"), firstNames);
    }

    @Test
    void percentQueryFindsNobody() {
        List<Guest> guests = guestService.searchGuests("%", 0, 20).getContent();
        List<String> firstNames = guests.stream().map(Guest::getFirstName).toList();
        Assertions.assertEquals(List.of(), firstNames);
    }
}
