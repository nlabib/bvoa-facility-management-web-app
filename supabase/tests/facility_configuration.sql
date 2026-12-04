-- Port of backend FacilityConfigurationTests (issue #87): facility settings
-- and suspension rules.
--
-- Differences from the Java tests, both deliberate in later migrations:
--   * Rules may now last up to 36,500 days (100 years) or be indefinite, so the
--     "too long" case uses 36,501 days instead of 4,000.
--   * An unknown facility gets 403, not 404: nobody can hold a permission at a
--     facility that does not exist, and the permission check runs first.

BEGIN;
\ir lib/helpers.sql

INSERT INTO facility (id, name) VALUES (92201, 'Config Facility');
SELECT test.grant_permission('admin@example.org', 92201, 'FACILITY_CONFIGURE');
SELECT test.sign_in('admin@example.org');

-- savesSettingsAndRulesInOrder
DO $$
DECLARE
    v_saved jsonb := test.call($q$SELECT update_facility_configuration(92201, '{
        "name": "  Main Shelter ", "address": " ", "binCount": 24, "dinnerCutoffTime": "18:30",
        "suspensionRules": [{"reason": "Fighting", "durationDays": 30}, {"reason": " Curfew violation ", "durationDays": 3}]
    }')$q$);
    v_rules jsonb := test.call('SELECT get_facility_configuration(92201)') -> 'suspensionRules';
BEGIN
    PERFORM test.assert_equal(v_saved ->> 'name', 'Main Shelter', 'the facility name is trimmed');
    PERFORM test.assert(v_saved ->> 'address' IS NULL, 'a blank address is not saved');
    PERFORM test.assert_equal((v_saved ->> 'binCount')::int, 24, 'the bin count is saved');
    PERFORM test.assert_equal(v_saved ->> 'dinnerCutoffTime', '18:30', 'the dinner cutoff is saved');
    PERFORM test.assert_equal(
        (SELECT jsonb_agg(jsonb_build_array(r ->> 'reason', (r ->> 'durationDays')::int)) FROM jsonb_array_elements(v_rules) AS r),
        '[["Fighting", 30], ["Curfew violation", 3]]'::jsonb, 'suspension rules are saved trimmed and in order');
END $$;

-- savingReplacesTheRuleList
SELECT update_facility_configuration(92201, '{"name": "Main Shelter", "suspensionRules": [{"reason": "Fighting", "durationDays": 30}]}');
SELECT update_facility_configuration(92201, '{"name": "Main Shelter", "suspensionRules": [{"reason": "Theft", "durationDays": 14}]}');
SELECT test.assert_equal(
    (SELECT jsonb_agg(jsonb_build_array(r ->> 'reason', (r ->> 'durationDays')::int))
     FROM jsonb_array_elements(test.call('SELECT get_facility_configuration(92201)') -> 'suspensionRules') AS r),
    '[["Theft", 14]]'::jsonb, 'saving replaces the whole rule list');

-- rejectsInvalidInput
SELECT test.expect_failure(format('SELECT update_facility_configuration(92201, %L)', config), '400', label)
FROM (VALUES
    ('{"name": " "}', 'a blank facility name is rejected'),
    ('{"name": "Shelter", "binCount": -1}', 'a negative bin count is rejected'),
    ('{"name": "Shelter", "dinnerCutoffTime": "6pm"}', 'a dinner cutoff not in HH:MM is rejected'),
    ('{"name": "Shelter", "suspensionRules": [{"reason": "", "durationDays": 3}]}', 'a rule without a reason is rejected'),
    ('{"name": "Shelter", "suspensionRules": [{"reason": "Theft", "durationDays": 36501}]}', 'a rule longer than 100 years is rejected'),
    ('{"name": "Shelter", "suspensionRules": [{"reason": "Theft", "durationDays": 3}, {"reason": "theft", "durationDays": 5}]}',
     'duplicate rule reasons are rejected, ignoring case')
) AS cases(config, label);

-- unknownFacilityIsNotFound
SELECT test.expect_failure('SELECT get_facility_configuration(-1)', '403', 'an unknown facility is refused');
SELECT test.sign_out();

ROLLBACK;
