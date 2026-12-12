# Final Security, Accessibility and Regression Test Report

**Project:** Better Vision of Athens (BVoA) Facility Management Web App\
**Execution dates:** December 6–7, 2026\
**Jira task:** Execute final security accessibility and regression tests\
**Acceptance criteria:** Results and unresolved issues documented\
**Testing branch:** `test/final-regression-and-qa`\
**Final tested revision:** `8bf2f1a`

## 1. Executive summary

The final automated frontend checks, Supabase regression and gateway suites, and all ten browser smoke tests passed. Core shelter operations were functional in the tested local environment. Two confirmed observed failures and three outstanding clarification items remain, including a sensitive-record permission design concern. No critical authorization bypass was established; this is not proof that one cannot exist.

| Area | Result |
|---|---|
| Planned regression, security and accessibility cases | 78 passed, 4 failed, 2 inconclusive (84 total) |
| Frontend unit tests | 91/91 passed across 17 files |
| ESLint and production build | Passed |
| Supabase migrations, regression and concurrency | Passed in CI #102 |
| Authentication and HTTP gateway integration | Passed in CI #102 |
| Final browser smoke tests | 10/10 passed |

The cumulative planned-case pass rate is 92.9% (78/84). This includes 83 manually executed cases and one automated suite verification (SEC-07); the smoke tests and individual automated assertions are not added to this denominator. Earlier passing manual results were carried forward, so this is not a complete single-revision regression run.

Detailed execution results are in [REGRESSION_TEST_REPORT.md](REGRESSION_TEST_REPORT.md). Defect reproduction steps, historical findings and proposed priorities are in [DEFECT_TRIAGE.md](DEFECT_TRIAGE.md).

## 2. Environment and approach

Testing used the React/TypeScript frontend, local Supabase and fictional guest records and test accounts on macOS. Node.js v24.22.1 and npm 11.19.1 were used. Initial revision `d60a84d` was updated to `8bf2f1a` on December 7. A local database backup was created and 30 pending migrations were applied; migration history then showed all 103 versions applied. Backup restoration was not tested. No live shelter data was used for manual testing.

The approach combined automated frontend tests, lint/build checks, CI database and gateway tests, browser workflow checks, role-based access scenarios, informal accessibility checks, targeted retesting and final smoke testing. The final CI run and smoke test environment matched revision `8bf2f1a`. No application fixes are claimed as part of this testing task.

## 3. Security assessment

| ID | Check | Final result | Evidence or limitation |
|---|---|---|---|
| SEC-01 | Unauthenticated access | Pass | Protected pages required sign-in in tested scenarios. |
| SEC-02 | Invalid authentication credentials | Pass | Incorrect password rejected; not a forged-token test. |
| SEC-03 | Facility data isolation | Pass | Tested facility-scoped access scenario passed. |
| SEC-04 | Administrative access restrictions | Pass | Restricted staff direct navigation denied. |
| SEC-05 | Survey permissions | Pass | Tested survey response access restrictions passed. |
| SEC-06 | Sensitive records and reporting | Inconclusive | Staff could view suspension details through copied URL; intended permissions unresolved. |
| SEC-07 | Direct API authorization | Pass (automated suite) | Relevant SQL and gateway suites passed; individual assertions not independently reviewed. |
| SEC-08 | Logout and session protection | Pass | Tested protected-page navigation after logout. |
| SEC-09 | Privilege escalation prevention | Pass | Manual interface check; not exhaustive backend verification. |
| SEC-10 | Guest document access restrictions | Inconclusive | Staff document access reported; effective permissions and exact file retrieval behavior unresolved. |

Eight of ten security cases passed under their stated scope; two remain inconclusive. SEC-06 and SEC-10 were initially recorded as failures and reclassified because the intended authorization policy and effective account permissions were not established. The original observations are preserved in the defect register.

### Sensitive-record access (DEF-012)

Administrators can create roles and assign predefined permissions, but independent viewing permissions for suspension details and private guest documents were not identified in the interface. Staff could access suspension details and reportedly access documents through URLs copied from an administrator session. This may reflect the intended scope of general guest access rather than a bypass. The current evidence does not establish that the account lacked the required effective permission or that private file downloads were accessible without authorization.

Confirm BVoA's intended access policy, then verify backend denial for accounts lacking the relevant permissions, including private document retrieval. If ordinary guest access must be separated from sensitive-record access, implement and enforce more granular permissions. The inability to create arbitrary permission names in the UI is not itself a confirmed defect. DEF-013 is consolidated into DEF-012. Proposed priority is P2 pending clarification; escalate if a serious authorization bypass is confirmed. Resolve this privacy question before deployment with real guest data.

### Automated security evidence

The final CI validation and gateway jobs passed. The supplied regression excerpt includes `facility_rpc_authorization.sql`, `staff_delegation_acl.sql`, `default_roles_and_permissions.sql` and `survey_role_workflow.sql`. Gateway output includes `Supabase security baseline holds` and `Supabase Auth and HTTP gateway integration passed`. This supports successful execution of the relevant suites, not exhaustive endpoint coverage. Storage was stopped during the gateway run; private file download authorization was not independently established by that run. No penetration test or comprehensive token/session attack assessment was performed.

## 4. Accessibility and usability assessment

| ID | Check | Result |
|---|---|---|
| ACC-01 | Keyboard navigation | Pass |
| ACC-02 | Visible keyboard focus | Pass |
| ACC-03 | Accessible form labels | Pass |
| ACC-08 | Staff-assisted intake | Pass |
| ACC-09 | Paper agreement workflow | Pass |
| ACC-04 | Color contrast (informal visual check) | Pass |
| ACC-05 | 200% browser zoom | Pass |
| ACC-06 | Edit Reservation dialog accessibility | Fail |
| ACC-07 | Validation messages | Pass |
| ACC-02.2 | Visible focus in storage/linen workflow | Pass |
| ACC-06.2 | Cleaning dialog accessibility | Pass |
| ACC-08.2 | Staff-assisted survey completion | Pass |
| ACC-07.2 | Survey validation | Pass |
| ACC-03.2 | Guest search accessible name | Pass |
| ACC-10 | Overall staff usability | Pass |

