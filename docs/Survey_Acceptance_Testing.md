# Guest Intake Survey - Acceptance Testing

> Historical test record for the November 19 build, not current stakeholder
> acceptance. The permission behavior has since changed: `SURVEY_READ` permits
> reviewing and correcting answers. See `survey_role_workflow.sql` and the
> pending [workflow acceptance checklist](WORKFLOW_ACCEPTANCE_CHECKLIST.md).

## Feature Information

- **Jira ticket:** Build survey entry screens and validation
- **Acceptance criteria:** Forms validate inputs and submit responses.
- **Branch:** `feature/survey-entry`
- **Testing date:** November 19, 2026
- **Environment:** Local development (React, Vite, Supabase, Docker)
- **Related requirements:** FR-28, FR-29, FR-30, FR-31 (partial coverage)

## Implementation Summary

- Added a guest intake survey form to the Guest Survey tab of the guest profile.
- Organized survey questions into six sections.
- Added validation for numerical inputs, dropdown selections, and empty submissions.
- Integrated survey retrieval and submission with the existing Supabase API.
- Implemented separate survey administration and review permissions.
- Updated survey submission behavior to preserve previously saved responses when submitting partial updates.
- Added automated unit tests for survey input validation.

## Automated Testing

| Check | Result |
|---|---|
| `npm run lint` | Pass |
| `npm test` | Pass - 36 of 36 tests |
| Survey validation unit tests | Pass - 10 of 10 tests (included in total above) |
| `npm run build` | Pass |

The production build completed with a non-blocking chunk-size warning.

## Manual Acceptance Testing

All manual tests were performed using a fictional guest and local development accounts. No actual shelter guest information was used.

| Test category | Passed | Failed |
|---|---:|---:|
| Browser input validation | 6 | 0 |
| Survey submission and persistence | 7 | 0 |
| Administer-only interface access | 11 | 0 |
| Read-only interface access | 9 | 0 |
| Unauthorized interface access | 7 | 0 |
| Unauthorized API access | 5 | 0 |
| Administer-only API access | 6 | 0 |
| Read-only API access | 6 | 0 |
| Total | 57 | 0 |

## Validation and Submission Results

| Scenario | Expected behavior | Result |
|---|---|---|
| Valid survey responses | Responses are saved successfully | Pass |
| Optional unanswered questions | Submission is accepted | Pass |
| Empty submission | Submission is rejected | Pass |
| Negative numerical input | Validation error is displayed | Pass |
| Non-numerical input | Validation error is displayed | Pass |
| Decimal numerical input | Validation error is displayed | Pass |
| Future year | Validation error is displayed | Pass |
| Multiple invalid inputs | Relevant validation errors are displayed | Pass |
| Navigate away and return | Saved responses remain available | Pass |
| Refresh page | Saved responses remain available | Pass |
| Update existing responses | Updated responses are saved | Pass |
| Partial survey update | Unmodified responses are preserved | Pass |
| Submit without changes | Submission is rejected | Pass |

## Permission Testing

| Permissions | Review responses | Submit responses | Result |
|---|---|---|---|
| SURVEY_ADMINISTER and SURVEY_READ | Allowed | Allowed | Pass |
| SURVEY_ADMINISTER only | Denied | Allowed | Pass |
| SURVEY_READ only | Allowed | Denied | Pass |
| Neither survey permission | Denied | Denied | Pass |

All four permission combinations were tested through the application interface.

Restricted permission combinations were also tested by calling the survey API directly through the browser developer console. Unauthorized requests returned a mapped 403 authorization status, and rejected submissions did not modify existing survey responses.

## Additional Regression Checks

A duplicate React component key was identified during browser testing and corrected. Subsequent navigation between guest profile tabs confirmed that the survey rendered only once.

Final lint checks, automated tests, and the production build were rerun after this correction.

## Known Limitations and Follow-up Work

- Survey question wording and answer choices are provisional pending client confirmation of the complete questionnaire.
- Individual survey questions are optional until required-field rules are confirmed.
- Question-specific input validation is currently enforced by the frontend. The database enforces authorization and basic response structure, but does not independently validate every question.
- Survey responses are not yet synchronized with corresponding guest profile fields.
- A separate questionnaire for returning guests has not been implemented.
- Existing survey answers can be updated but cannot currently be cleared through the form.
- Staff with survey administration permission can replace explicitly submitted answers, even without review permission.
- Cross-facility survey isolation has not been explicitly tested as part of this ticket.

## Conclusion

The implemented survey form successfully validates inputs and submits survey responses in the local development environment.

All 36 frontend unit tests and 57 manual checks passed. Survey administration and review permissions were verified through both the application interface and direct API requests for restricted users.

The implemented form meets the ticket's basic acceptance criteria for the provisional questionnaire. Final questionnaire confirmation, outstanding requirements, and team review remain pending.
