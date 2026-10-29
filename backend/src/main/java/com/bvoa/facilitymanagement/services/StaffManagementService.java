package com.bvoa.facilitymanagement.services;

import com.bvoa.facilitymanagement.models.StaffUser;
import com.bvoa.facilitymanagement.repositories.StaffUserRepository;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;

@Service
public class StaffManagementService {

    private static final Pattern ROLE_CODE = Pattern.compile("[A-Z][A-Z0-9_]{1,99}");
    private static final int MIN_PASSWORD_LENGTH = 12;

    private final JdbcTemplate jdbc;
    private final NamedParameterJdbcTemplate namedJdbc;
    private final StaffUserRepository staffUsers;
    private final PasswordEncoder passwordEncoder;

    public StaffManagementService(
            JdbcTemplate jdbc,
            StaffUserRepository staffUsers,
            PasswordEncoder passwordEncoder) {
        this.jdbc = jdbc;
        this.namedJdbc = new NamedParameterJdbcTemplate(jdbc);
        this.staffUsers = staffUsers;
        this.passwordEncoder = passwordEncoder;
    }

    public record PermissionView(String code, String description) {}
    public record RoleView(String code, String displayName, String description, List<String> permissions) {}
    public record StaffMemberView(String email, List<String> roles) {}
    public record StaffManagementData(
        List<StaffMemberView> staff,
        List<RoleView> roles,
        List<PermissionView> permissions
    ) {}
    public record CreateStaffRequest(String email, String password, List<String> roleCodes) {}
    public record CreateRoleRequest(
        String code,
        String displayName,
        String description,
        List<String> permissionCodes
    ) {}
    public record UpdateRolePermissionsRequest(List<String> permissionCodes) {}
    public record UpdateRoleDetailsRequest(String displayName, String description) {}
    public record UpdateStaffRolesRequest(List<String> roleCodes) {}
    public record UpdateOwnAccountRequest(String currentPassword, String email, String newPassword) {}