Fourteen of fifteen accessibility/usability cases passed. The Edit Reservation dialog lacked visible keyboard focus (DEF-005, proposed P3). Review focus styling and retest keyboard navigation in the dialog, including visible focus under WCAG 2.2 criterion 2.4.7. The cleaning dialog passed its tested focus check; the observed failure should not be generalized to all dialogs.

The guest search input's computed accessible name was reported meaningful, closing DEF-001 for the tested scenario. An explicit associated label remains a possible improvement. Empty surveys were correctly marked incomplete/draft, so the initial survey validation failure was reclassified as a pass. Staff-assisted intake and paper agreement workflows passed without requiring guest-owned technology in the tested scenarios.

These were informal browser checks, not a formal WCAG conformance audit. Contrast ratios were not measured; comprehensive assistive-technology testing and usability evaluation with shelter staff were not performed.

## 5. Regression and retesting assessment

The initial frontend suite passed 61/61 tests on December 6. Following the repository and schema update, 91/91 tests passed on December 7, with lint and build also successful. The increase in test count is not measured code coverage. npm reported zero vulnerabilities during installation, which does not establish absence of security vulnerabilities.

Guest documents, activity attendance, event creation and storage-bin configuration failures passed targeted retesting after synchronization. The missing guest-document migration strongly explains the initial missing RPC error; other root causes were not isolated because the code and database changed together. The earlier duplicate migration failure was not reproduced on final main CI. The exact earlier guest merge authorization failure remains provisionally resolved because its test filename was not visible in the final log excerpt.

All ten final smoke checks passed: authentication, guest management, reservations, check-in/bin assignment, guest documents, suspension eligibility, intake surveys, reporting, administrative access restriction and logout/session protection. The tester confirmed the expected branch, commit and clean working tree before the smoke test.

The detailed regression report preserves qualifications concerning separate storage check-in confirmation, profile creation during check-in, pre-check-in capacity and full late-arrival exception enforcement. Passing related scenarios does not establish full requirement coverage.

## 6. Unresolved issues and recommended actions

| ID | Finding | Proposed priority | Disposition / next action |
|---|---|---|---|
| DEF-011 | Program participant removal leaves active enrollment visible after refresh | P2 | Confirmed observed failure; investigate removal and persistence, then retest enrollment and allocation. |
| DEF-012 | Limited sensitive-record permission granularity | P2 provisional | Confirm intended access policy and verify server-side denial, including private storage. |
| DEF-008 | Overall reservation capacity configuration not verified | P2 provisional | Determine whether capacity is derived from rooms/beds or needs independent controls; verify operational effect. |
| DEF-005 | Edit Reservation dialog missing visible keyboard focus | P3 | Confirmed observed failure; correct focus styling and retest. |
| DEF-010 | Program-specific no-show distinction not verified | P3 provisional | Confirm historical program association and applicable rule enforcement. |

DEF-002 additionally requires exact guest merge retest evidence. Nonblocking observations include Vite bundle size warnings, npm fsevents install warning, Node.js 20 GitHub Actions deprecation and Supabase CLI/deprecation notices. See the defect register for complete dispositions. Priorities are proposed, not official team assignments.

## 7. Evidence and traceability

- [Initial successful main workflow #90 (`d60a84d`)](https://github.com/nlabib/bvoa-facility-management-web-app/actions/runs/47685905447).
- [Earlier failing PR workflow #89](https://github.com/nlabib/bvoa-facility-management-web-app/actions/runs/47680409098).
- [Final main workflow #102 (`8bf2f1a`)](https://github.com/nlabib/bvoa-facility-management-web-app/actions/runs/47834980027) — December 7, manual trigger, success, 2m 6s.
- [Final validation job](https://github.com/nlabib/bvoa-facility-management-web-app/actions/runs/47834980027/job/146683389835) — 30s; migration, SQL regression and concurrent bin assignment steps passed.
- [Final gateway job](https://github.com/nlabib/bvoa-facility-management-web-app/actions/runs/47834980027/job/146683389297) — 2m 1s; security baseline and Auth/HTTP integration passed.
- [Regression execution report](REGRESSION_TEST_REPORT.md) and [prioritized defect register](DEFECT_TRIAGE.md).
- Related project documentation: [Testing guide](TESTING.md), [Requirements traceability](REQUIREMENTS_TRACEABILITY_MATRIX.md), [Workflow traceability](WORKFLOW_TRACEABILITY.md) and [Workflow acceptance checklist](WORKFLOW_ACCEPTANCE_CHECKLIST.md).

## 8. Final assessment and release considerations

The tested essential workflows are operational, and the planned testing results and unresolved issues are documented. The testing task can be submitted for team review without claiming that every defect is fixed. Before release with real guest data, review sensitive-record authorization policy and enforcement, prioritize program removal, clarify capacity and no-show requirements, and address or explicitly disposition the keyboard focus issue. Retest affected workflows after changes and record the revision and evidence.

This report is not unconditional release approval, formal accessibility certification, exhaustive security verification or proof of full requirements coverage. Production validation, load testing, backup restoration and browser end-to-end suite execution were not independently established in this testing effort. Earlier manual passes were carried forward; the final smoke test does not replace a complete regression rerun on one revision. Final release acceptance and defect ownership remain with the project team and BVoA.
