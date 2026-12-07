# Prioritized Defect Register

**Project:** Better Vision of Athens (BVoA) Facility Management Web App\
**Testing dates:** December 6–7, 2026\
**Jira task:** Run full regression and triage defects\
**Testing branch:** `test/final-regression-and-qa`\
**Final tested revision:** `8bf2f1a`

## 1. Purpose and priority criteria

This register records findings from automated and manual regression, security and accessibility testing. See [Regression Test Report](REGRESSION_TEST_REPORT.md) for execution results. All manual testing used fictional guest data in a local environment. Priorities are proposed for team review, not official assignments. Requirement references identify affected areas rather than establishing complete noncompliance.

| Priority | Meaning |
|---|---|
| P1 — Critical | Confirmed serious unauthorized disclosure, data loss or essential service failure; release blocker. |
| P2 — High | Important operational failure or material privacy concern; prioritize before release. |
| P3 — Medium | Localized usability/accessibility failure or functional concern with limited demonstrated impact. |
| P4 — Low | Nonblocking maintenance or optimization concern. |

## 2. Outstanding findings (prioritized)

| ID | Finding | Priority | Status | Test |
|---|---|---|---|---|
| DEF-011 | Program participant removal does not update active enrollment | P2 | Confirmed observed failure | REG-10.5 |
| DEF-012 | Limited permission granularity for sensitive guest records | P2 provisional | Policy/design clarification needed | SEC-06, SEC-10 |
| DEF-008 | Overall reservation capacity configuration not verified | P2 provisional | Clarification needed | REG-06.2 |
| DEF-005 | Missing visible keyboard focus in Edit Reservation dialog | P3 | Confirmed observed failure | ACC-06 |
| DEF-010 | Program-specific no-show distinction not verified | P3 provisional | Clarification needed | REG-10.4 |

### DEF-011 — Program participant removal does not update active enrollment

- **Priority/status:** P2; open, confirmed observed failure on December 7.
- **Requirements:** FR-25, FR-26, NFR-09.
- **Reproduction:** Enroll a dummy guest in a program with configured spaces. Remove the participant through the Programs page. Inspect the Programs page and Guest Profile, then refresh both.
- **Expected:** Active enrollment ends and both pages reflect the change without deleting unrelated guest history.
- **Actual:** Both pages still show active enrollment after refresh. The Guest Profile also lacks the Remove Program Participant button despite showing active membership.
- **Impact:** Potentially inaccurate enrollment, space availability and reservation benefits. Underlying database state was not independently inspected.
- **Recommended action:** Inspect removal operation, enrollment end status, authorization and data refresh. Retest removal, persistence, allocation and unrelated history preservation.

### DEF-012 — Limited permission granularity for sensitive guest records

- **Priority/status:** P2 provisional; open design/policy concern, not a confirmed authorization bypass.
- **Requirements:** FR-37, NFR-13, NFR-15, NFR-16.
- **Reproduction:** Review available permissions as administrator. Create or inspect a staff role using predefined permissions. Sign in as staff and navigate to suspension and document pages using URLs copied from the administrator session.
- **Expected:** Sensitive records are available only to users authorized under BVoA's intended access policy.
- **Actual:** Staff could access suspension details and reportedly access guest documents through copied URLs. Administrators can create roles and assign existing permissions, but the tester could not identify independent suspension/document viewing permissions. Effective permissions and exact document download behavior were not fully established.
- **Impact:** General guest access may expose more information than necessary for certain staff duties. No actual unauthorized disclosure of real guest data was demonstrated.
- **Recommended action:** Confirm intended access with BVoA; verify effective permissions and server-side denial for users lacking relevant access, including private file retrieval. Introduce separate permissions if required by policy. Creating arbitrary permission names in the UI is not itself a necessary fix.
- **Disposition:** SEC-06 and SEC-10 remain inconclusive. DEF-013 is consolidated here. Escalate if an actual authorization bypass is confirmed. Review before deployment with real guest data.

### DEF-008 — Overall reservation capacity configuration not verified

- **Priority/status:** P2 provisional; clarification needed.
- **Requirements:** FR-15, NFR-04, NFR-05.
- **Reproduction:** Inspect administrative and operational configuration screens for facility reservation capacity, rooms and storage bins. Modify supported settings and verify persistence.
- **Expected:** Authorized administrators can configure facility capacity and relevant resources without code changes.
- **Actual:** Room and storage-bin configuration were found elsewhere in the application and tested changes persisted. An overall reservation/facility capacity adjustment could not be verified. The requirement does not mandate that controls reside on the Admin page.
- **Impact:** Potential inability to adjust reservation limits independently; actual capacity enforcement was not shown to fail.
- **Recommended action:** Confirm whether capacity is derived from room/bed or other resource settings. Demonstrate that changing the relevant configuration changes permitted reservation capacity, or add missing controls if required.

### DEF-005 — Missing visible keyboard focus in Edit Reservation dialog

- **Priority/status:** P3; open, reproduced December 7.
- **Requirement area:** Accessibility and staff usability; NFR-01, NFR-20. WCAG 2.2 criterion 2.4.7 (Focus Visible) is a relevant reference, not a formal conformance determination.
- **Reproduction:** Sign in, open Guest List, open Edit Reservation, and navigate with Tab.
- **Expected:** Keyboard focus is visually identifiable on interactive controls.
- **Actual:** No visible keyboard focus was observed in the dialog. Other tested keyboard workflows and the cleaning dialog passed.
- **Impact:** Keyboard users may have difficulty identifying the active control. Complete keyboard inoperability was not established.
- **Recommended action:** Inspect focus styles and dialog focus management; restore visible focus and retest Tab/Shift+Tab and keyboard operation.

### DEF-010 — Program-specific no-show distinction not verified

