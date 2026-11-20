# End-to-End Test Results

## 1. Overview

| Item | Details |
| --- | --- |
| Project | BVoA Facility Management Web Application |
| Jira Ticket | SCRUM-165 |
| Task | Run end-to-end tests across major workflows |
| Testing Date | November 20, 2026 |
| Testing Branch | `test/end-to-end-workflows` |
| Local Testing Commit | `8a12d57` |
| CI Verification Commit | `0c24b4f` |

### Objective

Verify that the application's major workflows function as expected and that data integrity, role-based permissions, and facility-scoped access are maintained.

### Acceptance Criteria

Guest, reservation, activity, storage, and permissions tests pass.

## 2. Testing Environment

Local testing was conducted using the following tools and technologies:

- macOS
- Google Chrome
- Docker Desktop
- Supabase local development environment
- React and Vite
- Java 25.0.2
- Maven Wrapper
- Node.js 24.22.1
- npm 11.19.1

Automated testing was also verified through GitHub Actions using Java 21 and PostgreSQL 16.

All manual testing was conducted using fictional guest information in the local development environment.

## 3. Automated Testing

Existing backend and frontend test suites were executed to identify regressions and verify application functionality.

### 3.1 Backend Testing

Command:

`./mvnw clean verify`

| Metric | Result |
| --- | ---: |
| Tests reported | 61 |
| Passed | 60 |
| Failed | 0 |
| Errors | 0 |
| Skipped | 1 |

The PostgreSQL schema validation test was skipped locally because the required database environment variables were not configured. This test was subsequently verified through GitHub Actions.

### 3.2 Frontend Testing

| Command | Result |
| --- | --- |
| `npm ci` | Successful |
| `npm test` | 36 tests passed across 6 test files |
| `npm run lint` | Passed |
| `npm run build` | Passed |

### 3.3 Continuous Integration Verification

GitHub Actions CI workflow #183 was reviewed following the merge of pull request #97 into `main`.

| Verification | Result |
| --- | --- |
| Backend automated tests | 60 passed |
| PostgreSQL schema validation | 1 passed |
| Frontend automated tests | 36 passed |
| Flyway database migrations | 79 successfully applied |
| Backend build | Successful |
| Frontend job | Successful |

A total of 97 distinct automated tests passed across the CI testing steps, with no failures or errors. The schema validation test was executed separately from the standard backend test suite.

CI evidence:

https://github.com/nlabib/bvoa-facility-management-web-app/actions/runs/44797471905

## 4. Manual End-to-End Testing

Manual browser testing was performed to verify major workflows from the perspective of administrators and restricted staff members.

### 4.1 Guest Management

| Test ID | Test Procedure | Expected Result | Status |
| --- | --- | --- | --- |
| G-01 | Create a fictional guest profile. | Guest is successfully created and the profile is accessible. | PASS |
| G-02 | Search for an existing guest by name. | The correct guest appears and their profile can be opened. | PASS |
| G-03 | Edit guest information and refresh the profile. | Updated information is saved and persists. | PASS |

### 4.2 Reservation Management

| Test ID | Test Procedure | Expected Result | Status |
| --- | --- | --- | --- |
| R-01 | Add an existing guest to the Guest List. | Reservation is created and persists after refreshing. | PASS |
| R-02 | Complete the front entrance check-in. | Check-in status is updated and retained. | PASS |
| R-03 | Complete storage-area check-in and assign a storage bin. | Storage assignment and check-in information are retained. | PASS |
| R-04 | Create and cancel a separate reservation. | Cancellation persists without deleting the guest profile. | PASS |

### 4.3 Activity Management

| Test ID | Test Procedure | Expected Result | Status |
| --- | --- | --- | --- |
| A-01 | Record guest attendance for an activity. | Attendance is successfully recorded and persists after refreshing. | PASS |
| A-02 | Review the guest's activity history. | The corresponding activity and attendance date are displayed. | PASS |

### 4.4 Storage Management

| Test ID | Test Procedure | Expected Result | Status |
| --- | --- | --- | --- |
| S-01 | Assign an available storage bin to a guest. | The bin is associated with the correct guest. | PASS |
| S-02 | Attempt to assign an occupied bin to another guest. | Duplicate occupancy is prevented and the original assignment remains intact. | PASS |
| S-03 | Reassign a guest, clean the released bin, and refresh the page. | The previous bin becomes available for cleaning and its clean status persists. | PASS |

### 4.5 Permissions and Facility Isolation

| Test ID | Test Procedure | Expected Result | Status |
| --- | --- | --- | --- |
| P-01 | Access guest profiles and saved survey responses using a staff account with read permissions. | Authorized information is accessible. | PASS |
| P-02 | Attempt operations outside the restricted staff account's permissions. | Unauthorized operations are prevented. | PASS |
| P-03 | Verify facility-scoped access using two facilities. | Facility reservations remain isolated and unauthorized facility access is prevented. | PASS |

