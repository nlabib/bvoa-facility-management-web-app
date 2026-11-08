package com.bvoa.facilitymanagement.services;

import com.bvoa.facilitymanagement.models.Facility;
import com.bvoa.facilitymanagement.repositories.FacilityRepository;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/** Creates facilities and maintains their room-level capacity configuration. */
@Service
public class FacilityManagementService {

    private static final int MAX_ROOM_CAPACITY = 1_000;

    private final FacilityRepository facilities;
    private final JdbcTemplate jdbc;

    public FacilityManagementService(FacilityRepository facilities, JdbcTemplate jdbc) {
        this.facilities = facilities;
        this.jdbc = jdbc;
    }

    public record CreateFacility(String name, String address) {}
    public record RoomConfiguration(String name, String gender, Integer capacity) {}
    public record RoomView(Long id, String name, String gender, int capacity) {}
    public record FacilityView(Long id, String name, String address, int capacity, List<RoomView> rooms) {}

    @Transactional
    public FacilityView createFacility(String administratorEmail, CreateFacility request) {
        String name = requireName(request.name(), "Facility name");
        String address = normalizeOptional(request.address(), 255, "Facility address");

        Facility facility = new Facility(name);
        facility.setAddress(address);
        Facility saved = facilities.saveAndFlush(facility);

        int rolesGranted = jdbc.update("""
                INSERT INTO facility_staff_roles (staff_user_id, facility_id, role_id)
                SELECT staff.id, ?, role.id
                FROM staff_users staff
                JOIN roles role ON role.code = 'ADMIN' AND role.enabled = TRUE
                WHERE lower(staff.email) = lower(?)
                """, saved.getId(), administratorEmail);
        if (rolesGranted != 1) {
            throw new ResponseStatusException(
                HttpStatus.CONFLICT, "Administrator access could not be assigned to the new facility");
        }
        return getFacility(saved.getId());
    }

    @Transactional(readOnly = true)
    public FacilityView getFacility(Long facilityId) {
        List<FacilityView> facilities = jdbc.query("""
                SELECT id, name, address
                FROM facility
                WHERE id = ?
                """, (rs, rowNum) -> new FacilityView(
                    rs.getLong("id"), rs.getString("name"), rs.getString("address"), 0, List.of()), facilityId);
        if (facilities.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Facility not found");
        }
        FacilityView facility = facilities.get(0);
        List<RoomView> rooms = jdbc.query("""
                SELECT id, name, gender, capacity
                FROM room
                WHERE facility_id = ?
                ORDER BY id
                """, (rs, rowNum) -> new RoomView(
                    rs.getLong("id"), rs.getString("name"), rs.getString("gender"), rs.getInt("capacity")), facilityId);
        int capacity = rooms.stream().mapToInt(RoomView::capacity).sum();
        return new FacilityView(facility.id(), facility.name(), facility.address(), capacity, rooms);
    }

    @Transactional
    public RoomView addRoom(Long facilityId, RoomConfiguration request) {
        ensureFacilityExists(facilityId);
        RoomConfiguration room = validateRoom(request, facilityId, null);
        jdbc.update("""
                INSERT INTO room (name, gender, capacity, facility_id)
                VALUES (?, ?, ?, ?)
                """, room.name(), room.gender(), room.capacity(), facilityId);
        return jdbc.queryForObject("""
                SELECT id, name, gender, capacity
                FROM room
                WHERE facility_id = ? AND name = ?
                ORDER BY id DESC
                LIMIT 1
                """, (rs, rowNum) -> new RoomView(
                    rs.getLong("id"), rs.getString("name"), rs.getString("gender"), rs.getInt("capacity")),
            facilityId, room.name());
    }

    @Transactional
    public RoomView updateRoom(Long facilityId, Long roomId, RoomConfiguration request) {
        ensureFacilityExists(facilityId);
        RoomConfiguration room = validateRoom(request, facilityId, roomId);
        int updated = jdbc.update("""
                UPDATE room
                SET name = ?, gender = ?, capacity = ?
                WHERE id = ? AND facility_id = ?
                """, room.name(), room.gender(), room.capacity(), roomId, facilityId);
        if (updated == 0) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Room not found");
        }
        return jdbc.queryForObject("""
                SELECT id, name, gender, capacity
                FROM room
                WHERE id = ? AND facility_id = ?
                """, (rs, rowNum) -> new RoomView(
                    rs.getLong("id"), rs.getString("name"), rs.getString("gender"), rs.getInt("capacity")),
            roomId, facilityId);
    }

    private RoomConfiguration validateRoom(RoomConfiguration request, Long facilityId, Long roomId) {
        String name = requireName(request.name(), "Room name");
        Integer capacity = request.capacity();
        if (capacity == null || capacity < 1 || capacity > MAX_ROOM_CAPACITY) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                "Room capacity must be between 1 and " + MAX_ROOM_CAPACITY);
        }
        String gender = normalizeOptional(request.gender(), 50, "Room gender");
        List<Long> sameNamedRooms = jdbc.query("""
                SELECT id FROM room
                WHERE facility_id = ? AND lower(name) = lower(?)
                """, (rs, rowNum) -> rs.getLong("id"), facilityId, name);
        Set<Long> conflictingRooms = new HashSet<>(sameNamedRooms);
        if (roomId != null) {
            conflictingRooms.remove(roomId);
        }
        if (!conflictingRooms.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Room names must be unique within a facility");
        }
        return new RoomConfiguration(name, gender, capacity);
    }

    private void ensureFacilityExists(Long facilityId) {
        if (!facilities.existsById(facilityId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Facility not found");
        }
    }

    private static String requireName(String value, String label) {
        String normalized = value == null ? "" : value.trim();
        if (normalized.isBlank() || normalized.length() > 255) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                label + " is required and must be at most 255 characters");
        }
        return normalized;
    }

    private static String normalizeOptional(String value, int maxLength, String label) {
        if (value == null || value.trim().isEmpty()) {
            return null;
        }
        String normalized = value.trim();
        if (normalized.length() > maxLength) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, label + " is too long");
        }
        return normalized;
    }
}
