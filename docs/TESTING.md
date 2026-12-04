# Testing Strategy and Acceptance Test Template

**Project:** BVoA Facility Management Web App  
**Purpose:** Establish repeatable checks and a simple acceptance checklist for student developers.  
**Scope:** Frontend (React/TypeScript) and backend (Spring Boot/Java).  
**Status:** Living baseline; update results when automated tests or deployed
workflows change.

## 1. Testing strategy

We use a small set of repeatable checks for each feature or pull request:

1. **Static checks and build:** Run the frontend lint and build commands to catch style/type errors and compilation problems.
2. **Automated backend tests:** Run Maven tests to check Java behavior. Record compilation failures separately from failed test assertions.
3. **Manual acceptance tests:** For each Jira feature, verify the required user workflow against its acceptance criteria, including at least one invalid or denied action where relevant.
4. **Regression checks:** Recheck affected existing workflows after changes. Prioritize guest lookup, reservations, activity history, and permissions as these features develop.
5. **Privacy:** Use fictional or sanitized guest records in tests and screenshots; never commit real guest data, secrets, or credentials.

**When to test:** Before requesting review of a pull request, run all applicable automated checks and complete the feature's acceptance checklist. If a check cannot pass because of an existing problem, record the exact failure and notify the team rather than marking it passed.

**Responsibility:** The developer implementing a feature runs and records its checks. A teammate/reviewer confirms the acceptance criteria where practical. Jira issues track blockers and follow-up fixes.

## 2. Commands

Run these from the repository root, unless otherwise stated. Install dependencies before the first frontend check.

