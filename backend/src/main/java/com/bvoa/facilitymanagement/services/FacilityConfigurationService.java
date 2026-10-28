package com.bvoa.facilitymanagement.services;

import com.bvoa.facilitymanagement.models.SuspensionRule;
import com.bvoa.facilitymanagement.repositories.SuspensionRuleRepository;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/**
 * Basic facility settings and suspension rules that administrators edit on the
 * Admin page. Rules are replaced as a whole list so their order is preserved.
 */
@Service
public class FacilityConfigurationService {

    private static final Pattern CUTOFF_PATTERN = Pattern.compile("^([01]\\d|2[0-3]):[0-5]\\d$");

    private final JdbcTemplate jdbc;
    private final SuspensionRuleRepository rules;

    public FacilityConfigurationService(JdbcTemplate jdbc, SuspensionRuleRepository rules) {
        this.jdbc = jdbc;
        this.rules = rules;
    }

    public record SuspensionRuleView(String reason, int durationDays) {}

    public record FacilityConfiguration(String name, String address, Integer binCount, String dinnerCutoffTime, List<SuspensionRuleView> suspensionRules) {}

    public FacilityConfiguration getConfiguration(Long facilityId) {
        List<FacilityConfiguration> rows = jdbc.query(
            "SELECT name, address, bin_count, dinner_cutoff_time FROM facility WHERE id = ?",
            (rs, rowNum) -> new FacilityConfiguration(
                rs.getString("name"),
                rs.getString("address"),
                rs.getObject("bin_count", Integer.class),
                rs.getString("dinner_cutoff_time"),
                null
            ),
            facilityId
        );
        if (rows.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Facility not found");
        }
        FacilityConfiguration base = rows.get(0);
        List<SuspensionRuleView> ruleViews = rules.findByFacilityIdOrderBySortOrderAscIdAsc(facilityId)
            .stream()
            .map(r -> new SuspensionRuleView(r.getReason(), r.getDurationDays()))
            .toList();
        return new FacilityConfiguration(base.name(), base.address(), base.binCount(), base.dinnerCutoffTime(), ruleViews);
    }

    @Transactional
    public FacilityConfiguration updateConfiguration(Long facilityId, FacilityConfiguration update) {
        String name = update.name() == null ? "" : update.name().trim();
        if (name.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Facility name is required");
        }

        Integer binCount = update.binCount();
        if (binCount != null && (binCount < 0 || binCount > 1000)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Bin count must be between 0 and 1000");
        }

        String address = update.address() == null ? null : update.address().trim();
        if (address != null && address.isBlank()) {
            address = null;
        }

        String dinnerCutoffTime = update.dinnerCutoffTime() == null ? null : update.dinnerCutoffTime().trim();
        if (dinnerCutoffTime != null && dinnerCutoffTime.isBlank()) {
            dinnerCutoffTime = null;
        }
        if (dinnerCutoffTime != null && !CUTOFF_PATTERN.matcher(dinnerCutoffTime).matches()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Dinner cutoff must use HH:MM");
        }

        List<SuspensionRuleView> ruleViews = update.suspensionRules() == null ? List.of() : update.suspensionRules();
        Set<String> seenReasons = new HashSet<>();
        for (SuspensionRuleView rule : ruleViews) {
            String reason = rule.reason() == null ? "" : rule.reason().trim();
            if (reason.isBlank()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Suspension rule reason is required");
            }
            if (reason.length() > 255) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Suspension rule reason must be at most 255 characters");
            }
            if (rule.durationDays() < 0 || rule.durationDays() > 3650) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Suspension rule duration must be between 0 and 3650 days");
            }
            if (!seenReasons.add(reason.toLowerCase(Locale.ROOT))) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Suspension reasons must be unique");
            }
        }

        int updated = jdbc.update(
            "UPDATE facility SET name = ?, address = ?, bin_count = ?, dinner_cutoff_time = ? WHERE id = ?",
            name, address, binCount, dinnerCutoffTime, facilityId
        );
        if (updated == 0) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Facility not found");
        }

        rules.deleteByFacilityId(facilityId);
        rules.flush();

        List<SuspensionRule> newRules = new ArrayList<>();
        for (int i = 0; i < ruleViews.size(); i++) {
            SuspensionRule rule = new SuspensionRule();
            rule.setFacilityId(facilityId);
            rule.setReason(ruleViews.get(i).reason().trim());
            rule.setDurationDays(ruleViews.get(i).durationDays());
            rule.setSortOrder(i);
            newRules.add(rule);
        }
        rules.saveAll(newRules);

        return getConfiguration(facilityId);
    }
}