    @Transactional(readOnly = true)
    public StaffManagementData getFacilityStaff(Long facilityId) {
        if (!facilityExists(facilityId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Facility not found");
        }

        Map<String, List<String>> staffRoles = new LinkedHashMap<>();
        jdbc.query("""
                SELECT s.email, r.code AS role_code
                FROM facility_staff_roles fsr
                JOIN staff_users s ON s.id = fsr.staff_user_id
                JOIN roles r ON r.id = fsr.role_id
                WHERE fsr.facility_id = ? AND s.enabled = TRUE
                ORDER BY lower(s.email), r.display_name
                """, resultSet -> {
                    staffRoles.computeIfAbsent(resultSet.getString("email"), email -> new ArrayList<>())
                        .add(resultSet.getString("role_code"));
                },
            facilityId);
        List<StaffMemberView> staff = staffRoles.entrySet().stream()
            .map(entry -> new StaffMemberView(entry.getKey(), List.copyOf(entry.getValue())))
            .toList();

        Map<String, RoleView> roleMap = new LinkedHashMap<>();
        jdbc.query("""
                SELECT r.code, r.display_name, r.description, p.code AS permission_code
                FROM roles r
                LEFT JOIN role_permissions rp ON rp.role_id = r.id
                LEFT JOIN permissions p ON p.id = rp.permission_id
                WHERE r.enabled = TRUE
                ORDER BY r.display_name, p.code
                """, resultSet -> {
            String code = resultSet.getString("code");
            RoleView existing = roleMap.get(code);
            List<String> permissionCodes = existing == null
                ? new ArrayList<>()
                : new ArrayList<>(existing.permissions());
            String permissionCode = resultSet.getString("permission_code");
            if (permissionCode != null) {
                permissionCodes.add(permissionCode);
            }
            roleMap.put(code, new RoleView(
                code,
                resultSet.getString("display_name"),
                resultSet.getString("description"),
                List.copyOf(permissionCodes)));
        });

        List<PermissionView> permissions = jdbc.query("""
                SELECT code, description FROM permissions ORDER BY code
                """, (resultSet, rowNum) -> new PermissionView(
                    resultSet.getString("code"), resultSet.getString("description")));

        return new StaffManagementData(staff, List.copyOf(roleMap.values()), permissions);
    }

    @Transactional
    public StaffMemberView createStaffMember(Long facilityId, CreateStaffRequest request) {
        if (!facilityExists(facilityId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Facility not found");
        }

        String email = normalizeEmail(request.email());
        validatePassword(request.password(), "Password");
        List<String> roleCodes = normalizeRoleCodes(request.roleCodes());
        if (roleCodes.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Select at least one role");
        }

        List<Long> roleIds = new ArrayList<>();
        for (String roleCode : roleCodes) {
            List<Long> foundIds = jdbc.query("""
                    SELECT id FROM roles WHERE code = ? AND enabled = TRUE
                    """, (resultSet, rowNum) -> resultSet.getLong("id"), roleCode);
            if (foundIds.isEmpty()) {
                throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "One or more selected roles are unavailable");
            }
            roleIds.add(foundIds.get(0));
        }
        if (staffUsers.findByEmailIgnoreCase(email).isPresent()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "A staff account with that email already exists");
        }

        StaffUser staffUser = new StaffUser();
        staffUser.setEmail(email);
        staffUser.setPasswordHash(passwordEncoder.encode(request.password()));
        staffUser.setEnabled(true);
        try {
            staffUser = staffUsers.saveAndFlush(staffUser);
        } catch (DuplicateKeyException exception) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "A staff account with that email already exists");
        }
        try {
            for (Long roleId : roleIds) {
                jdbc.update("""
                        INSERT INTO facility_staff_roles (staff_user_id, facility_id, role_id)
                        VALUES (?, ?, ?)
                        """, staffUser.getId(), facilityId, roleId);
            }
        } catch (DuplicateKeyException exception) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "The staff role assignment already exists");
        }
        return new StaffMemberView(staffUser.getEmail(), roleCodes);
    }

    @Transactional
    public RoleView createRole(CreateRoleRequest request) {
        String code = normalizeRoleCode(request.code());
        String displayName = request.displayName() == null ? "" : request.displayName().trim();
        if (displayName.isBlank() || displayName.length() > 100) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST, "Role name is required and must be at most 100 characters");
        }
        String description = request.description() == null || request.description().isBlank()
            ? null : request.description().trim();
        if (description != null && description.length() > 2000) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Role description is too long");
        }
        List<String> permissionCodes = request.permissionCodes() == null
            ? List.of()
            : request.permissionCodes().stream().distinct().sorted().toList();
        if (permissionCodes.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Select at least one permission");
        }
        List<String> availableCodes = namedJdbc.query("""
                SELECT code FROM permissions WHERE code IN (:codes) ORDER BY code
                """, new MapSqlParameterSource("codes", permissionCodes),
            (resultSet, rowNum) -> resultSet.getString("code"));
        if (availableCodes.size() != permissionCodes.size()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "One or more permissions are unavailable");
        }

        try {
            jdbc.update("""
                    INSERT INTO roles (code, display_name, description, enabled)
                    VALUES (?, ?, ?, TRUE)
                    """, code, displayName, description);
        } catch (DuplicateKeyException exception) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "A role with that code already exists");
        }
        Long roleId = jdbc.queryForObject("SELECT id FROM roles WHERE code = ?", Long.class, code);
        for (String permissionCode : permissionCodes) {
            jdbc.update("""
                    INSERT INTO role_permissions (role_id, permission_id)
                    SELECT ?, id FROM permissions WHERE code = ?
                    """, roleId, permissionCode);
        }
        return new RoleView(code, displayName, description, permissionCodes);
    }

    @Transactional
    public RoleView updateRolePermissions(String roleCode, UpdateRolePermissionsRequest request) {
        String code = normalizeRoleCode(roleCode);
        if ("ADMIN".equals(code)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "The ADMIN role permissions cannot be changed");
        }
        List<RoleView> roles = jdbc.query("""
                SELECT code, display_name, description
                FROM roles
                WHERE code = ? AND enabled = TRUE
                """, (resultSet, rowNum) -> new RoleView(
                    resultSet.getString("code"),
                    resultSet.getString("display_name"),
                    resultSet.getString("description"),
                    List.of()), code);
        if (roles.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Role not found");
        }

        List<String> permissionCodes = request.permissionCodes() == null
            ? List.of()
            : request.permissionCodes().stream().distinct().sorted().toList();
        if (!permissionCodes.isEmpty()) {
            List<String> availableCodes = namedJdbc.query("""
                    SELECT code FROM permissions WHERE code IN (:codes) ORDER BY code
                    """, new MapSqlParameterSource("codes", permissionCodes),
                (resultSet, rowNum) -> resultSet.getString("code"));
            if (availableCodes.size() != permissionCodes.size()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "One or more permissions are unavailable");
            }
        }

        Long roleId = jdbc.queryForObject("SELECT id FROM roles WHERE code = ?", Long.class, code);
        jdbc.update("DELETE FROM role_permissions WHERE role_id = ?", roleId);
        for (String permissionCode : permissionCodes) {
            jdbc.update("""
                    INSERT INTO role_permissions (role_id, permission_id)
                    SELECT ?, id FROM permissions WHERE code = ?
                    """, roleId, permissionCode);
        }
        RoleView role = roles.get(0);
        return new RoleView(role.code(), role.displayName(), role.description(), permissionCodes);
    }

    @Transactional
    public RoleView updateRoleDetails(String roleCode, UpdateRoleDetailsRequest request) {
        String code = normalizeRoleCode(roleCode);
        rejectAdminRoleChange(code);
        String displayName = request.displayName() == null ? "" : request.displayName().trim();
        if (displayName.isBlank() || displayName.length() > 100) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST, "Role name is required and must be at most 100 characters");
        }
        String description = request.description() == null || request.description().isBlank()
            ? null : request.description().trim();
        if (description != null && description.length() > 2000) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Role description is too long");
        }
        int updated = jdbc.update("""
                UPDATE roles
                SET display_name = ?, description = ?
                WHERE code = ? AND enabled = TRUE
                """, displayName, description, code);
        if (updated == 0) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Role not found");
        }
        List<String> permissionCodes = jdbc.query("""
                SELECT p.code
                FROM role_permissions rp
                JOIN permissions p ON p.id = rp.permission_id
                JOIN roles r ON r.id = rp.role_id
                WHERE r.code = ?
                ORDER BY p.code
                """, (resultSet, rowNum) -> resultSet.getString("code"), code);
        return new RoleView(code, displayName, description, permissionCodes);
    }

    @Transactional
    public void deleteRole(String roleCode) {
        String code = normalizeRoleCode(roleCode);
        rejectAdminRoleChange(code);
        List<Long> roleIds = jdbc.query("""
                SELECT id FROM roles WHERE code = ? AND enabled = TRUE
                """, (resultSet, rowNum) -> resultSet.getLong("id"), code);
        if (roleIds.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Role not found");
        }
        Long roleId = roleIds.get(0);
        jdbc.update("DELETE FROM facility_staff_roles WHERE role_id = ?", roleId);
        jdbc.update("DELETE FROM role_permissions WHERE role_id = ?", roleId);
        jdbc.update("DELETE FROM roles WHERE id = ?", roleId);
    }

    @Transactional
    public StaffMemberView updateFacilityStaffRoles(
            Long facilityId, String staffEmail, UpdateStaffRolesRequest request) {
        if (!facilityExists(facilityId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Facility not found");
        }
        String email = normalizeEmail(staffEmail);
        List<String> roleCodes = normalizeRoleCodes(request.roleCodes());
        if (roleCodes.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Select at least one role");
        }
        Long staffUserId = findFacilityStaffUserId(facilityId, email);
        List<Long> roleIds = roleCodes.stream().map(roleCode -> jdbc.query("""
                SELECT id FROM roles WHERE code = ? AND enabled = TRUE
                """, (resultSet, rowNum) -> resultSet.getLong("id"), roleCode))
            .map(foundIds -> {
                if (foundIds.isEmpty()) {
                    throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST, "One or more selected roles are unavailable");
                }
                return foundIds.get(0);
            }).toList();

        jdbc.update("""
                DELETE FROM facility_staff_roles
                WHERE staff_user_id = ? AND facility_id = ?
                """, staffUserId, facilityId);
        for (Long roleId : roleIds) {
            jdbc.update("""
                    INSERT INTO facility_staff_roles (staff_user_id, facility_id, role_id)
                    VALUES (?, ?, ?)
                    """, staffUserId, facilityId, roleId);
        }
        return new StaffMemberView(email, roleCodes);
    }

    @Transactional
    public void removeStaffFromFacility(Long facilityId, String staffEmail) {
        if (!facilityExists(facilityId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Facility not found");
        }
        String email = normalizeEmail(staffEmail);
        Long staffUserId = findFacilityStaffUserId(facilityId, email);
        jdbc.update("""
                DELETE FROM facility_staff_permission_overrides
                WHERE staff_user_id = ? AND facility_id = ?
                """, staffUserId, facilityId);
        jdbc.update("""
                DELETE FROM facility_staff_roles
                WHERE staff_user_id = ? AND facility_id = ?
                """, staffUserId, facilityId);
    }

    private Long findFacilityStaffUserId(Long facilityId, String email) {
        List<Long> staffUserIds = jdbc.query("""
                SELECT s.id
                FROM staff_users s
                JOIN facility_staff_roles fsr ON fsr.staff_user_id = s.id
                WHERE lower(s.email) = lower(?) AND s.enabled = TRUE AND fsr.facility_id = ?
                GROUP BY s.id
                """, (resultSet, rowNum) -> resultSet.getLong("id"), email, facilityId);
        if (staffUserIds.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Staff member not found at this facility");
        }
        return staffUserIds.get(0);
    }

    private static void rejectAdminRoleChange(String roleCode) {
        if ("ADMIN".equals(roleCode)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "The ADMIN role cannot be changed or deleted");
        }
    }

    @Transactional
    public String updateOwnAccount(String authenticatedEmail, UpdateOwnAccountRequest request) {
        StaffUser staffUser = staffUsers.findByEmailIgnoreCase(authenticatedEmail)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Staff account not found"));
        if (request.currentPassword() == null
                || !passwordEncoder.matches(request.currentPassword(), staffUser.getPasswordHash())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Current password is incorrect");
        }

        String requestedEmail = request.email() == null ? "" : request.email().trim();
        String email = requestedEmail.equalsIgnoreCase(staffUser.getEmail())
            ? staffUser.getEmail()
            : normalizeEmail(requestedEmail);
        if (!email.equalsIgnoreCase(staffUser.getEmail())
                && staffUsers.findByEmailIgnoreCase(email).isPresent()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "A staff account with that email already exists");
        }
        if (request.newPassword() != null && !request.newPassword().isBlank()) {
            validatePassword(request.newPassword(), "New password");
            staffUser.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        }
        staffUser.setEmail(email);
        try {
            staffUsers.saveAndFlush(staffUser);
        } catch (DuplicateKeyException exception) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "A staff account with that email already exists");
        }
        return email;
    }

    private boolean facilityExists(Long facilityId) {
        return Boolean.TRUE.equals(jdbc.queryForObject(
            "SELECT EXISTS (SELECT 1 FROM facility WHERE id = ?)", Boolean.class, facilityId));
    }

    private static String normalizeEmail(String email) {
        String normalized = email == null ? "" : email.trim().toLowerCase(Locale.ROOT);
        if (normalized.isBlank() || normalized.length() > 320
                || !normalized.matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A valid email address is required");
        }
        return normalized;
    }

    private static void validatePassword(String password, String label) {
        if (password == null || password.length() < MIN_PASSWORD_LENGTH) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST, label + " must be at least " + MIN_PASSWORD_LENGTH + " characters");
        }
        if (password.length() > 72) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, label + " is too long");
        }
    }

    private static List<String> normalizeRoleCodes(List<String> codes) {
        if (codes == null) return List.of();
        return codes.stream().map(StaffManagementService::normalizeRoleCode).distinct().toList();
    }

    private static String normalizeRoleCode(String code) {
        String normalized = code == null ? "" : code.trim().toUpperCase(Locale.ROOT);
        if (!ROLE_CODE.matcher(normalized).matches()) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST, "Role code must use 2-100 uppercase letters, numbers, or underscores");
        }
        return normalized;
    }
}
