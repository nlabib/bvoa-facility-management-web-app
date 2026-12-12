# Regression Test Report

**Project:** Better Vision of Athens (BVoA) Facility Management Web App\
**Execution dates:** December 6–7, 2026\
**Jira task:** Run full regression and triage defects\
**Testing branch:** `test/final-regression-and-qa`\
**Final tested revision:** `8bf2f1a`

## 1. Purpose and scope

Regression testing evaluated core shelter workflows, including guest management, reservations, check-in, activities, facility configuration, storage, linens, suspensions, programs, surveys, reporting, and role-based access. Security and accessibility checks were included. This report records execution evidence; it complements `TESTING.md`, `REQUIREMENTS_TRACEABILITY_MATRIX.md`, `WORKFLOW_TRACEABILITY.md`, and `WORKFLOW_ACCEPTANCE_CHECKLIST.md`. See the planned companion reports `DEFECT_TRIAGE.md` and `FINAL_TEST_REPORT.md` for detailed defect disposition and final security/accessibility assessment.

## 2. Environment and methodology

- Local macOS development environment; Node.js v24.22.1, npm 11.19.1; React/TypeScript frontend and local Supabase backend.
- Initial revision `d60a84d` (December 6); updated to `8bf2f1a` (December 7). The testing branch was fast-forwarded to main.
- Browser-based manual testing used fictional guest records and local test accounts, not live shelter data.
- The frontend was configured to use local Supabase at `127.0.0.1:54321`. A database backup was created before applying 30 pending migrations. Migration history subsequently showed all 103 versions applied. Backup restoration was not tested.
- Automated frontend checks were run locally; backend regression, migration, concurrency, and gateway checks were run in GitHub Actions.
- Failed and blocked workflows were selectively retested after the code and database updates. Earlier passing results were carried forward; the entire manual suite was not rerun on a single revision.

## 3. Results summary