- **Priority/status:** P3 provisional; clarification needed.
- **Requirements:** FR-09, FR-10.
- **Reproduction:** Record a no-show for an enrolled program participant and compare with an ordinary shelter guest.
- **Expected:** Program-specific no-shows are distinguishable and applicable program rules are enforced.
- **Actual:** Both use the same No-Show workflow; a program membership indicator appears beside the enrolled guest. Historical distinction and rule enforcement were not independently verified.
- **Impact:** Potential difficulty applying or reporting program-specific no-show rules; no incorrect eligibility consequence was demonstrated.
- **Recommended action:** Confirm intended behavior, inspect historical records and test applicable program rules. A separate button is not required if the distinction is otherwise preserved.

## 3. Historical findings and retesting

| ID | Original finding | Priority | Current disposition |
|---|---|---|---|
| DEF-001 | Guest search input lacks explicit associated label | P3 | Closed as not reproduced in accessible-name check; explicit labeling remains a possible improvement. |
| DEF-002 | Guest merge authorization regression fails | P2 | Provisional resolution; exact failing test not visible in final log excerpt. |
| DEF-003 | Duplicate migration version prevents Supabase startup | P2 | Resolved for tested main revision; final migration and startup checks passed. |
| DEF-004 | Guest documents RPC unavailable | P2 | Resolved in synchronized local environment. |
| DEF-006 | Activity attendance cannot be recorded | P2 | Resolved on retest. |
| DEF-007 | Event creation fails | P2 | Resolved on retest. |
| DEF-009 | Storage-bin configuration changes not reflected operationally | P2 | Resolved on retest. |
| DEF-013 | Potential unauthorized document access | P1 initially provisional | Consolidated into DEF-012; critical bypass not confirmed. |

### Retest evidence and original symptoms

- **DEF-001 (ACC-03.2):** Original source review identified a search input relying on placeholder text rather than an explicit label. The tester subsequently reported a meaningful computed accessible name. This does not establish that every form label is accessible.
- **DEF-002:** PR #130 workflow #89 failed in `merge_guest_moves_all_records.sql` with a 403 permission error involving `SURVEY_READ`. Root cause (fixture or authorization logic) was not isolated. Final workflow #102 succeeded, but its supplied excerpt does not name the exact previously failing test. Keep exact retest pending; do not weaken permission checks merely to pass a test.
- **DEF-003:** PR workflow #89 reported duplicate migration version `20261205020000` and `schema_migrations_pkey` / SQLSTATE 23505. Final main workflow #102 applied migrations and started Supabase successfully. This establishes successful execution on the tested main revision, not on every branch.
- **DEF-004 (REG-02.1–02.4):** Original error: `Could not find the function public.list_guest_documents(p_facility_id, p_guest_id) in the schema cache.` The guest-document migration was among 30 pending local migrations. Upload, signed status, retrieval, persistence and paper agreement workflow passed after synchronization. The missing migration strongly explains the initial error.
- **DEF-006 (REG-05.1–05.2):** Original error: `Unable to check the guest's record for this date. Please try again.` Attendance recording and history passed after synchronization.
- **DEF-007 (REG-05.3):** Original error: `Could not save the event. Check its name and scheduled.` Event/activity configuration passed after synchronization. Scheduled events and reusable activity types are not necessarily equivalent; FR-13 mapping is provisional.
- **DEF-009 (REG-06.3):** Storage-bin count changes saved in Admin but did not appear on the Storage Bins/Linens page. Configuration changes persisted and affected operational pages on retest.

The repository and database schema were updated together between December 6 and 7. Except for the strong evidence of the missing document migration, the exact causes of resolved local failures were not isolated. These dispositions do not imply that the tester implemented application fixes.

## 4. Nonblocking observations

| ID | Observation | Priority / disposition |
|---|---|---|
| OBS-001 | Vite warns about JavaScript chunks exceeding 500 kB; final main bundle 845.61 kB (234.61 kB gzip). | P4; consider optimization; no measured performance failure. |
| OBS-002 | npm installation warns about fsevents install scripts. | Informational; installation and tests passed. |
| OBS-003 | GitHub Actions Node.js 20 deprecation warning. | P4; update action versions when appropriate; jobs passed. |
| OBS-004 | Empty intake survey can be saved. | Closed as expected behavior: saved survey marked incomplete/draft; ACC-07.2 reclassified as Pass. |
| OBS-005 | Gateway log warns about deprecated INBUCKET_URL and available Supabase CLI update. | Informational; integration passed. |

## 5. Evidence and release considerations

- [Earlier failing PR workflow #89](https://github.com/nlabib/bvoa-facility-management-web-app/actions/runs/47680409098)
- [Initial successful main workflow #90](https://github.com/nlabib/bvoa-facility-management-web-app/actions/runs/47685905447)
- [Final main workflow #102, revision 8bf2f1a](https://github.com/nlabib/bvoa-facility-management-web-app/actions/runs/47834980027)
- [Final validation job](https://github.com/nlabib/bvoa-facility-management-web-app/actions/runs/47834980027/job/146683389835)
- [Final gateway job](https://github.com/nlabib/bvoa-facility-management-web-app/actions/runs/47834980027/job/146683389297)
- [Regression execution and smoke test results](REGRESSION_TEST_REPORT.md)

Five active findings remain: two confirmed observed failures and three clarification items. DEF-002 additionally requires exact retest evidence. No confirmed P1 authorization bypass was established. Passing automated suites and smoke checks does not resolve the privacy design concern; the gateway run did not independently establish private storage download authorization. Review sensitive-record policy and program removal before release, clarify capacity and no-show behavior, and schedule the keyboard focus fix. Assign owners and final priorities through team triage, then retest affected workflows after changes. This register documents findings; it is not unconditional release approval.