## 5. Additional Permissions Verification

A restricted staff account was tested using a role with guest and survey read permissions.

| Operation | Expected Result | Actual Result |
| --- | --- | --- |
| View guest profiles | Allowed | Passed |
| View saved survey responses | Allowed | Passed |
| Create guests | Restricted | Passed |
| Edit guest profiles | Restricted | Passed |
| Modify survey responses | Restricted | Passed |
| View facility reservations | Restricted | Passed |
| Record activity attendance | Restricted | Passed |
| Manage storage | Restricted | Passed |
| Access administrative functions | Restricted | Passed |

An unauthorized request to retrieve guest information from a facility outside the staff member's assigned facility returned HTTP 403 Forbidden.

### Facility Isolation

Two facilities were configured in the local development database:

- Facility 1: Local Development Facility
- Facility 2: E2E Test Facility

| Verification | Status |
| --- | --- |
| Administrator can select both facilities. | PASS |
| Second facility's Guest List loads successfully. | PASS |
| Reservations from Facility 1 do not appear at Facility 2. | PASS |
| Original reservations remain intact at Facility 1. | PASS |
| Restricted staff can access their assigned facility. | PASS |
| Restricted staff cannot select the unauthorized facility. | PASS |

## 6. Issues and Observations

### 6.1 Missing Local Database Migrations

**Issue:** Guest stay history initially failed to load.

**Cause:** The local Supabase database was missing ten migrations included in the repository.

**Resolution:** Missing migrations were applied using:

`npx supabase@2 migration up --local --include-all`

Guest stay history subsequently became accessible.

**Status:** Resolved.

### 6.2 Restricted Guest List Error Message

**Issue:** Restricted staff members attempting to access the Guest List receive the message "Could not load the guest list."

**Finding:** Unauthorized reservation requests return HTTP 403 Forbidden. Access restrictions function as expected, but the displayed message does not clearly communicate insufficient permissions.

**Recommendation:** Improve the error message or prevent navigation to inaccessible functionality.

**Status:** Non-blocking usability observation.

### 6.3 Previously Entered Survey Responses

**Issue:** Previously entered survey responses for an existing test guest were not displayed.

**Finding:** The original cause was not established. Subsequent testing confirmed that newly entered survey responses could be saved, retrieved, and viewed by authorized staff.

**Recommendation:** Investigate historical survey response retrieval if the issue recurs.

**Status:** Unresolved historical-data observation; current survey workflow passed.

### 6.4 Automated Testing and Build Warnings

Dependency vulnerability notices, deprecated APIs, GitHub Actions deprecation warnings, and a frontend bundle-size warning were encountered during testing.

These warnings did not prevent successful test execution or application builds. Dependency vulnerabilities should be reviewed separately.

### 6.5 Intermittent Administrator Guest List Error

**Issue:** The Guest List temporarily failed to load while signed in as an administrator.

**Finding:** Functionality was subsequently restored, and reservation workflow testing passed. The underlying cause was not conclusively established.

**Status:** Not reproduced during final testing. Monitor for recurrence.

## 7. Testing Limitations

- Manual end-to-end testing was performed through the browser rather than an automated browser testing framework.
- `ReservationBinAssignmentConcurrencyIT` was not executed during the reviewed automated test runs. Sequential duplicate bin assignment prevention was verified manually, but simultaneous assignment requests were not tested.
- Manual testing was performed against commit `8a12d57`. Additional changes were merged into `main` during testing.
- The newer commit, `0c24b4f`, passed GitHub Actions CI. Full manual regression testing of those newer changes was not performed.
- Testing focused on the major workflows specified in SCRUM-165 rather than every application requirement or edge case.

## 8. Acceptance Criteria Verification

| Required Workflow | Result |
| --- | --- |
| Guest management | PASS |
| Reservation management | PASS |
| Activity management | PASS |
| Storage management | PASS |
| Permissions and facility isolation | PASS |

## 9. Final Results

| Verification | Result |
| --- | --- |
| Local automated tests | 96 passed, 1 skipped |
| Automated tests verified through CI | 97 passed |
| Manual end-to-end test cases | 15 of 15 passed |
| Automated test failures | 0 |
| Manual test case failures | 0 |
| PostgreSQL migrations | 79 successfully applied |
| Frontend lint | Passed |
| Frontend build | Passed |
| GitHub Actions CI | Passed |

## 10. Conclusion

All five major workflow categories specified in SCRUM-165 were successfully tested. Guest management, reservations, activity attendance, storage management, and role-based permissions operated as expected within the tested scenarios.

Facility isolation was verified using two separate facilities, and unauthorized facility access was prevented.

All 15 planned manual end-to-end test cases passed. Automated testing was also successful locally and through GitHub Actions, including PostgreSQL schema validation.

Based on the completed testing and the documented limitations, the acceptance criteria for SCRUM-165 have been satisfied for the tested version of the application. Outstanding observations are documented for future investigation and maintenance.