| Check | December 6 | December 7 |
|---|---|---|
| `npm ci` | Successful; 0 reported vulnerabilities | Successful; 0 reported vulnerabilities |
| `npm test` | 61/61 tests, 11 files | 91/91 tests, 17 files |
| `npm run lint` | Pass | Pass |
| `npm run build` | Pass | Pass |
| Supabase workflow | Pass (#90) | Pass (#102) |

The increase in test count is not a measurement of code coverage. npm audit results do not establish absence of vulnerabilities. Both builds warned about a JavaScript chunk exceeding 500 kB; no performance failure was measured. The final main JavaScript bundle was 845.61 kB (234.61 kB gzip).

| Planned regression/security cases | Count |
|---|---:|
| Passed | 78 |
| Failed | 4 |
| Inconclusive | 2 |
| Total | 84 |
| Passed / total | 92.9% |

These totals include 83 manually executed cases and one automated suite verification (SEC-07). Ten additional smoke checks passed and are reported separately. Inconclusive cases are not counted as passes.

## 4. Individual test results

The following tables record the latest outcome per planned case. Requirement references identify the relevant area, not proof of complete requirement satisfaction. Pass means the observed scenario met its expected behavior; Fail means the planned expectation was not demonstrated; Inconclusive means the intended authorization policy or evidence was insufficient for a determination.

| ID | Scenario | Result | Notes |
|---|---|---|---|
| REG-01.1 | Create name-only guest | Pass | — |
| REG-01.2 | Search guest | Pass | — |
| REG-01.3 | View profile | Pass | — |
| REG-01.4 | Edit guest information | Pass | — |
| REG-01.5 | Profile persistence | Pass | — |
| REG-02.1 | Upload signed agreement | Pass | Initial missing RPC error; passed after update/migrations. |
| REG-02.2 | Verify signed status | Pass | Initially blocked; passed on retest. |
| REG-02.3 | Retrieve document | Pass | Initially blocked; passed on retest. |
| REG-02.4 | Document persistence | Pass | Initially blocked; passed on retest. |
| REG-03.1 | Record guest call | Pass | — |
| REG-03.2 | Add new caller | Pass | — |
| REG-03.3 | Assign reservation and bin | Pass | Bin assignment verified when checked in; pre-check-in capacity not independently verified. |
| REG-03.4 | Prevent duplicate bin assignments | Pass | — |
| REG-03.5 | Create profile during check-in | Pass | New caller creation demonstrated; separate creation during check-in not independently verified. |
| REG-04.1 | Save reservation notes | Pass | — |
| REG-04.2 | Front entrance check-in | Pass | — |
| REG-04.3 | Storage area check-in | Pass | Bin assignment demonstrated; independent storage confirmation not independently verified. |
| REG-04.4 | Cancel reservation | Pass | — |
| REG-04.5 | Record no-show | Pass | — |
| REG-04.6 | Approved late-arrival exception | Pass | Initially blocked; passed on retest; full exception enforcement not independently established. |
| REG-04.7 | Record early departure | Pass | — |
| REG-04.8 | Verify reservation history | Pass | — |
| REG-05.1 | Record activity attendance | Pass | Initial attendance error; passed after update. |
| REG-05.2 | Verify activity history | Pass | Initially blocked; passed on retest. |
| REG-05.3 | Configure activity/event | Pass | Initial event save error; passed on retest; reusable activity-type configuration not separately established. |
| REG-06.1 | Switch facilities | Pass | — |
| REG-06.2 | View facility configuration | Fail | Rooms and bins configurable; overall reservation capacity not verified. DEF-008. |
| REG-06.3 | Modify facility configuration | Pass | Initial bin count inconsistency; passed on retest. |
| REG-07.1 | Verify storage-bin inventory | Pass | — |
| REG-07.2 | Reassign storage bin | Pass | — |
| REG-07.3 | Verify assignment persistence | Pass | — |
| REG-08.1 | Identify dirty linens | Pass | — |
| REG-08.2 | Generate printable washing list | Pass | — |
| REG-08.3 | Mark individual linens clean | Pass | — |
| REG-08.4 | Mark all available bins clean | Pass | — |
| REG-09.1 | Create suspension | Pass | — |
| REG-09.2 | Verify suspension details and return date | Pass | — |
| REG-09.3 | Prevent ineligible reservation | Pass | — |
| REG-09.4 | Verify eligibility after suspension | Pass | — |
| REG-09.5 | Configure suspension rules | Pass | — |
| REG-10.1 | View shelter programs | Pass | — |
| REG-10.2 | Add program participant | Pass | — |
| REG-10.3 | Verify program reservation benefits | Pass | — |
| REG-10.4 | Program-specific no-show handling | Fail | Ordinary no-show workflow with program indicator; distinct rule enforcement not established. DEF-010. |
| REG-10.5 | Remove program participant | Fail | Enrollment still active on both pages after removal and refresh. DEF-011. |
| REG-10.6 | Configure program space allocation | Pass | Allocation configured before other program checks. |
| REG-11.1 | Complete intake survey | Pass | — |
| REG-11.2 | Review completed survey | Pass | — |
| REG-11.3 | Edit survey response | Pass | — |
| REG-11.4 | Record accessibility needs | Pass | — |
| REG-11.5 | Review survey administration controls | Pass | Controls reviewed; enforcement separately tested. |
| REG-12.1 | Guest stays and occupancy reporting | Pass | — |
| REG-12.2 | Reservation outcome reporting | Pass | — |
| REG-12.3 | Activity reporting | Pass | — |
| REG-12.4 | Date-range filtering | Pass | — |
| REG-12.5 | Facility-specific reporting | Pass | — |
| REG-13.1 | Assign staff roles | Pass | — |
| REG-13.2 | Verify role-based restrictions | Pass | — |
| REG-13.3 | Verify distinct access levels | Pass | — |
| SEC-01 | Unauthenticated access | Pass | — |
| SEC-02 | Invalid authentication credentials | Pass | Invalid password check, not forged-token test. |
| SEC-03 | Facility data isolation | Pass | — |
| SEC-04 | Administrative access restrictions | Pass | — |
| SEC-05 | Survey permissions | Pass | — |
| SEC-06 | Sensitive records and reporting | Inconclusive | Suspension details visible to staff; independent permission not identified. DEF-012. |
| SEC-07 | Direct API authorization | Pass | Automated suite verification; individual assertions not independently reviewed. |
| SEC-08 | Logout and session protection | Pass | — |
| SEC-09 | Privilege escalation prevention | Pass | Manual UI check; not exhaustive backend verification. |
| SEC-10 | Guest document access restrictions | Inconclusive | Document access reported from staff account; intended permissions and download enforcement unresolved. DEF-012. |
| ACC-01 | Keyboard navigation | Pass | — |
| ACC-02 | Visible keyboard focus | Pass | — |
| ACC-03 | Accessible form labels | Pass | — |
| ACC-08 | Staff-assisted intake | Pass | — |
| ACC-09 | Paper agreement workflow | Pass | Initially blocked; passed on retest. |
| ACC-04 | Color contrast | Pass | Informal visual check, not measured contrast ratios. |
| ACC-05 | 200% browser zoom | Pass | — |
| ACC-06 | Edit Reservation dialog accessibility | Fail | No visible keyboard focus; DEF-005. |
| ACC-07 | Validation messages | Pass | Initially blocked; blank guest name validation passed on follow-up. |
| ACC-02.2 | Visible focus in storage/linen workflow | Pass | — |
| ACC-06.2 | Cleaning dialog accessibility | Pass | — |
| ACC-08.2 | Staff-assisted survey completion | Pass | — |
| ACC-07.2 | Survey validation | Pass | Initially failed; empty survey correctly marked incomplete/draft; reclassified as pass. |
| ACC-03.2 | Guest search accessible name | Pass | Meaningful computed accessible name reported. |
| ACC-10 | Overall staff usability | Pass | Informal tester assessment, not a shelter staff usability study. |

## 5. Retesting and defect disposition

The initial 46 manual cases produced 34 passes, six failures and six blocked results. After updating the repository and applying pending migrations, their latest outcomes became 44 passes and two failures. Guest document management, activity attendance, event creation and storage-bin configuration failures were no longer reproducible. The missing guest-document RPC migration strongly explains the initial document error; the exact causes of the other resolved failures were not isolated because code and schema changed together.

An earlier pull-request workflow (#89) failed on a guest merge permission assertion and a duplicate migration version. The final workflow applied migrations and started Supabase successfully. The exact previously failing merge test is not visible in the supplied final log excerpt; its resolution remains provisional.

Outstanding findings:

| ID | Finding | Proposed priority | Disposition |
|---|---|---|---|
| DEF-011 | Program participant removal does not update active enrollment | P2 | Confirmed observed failure |
| DEF-012 | Limited independent permissions for suspension details and private documents | P2 | Privacy policy/design clarification needed; bypass not confirmed |
| DEF-008 | Overall reservation capacity configuration not verified | P2 | Clarify whether capacity is derived from other settings |
| DEF-005 | Missing visible keyboard focus in Edit Reservation dialog | P3 | Confirmed observed failure |
| DEF-010 | Program-specific no-show distinction not verified | P3 | Clarify historical records and rule enforcement |

Priorities are proposed for team review. DEF-013 (document access concern) is consolidated into DEF-012. No confirmed critical authorization bypass was established, but the privacy concern remains unresolved.

## 6. Final smoke testing

On December 7 the tester confirmed the expected branch, revision `8bf2f1a`, and clean working tree. All ten browser smoke checks passed using local fictional data.

| ID | Workflow | Result |
|---|---|---|
| SMK-01 | Authentication | Pass |
| SMK-02 | Guest management | Pass |
| SMK-03 | Reservations | Pass |
| SMK-04 | Check-in and storage-bin assignment | Pass |
| SMK-05 | Guest documents | Pass |
| SMK-06 | Suspension eligibility | Pass |
| SMK-07 | Intake surveys | Pass |
| SMK-08 | Reporting | Pass |
| SMK-09 | Administrative access restriction | Pass |
| SMK-10 | Logout and session protection | Pass |

## 7. Evidence

- [Initial successful main workflow #90 (`d60a84d`)](https://github.com/nlabib/bvoa-facility-management-web-app/actions/runs/47685905447)
- [Earlier failing PR workflow #89](https://github.com/nlabib/bvoa-facility-management-web-app/actions/runs/47680409098)
- [Final main workflow #102 (`8bf2f1a`)](https://github.com/nlabib/bvoa-facility-management-web-app/actions/runs/47834980027) — manually triggered, success, 2m 6s.
- [Final validate job](https://github.com/nlabib/bvoa-facility-management-web-app/actions/runs/47834980027/job/146683389835) — 30s; migrations, SQL regression and concurrent bin assignment passed.
- [Final gateway job](https://github.com/nlabib/bvoa-facility-management-web-app/actions/runs/47834980027/job/146683389297) — 2m 1s; security baseline and Auth/HTTP gateway integration passed.

The supplied final SQL log excerpt names 12 regression files, including facility RPC authorization, staff delegation ACL, survey role workflow, facility reporting, storage capacity and nightly workflows. The full assertion count and exact endpoint coverage were not established. Storage was stopped during gateway testing, so private file download authorization cannot be inferred from that run. CI emitted nonblocking warnings, including deprecated Node.js 20 actions.

## 8. Conclusion and limitations

Essential shelter workflows were operational in the tested local environment, and final automated suites and smoke tests passed. The outstanding program enrollment failure, keyboard focus issue, and capacity, no-show and privacy questions require team review. This report does not constitute unconditional release approval, exhaustive security verification, formal accessibility conformance, load testing, production validation, or proof of complete requirements coverage. Browser end-to-end suite execution was not independently established. Earlier passing manual cases were carried forward; targeted smoke testing does not replace a complete single-revision regression rerun.

Recommended next steps: review the prioritized defects, confirm intended sensitive-record access with BVoA before deployment with real guest data, and retest affected workflows after fixes. Publish this report and its companion defect register with the testing pull request and link them in Jira.