| Area | Command | What it checks |
| --- | --- | --- |
| Frontend setup | `cd frontend && npm ci` | Installs locked frontend dependencies (setup, not a test) |
| Frontend lint | `cd frontend && npm run lint` | ESLint code-quality rules |
| Frontend unit tests | `cd frontend && npm test` | Vitest unit tests for date, status and name-formatting helpers |
| Frontend build | `cd frontend && npm run build` | TypeScript compilation and Vite production build |
| Backend tests | `cd backend && ./mvnw test` | Compiles Java and runs Maven-configured tests |
| Database tests | see [Database tests](#database-tests-supabase) | Supabase functions, permissions and security rules on a throwaway PostgreSQL |

**Note:** Execute each command from the repository root, or navigate back to the root between commands. Frontend unit tests cover pure helpers only; there are no component or end-to-end tests yet. Linting and building are useful checks but do not prove feature behavior. CI runs all of these on every pull request (see "Continuous integration" in the README).

## 3. Historical baseline — October 21, 2026

Results below were run locally on macOS from the downloaded repository snapshot, with Java 25.0.2, Node.js 24.22.1, and npm 11.19.1. The backend `pom.xml` targets Java 21. These results are not a claim about the latest remote branch.

| Check | Result | Evidence / follow-up |
| --- | --- | --- |
| `npm ci` | PASS | Installed 208 packages; npm reported 0 vulnerabilities at time of run. An optional `fsevents` install-script warning appeared. |
| `npm run lint` | FAIL | Two `@typescript-eslint/no-explicit-any` errors in `frontend/src/models/Facility.ts`, lines 63 and 64. |
| `npm run build` | PASS | TypeScript/Vite production build completed successfully (111 modules transformed). |
| `./mvnw test` | BLOCKED | Java compilation failed before tests could run: `EntityScan` import/class unresolved in `backend/src/main/java/com/bvoa/management_api/ManagementApiApplication.java`. Investigate Spring Boot 4.1.1 compatibility and dependency configuration with the backend owner. |

**Interpretation:** The test commands were attempted, but the backend test suite did **not** execute. Do not record the backend tests as passing or failing assertions until compilation succeeds. The lint errors are also outstanding. Assign or link Jira follow-up issues as agreed by the team.

## 4. Current automated baseline — October 26, 2026

The backend test configuration now uses an in-memory H2 database in `backend/src/test/resources/application.properties` with Flyway disabled. This permits repeatable Spring/JPA/security integration tests without a developer's local PostgreSQL credentials. CI separately applies Flyway migrations to disposable PostgreSQL and validates the JPA mappings against that schema; the Supabase migration workflow also checks the SQL scripts against PostgreSQL.

| Check | Result | Evidence / coverage |
| --- | --- | --- |
| `cd backend && .\mvnw.cmd test` | PASS | 9 tests passed; 1 PostgreSQL schema-validation test was skipped locally. Coverage includes application context, local-admin initialization, unauthenticated API rejection, authenticated read, facility-bound authorization denial, CSRF rejection/acceptance, and password-login session access. |
| `cd frontend && npm run lint && npm run build` | PASS | ESLint and the TypeScript/Vite production build completed successfully. |

The security tests are in `backend/src/test/java/com/bvoa/management_api/GuestSecurityTests.java`. See [AUTHENTICATION_AND_AUTHORIZATION.md](AUTHENTICATION_AND_AUTHORIZATION.md) for the browser/session contract.

## Database tests (Supabase)

The app runs on Supabase database functions, so the Java backend tests are being ported to SQL (issue #87). Every `supabase/tests/*.sql` file runs in the **Supabase migrations** CI workflow, after `supabase/ci/supabase_api_roles.sql` (Supabase's `anon` and `authenticated` roles) and every migration. Each file runs in one transaction and rolls back its fixtures.

Tests act like a browser request. `test.sign_in('staff@example.org')` switches to the `authenticated` role with that email in the token claims. `test.expect_failure(sql, '403', label)` checks the same HTTP-like status the Java API returned. Helpers are in `supabase/tests/lib/helpers.sql`.

To run them locally against a disposable PostgreSQL (or `npx supabase@2 start` and its database):

```bash
psql "$DB" -v ON_ERROR_STOP=1 -f supabase/ci/supabase_api_roles.sql   # plain PostgreSQL only
for f in $(ls supabase/migrations/*.sql | sort); do psql "$DB" -v ON_ERROR_STOP=1 -q -f "$f"; done
for f in $(ls supabase/tests/*.sql | sort); do psql "$DB" -v ON_ERROR_STOP=1 -f "$f"; done
```

| Java test class | Supabase replacement | Status |
| --- | --- | --- |
| `GuestSecurityTests` | `guest_security.sql` | Ported. `invalidTokenIsRejected` is not portable: Supabase rejects bad tokens before the database. |
| `StaffManagementTests` | `staff_management.sql` | Ported |
| `StorageBinManagementTests` | `storage_bins.sql` | Ported |
| `FacilityScopedAuthorizationContractTests` | `security_baseline.sql` (#116) | Replaced: checks every callable function's permission and the Java endpoint permission codes |
| `GuestSuspensionTests` | `guest_suspensions.sql` | Ported |
| `ActivityHistoryTests` | `activity_history.sql` | Ported |
| `FacilityConfigurationTests` | `facility_configuration.sql` | Ported. Rules may now last up to 100 years, and an unknown facility gets 403 because the permission check runs first. |
| `GuestListServiceDateTests` | `guest_list_service_date.sql` | Ported. Uses `bvoa_service_date_at(timestamp)`. |
| `CoreFlowRegressionTests`, `ReservationStatusTests`, `ReservationBinAssignmentConcurrencyIT` | `reservations_core_flow.sql` | Ported. Check-in is a guest-list status change in the Supabase app. The bin test checks that a second claim is refused (row lock plus unique index), not two live sessions. |
| `FacilityManagementTests` | `rooms.sql` | Room checks ported. Creating a facility is not: there is no create-facility function. |
| `ManagementApiApplicationTests`, `PostgresSchemaValidationTests`, `LocalAdminInitializerTests` | | Not needed without the Java app (Spring context, JPA mapping and the Java-only local admin seeder) |

## 5. Reusable acceptance test checklist

Copy this section into a Jira ticket, pull request, or test record for each feature.

### Feature: [name]
- **Jira issue:** [key/link]
- **Requirement(s):** [e.g., FR-12]
- **Tester / date:** [name / YYYY-MM-DD]
- **Environment:** [local/staging, branch or commit, relevant versions]
- **Preconditions / test data:** [fictional guest, user role, facility, etc.]

| # | Action / scenario | Expected result | Actual result | Status (Pass / Fail / Blocked / Not run) |
| --- | --- | --- | --- | --- |
| 1 | [normal user workflow] | [observable behavior] | [fill in after testing] | Not run |
| 2 | [invalid input or edge case] | [clear validation or safe behavior] | [fill in after testing] | Not run |
| 3 | [permissions or history check, if applicable] | [authorized access only; records preserved] | [fill in after testing] | Not run |

**Automated checks:**
- [ ] Frontend lint — result: [ ]
- [ ] Frontend build — result: [ ]
- [ ] Backend Maven tests — result: [ ]
- [ ] Not applicable checks explained: [ ]

**Acceptance review:**
- [ ] All applicable acceptance criteria have been tested.
- [ ] Expected and actual results are documented.
- [ ] Failures/blockers are linked to Jira issues or noted for the team.
- [ ] No real guest data, secrets, or credentials are included in test artifacts.
- [ ] Reviewer/team agrees the feature is ready, or outstanding work is identified.

**Evidence:** [test output, screenshots with fictional data, PR link]  
**Decision:** [Accepted / Changes needed / Blocked]  
**Notes:** [follow-ups]

## 6. Example acceptance scenarios — activity logging

**Related requirements:** FR-12 (record activity participation), FR-13 (view activity history). FR-14 (admin-configured activity types) should be tested if included in the ticket scope. Confirm the minimum-workflow scope with the Jira owner before treating these as required for the first implementation.

| # | Scenario | Expected result | Status |
| --- | --- | --- | --- |
| 1 | Authorized staff select a fictional guest and record participation in dinner. | Participation is saved for the correct guest, activity, and date/time. | Not run |
| 2 | Staff view the same guest's activity history. | The saved dinner participation appears in that guest's history. | Not run |
| 3 | Staff attempt to save a record without a required guest or activity. | The application rejects the invalid submission with a clear message. | Not run |
| 4 | A user without activity-recording permission attempts to create an entry. | The server denies the action; no record is created. | Not run |
| 5 | Staff record an activity for one guest and inspect another guest's history. | No participation is incorrectly associated with the second guest. | Not run |

These scenarios are an acceptance checklist for the implemented activity
recording feature. They remain **Not run** until a tester records results for a
specific branch and environment.

## 7. Updating this document

Rerun checks on the branch/commit being submitted. Replace or append baseline results with date, environment, command, result, and relevant errors. Keep historical failures visible until resolved and verified. Expand automated test coverage as the application grows.
