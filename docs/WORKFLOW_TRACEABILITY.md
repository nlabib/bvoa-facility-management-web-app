# Workflow Traceability

**Project:** BVoA Facility Management Web App  
**Version:** 1.1
**Updated:** December 5, 2026
**Complements:** [REQUIREMENTS_TRACEABILITY_MATRIX.md](REQUIREMENTS_TRACEABILITY_MATRIX.md)

## Purpose

This document provides a bidirectional trace between operational workflows and the requirements defined in the RTM. The signed Service Level Agreement v1.1 dated October 30, 2026 is the governing requirements baseline; all numbered FRs and NFRs are committed scope, while only FR-NTH items are optional. Unlike the RTM, which maps each requirement to its verification plan, this document groups requirements into the end-to-end workflows that staff actually perform, making it easier to identify which workflows are complete, which are partially implemented, and which have not yet begun.

**How to maintain:** Update this document when a workflow's steps, screens, or APIs change, or when a PR affecting a workflow is merged. Keep the RTM as the authoritative source for requirement IDs and statuses; this document only references those IDs.

---

## Workflow catalogue

Audit note (December 7, 2026): the catalogue describes implementation, not
acceptance. Automated evidence and its limits are mapped in [TESTING.md](TESTING.md).
Several partially implemented requirements have working features: programs
have physical bin allocations, membership-based bin eligibility and deadlines;
rooms have gender and capacity restrictions; and the app stores rules-agreement
documents and displays their signed status. The separate `no_show_exempt` and
`reserved_capacity` fields are persisted by an RPC but are not used to enforce
those policies or exposed in the current program editor; staff apply the rules
manually. The bin-count setting creates, retires, or restores physical bins while
preserving history. Room accessibility is deferred; survey-form editing and
partner-only submission are unlikely to be included in the first release. Mocked browser print views are
tested, but physical print, usability, availability, and
stakeholder acceptance require separate evidence; see [TESTING.md](TESTING.md).

| Workflow ID | Workflow | Main steps | Screens / API | Requirements (RTM IDs) | Status |
|---|---|---|---|---|---|
| WF-01 | Call-in and Nightly Guest List | Show nightly list with guest search; search returns similar names with one-click add; create name-only profile when no match; auto-count as call-in; record callers who did not receive a space. Signed-document upload and the "Rules signed" indicator were merged in PR #134. | Guest List (`/reservations`); reservation RPCs | FR-02, FR-03, FR-04, FR-05, NFR-02, NFR-03, NFR-21, NFR-22 | In progress |
| WF-02 | Guest Profile Management | Search existing guests; create and edit profiles; view activity history; manage program memberships and emergency contacts; identify potential duplicates and merge profiles; delete a profile | Guest Profile page; guest search; shelter program participation APIs | FR-01, FR-02, FR-NTH-01 | Implemented — pending acceptance |
| WF-03 | Two-Station Check-In | Called-in rows use a **Check-in** button at the front entrance. Choosing a bin or **None** records the storage-area confirmation. The Guest List shows the count for checked-in and overflow rows. Authorized check-in assigns the sole compatible room with space. | `update_reservation_status`, `update_reservation_bin`, `assign_room_to_reservation`; Guest List confirmation display | FR-08, NFR-02, NFR-21 | Implemented — pending acceptance |
| WF-04 | Reservation Status and Notes | The status dropdown is available for statuses other than Called In. Staff can save notes, see status and bin counts, or remove a row from the operational list while retaining the underlying reservation. | Reservation status and update RPCs; Guest List notes field; Remove action | FR-06, FR-07, NFR-08, NFR-09 | In progress. Called-in rows have no direct no-show or cancellation status control. |
| WF-05 | No-Show and Late-Arrival Processing | Staff can record approved late-arrival reasons. A configured program deadline can release held resources without changing the reservation status. The no-show action is available only on rows with a status dropdown. | Guest List status and late-reason controls; `update_reservation`, `update_reservation_status`; program check-in deadline release in `bvoa_release_completed_stays` | FR-09, FR-10, FR-24, FR-26 | In progress. Staff cannot mark a called-in guest as a no-show from the Guest List. |
| WF-06 | Storage Bin Assignment | Allocate physical bins to programs; select an available bin with longest-unused first and clean linens as a tie-breaker; see its program label; assign after front-entrance check-in; reassign; release on status change; reset linen counter on assignment | Storage Bins page; Guest List bin selector; facility-scoped bin and program APIs; `workflow_events_and_programs.sql`; `workflow.test.ts` | FR-16, FR-NTH-04 | Implemented — pending acceptance |
| WF-07 | Linen Tracking and Wash List | Record linen state per bin and identify bins requiring washing; mark an available bin clean individually or bulk-mark available bins clean; print the current wash list. | Storage Bins/Linens page; storage-bin inventory and cleaning RPCs | FR-17, FR-18 | Implemented — pending acceptance |
| WF-08 | Suspension Management | Initiate, view, and lift suspensions from a guest profile; record reason, period, notes, and return date; configure standard suspension rules; show active suspension indicators on the nightly list. Reservations for dates covered by an active suspension are blocked server-side. | Guest Profile suspension tab; Admin page; facility-scoped suspension RPCs; `guest_activity_suspension_bins.sql`, `indefinite_suspension_reservations.sql` | FR-19, FR-20, FR-21, FR-22, FR-23 | Implemented — pending acceptance |
| WF-09 | Activity and Event Attendance | Record guest participation; view guest activity and attendance history; administrators create, edit, activate, schedule, and remove recurring manual/automatic events; show only scheduled active events for the service date | Activity page; Guest List attendance panel; Guest Profile activity history; Admin Events controls | FR-11, FR-12, FR-13, FR-NTH-02 | Implemented — pending acceptance |
| WF-10 | Intake Survey Administration | Administer the intake questionnaire from the Guest Survey tab; answers can fill in name, DOB, gender and movement disability on the profile; staff with `SURVEY_READ` review and modify past answers; staff with only `SURVEY_ADMINISTER` cannot read them back. PR #133 opens the survey from the Guest List. | Guest Survey tab; `submit_intake_survey`, `get_intake_survey`, `get_survey_permissions` | FR-28, FR-29, FR-30, FR-31, FR-NTH-07 | Implemented — pending acceptance |
| WF-11 | Program Management and Rules | Search programs; view enrollment and physical bin allocation/occupancy; create, edit, and delete programs; add/remove participants; staff apply program-specific rules manually. | Partner Programs page; Guest Profile page; Storage Bins page; shelter program, bin allocation, and participation APIs | FR-24, FR-25, FR-26, FR-27, FR-NTH-05 | Implemented — pending acceptance |
| WF-12 | Administrative Configuration | Configure facility settings, storage capacity, suspension rules, rooms, program allocations, staff roles and events. Capacity changes preserve bin history; room accessibility is deferred. | Admin page; Admin Events; Rooms, Partner Programs and facility configuration APIs | FR-13, FR-14, FR-15, FR-20, FR-27, FR-36, FR-NTH-03, NFR-04, NFR-05, NFR-06, NFR-23 | Implemented — pending acceptance; optional accessibility deferred |
| WF-13 | Reporting | Select a date range and an optional comparison period; facility-scoped totals for stays, unique and returning guests, nightly occupancy, reservation outcomes, call-ins, activity participation, mean/median/mode, stay-length distribution, returning-guest cohorts, gender breakdown, suspension follow-up, and survey origins by county/state; print the report. | Reports page; `get_facility_reporting_summary`; `facility_reporting_totals.sql` | FR-32, FR-33, FR-34, FR-35, FR-NTH-08, FR-NTH-09 | Implemented — pending acceptance |
| WF-14 | Authentication and Authorization | Supabase Auth sign-in; bearer-token verification; facility-scoped permission checks; role-based access control; staff/role/permission administration; least-privilege enforcement | Login; facility-scoped RPCs; Admin role-management screen; `facility_rpc_authorization.sql`, `staff_delegation.sql`, `staff_delegation_acl.sql`, `default_roles_and_permissions.sql`, `scripts/test-supabase-gateway.mjs`; PR #136 permission matrix | FR-37, FR-38, NFR-13, NFR-14, NFR-15, NFR-16, NFR-17, FR-NTH-10 | Implemented — pending acceptance |

---

## Requirement to workflow

| Requirement ID | Requirement (short) | Status | Realised by workflow(s) |
|---|---|---|---|
| FR-01 | Create, view, edit guest profiles | Implemented — pending acceptance | WF-02 |
| FR-02 | Search guests; create name-only profile | Implemented — pending acceptance | WF-01, WF-02 |
| FR-03 | Attach signed documents; signed indicator | In progress | WF-01 |
| FR-04 | Record call-ins; maintain daily request list | Implemented — pending acceptance | WF-01 |
| FR-05 | Add guests to nightly list; create profile in same workflow | Implemented — pending acceptance | WF-01 |
| FR-06 | Record reservation outcome; see spaces available | Implemented — pending acceptance | WF-04 |
| FR-07 | Update notes, status, cancellations without deleting history | In progress | WF-04 |
| FR-08 | Record front-entrance and storage-area confirmations | Implemented — pending acceptance | WF-03 |
| FR-09 | Late arrivals; separate no-show processes | In progress | WF-04, WF-05 |
| FR-10 | Configurable reservation rules for program participants | Implemented — pending acceptance | WF-05, WF-11 |
| FR-11 | Record participation in services and activities | Implemented — pending acceptance | WF-09 |
| FR-12 | View guest activity and attendance histories | Implemented — pending acceptance | WF-09 |
| FR-13 | Configure additional activity and service types | Implemented — pending acceptance | WF-09, WF-12 |
| FR-14 | Support multiple shelter locations | Implemented — pending acceptance | WF-12 |
| FR-15 | Configure capacity, rooms, storage spaces | Implemented — pending acceptance | WF-12 |
| FR-16 | Assign, update, reassign storage bins | Implemented — pending acceptance | WF-06 |
| FR-17 | Record linen usage; identify linens requiring washing | Implemented — pending acceptance | WF-07 |
| FR-18 | Print wash list; bulk-mark linens clean | Implemented — pending acceptance | WF-07 |
| FR-19 | Record suspensions with reason and period | Implemented — pending acceptance | WF-08 |
| FR-20 | Configure and modify suspension rules | Implemented — pending acceptance | WF-08, WF-12 |
| FR-21 | See suspension info and earliest return date | Implemented — pending acceptance | WF-08 |
| FR-22 | Block reservations for suspended guests | Implemented — pending acceptance | WF-08 |
| FR-23 | Initiate suspension from guest profile | Implemented — pending acceptance | WF-08 |
| FR-24 | Support distinct program rules (Emergency, Community Impact, County) | Implemented — pending acceptance | WF-05, WF-11 |
| FR-25 | Program managers add/remove participants | Implemented — pending acceptance | WF-11 |
| FR-26 | Participants receive applicable reservation benefits | Implemented — pending acceptance | WF-05, WF-11 |
| FR-27 | Configure spaces allocated to designated programs | Implemented — pending acceptance | WF-11, WF-12 |
| FR-28 | Administer intake surveys; record demographics | Implemented — pending acceptance | WF-10 |
| FR-29 | Review/modify survey data per permissions | Implemented — pending acceptance | WF-10 |
| FR-30 | Intake supports accessibility needs and operational data | Implemented — pending acceptance | WF-10 |
| FR-31 | Separate permissions for survey admin vs review | Implemented — pending acceptance | WF-10 |
| FR-32 | Report on stays, repeat visits, occupancy | Implemented — pending acceptance | WF-13 |
| FR-33 | Report reservation outcomes, call-ins, actual stays | Implemented — pending acceptance | WF-13 |
| FR-34 | Report service and activity participation | Implemented — pending acceptance | WF-13 |
| FR-35 | Report selected date ranges | Implemented — pending acceptance | WF-13 |
| FR-36 | Assign roles to user accounts | Implemented — pending acceptance | WF-12, WF-14 |
| FR-37 | Restrict features by assigned roles/permissions | Implemented — pending acceptance | WF-14 |
| FR-38 | Support admin, staff, program-manager access levels | Implemented — pending acceptance | WF-14 |
| NFR-01 | Clear, intuitive interface with minimal training | Planned — not verified | WF-01, WF-02, WF-03 |
| NFR-02 | Minimize processing time for call-in, intake, check-in | Planned — not verified | WF-01, WF-03, WF-04 |
| NFR-03 | Avoid unnecessary entry; reuse existing information | Implemented — pending acceptance | WF-01, WF-02 |
| NFR-04 | Configure operations without source changes | Implemented — pending acceptance | WF-12 |
| NFR-05 | Location-specific capacities, eligibility, schedules | Implemented — pending acceptance | WF-12 |
| NFR-06 | Support future facilities with differing policies | Implemented — pending acceptance | WF-12 |
| NFR-07 | Reliable and continuously available during operating hours | In progress | No workflow yet |
| NFR-08 | Prevent loss, duplication, corruption of records | Implemented — pending acceptance | WF-04, WF-06 |
| NFR-09 | Updates reflected consistently throughout system | Implemented — pending acceptance | WF-04, WF-06 |
| NFR-10 | Common operations respond quickly | Planned — not verified | No workflow yet |
| NFR-11 | Peak-period check-ins do not degrade service | In progress | WF-03, WF-06 |
| NFR-12 | Grows without major architectural redesign | Planned — not verified | No workflow yet |
| NFR-13 | Protect sensitive guest information | Implemented — pending acceptance | WF-14 |
| NFR-14 | Administrative functions use RBAC | Implemented — pending acceptance | WF-12, WF-14 |
| NFR-15 | Users receive only appropriate functions/data | Implemented — pending acceptance | WF-14 |
| NFR-16 | Sensitive surveys, suspensions, reports obey permissions | Implemented — pending acceptance | WF-08, WF-10, WF-13 |
| NFR-17 | Authenticated sessions resist unauthorized access | Implemented — pending acceptance | WF-14 |
| NFR-18 | Architecture is modular and maintainable | Planned — not verified | No workflow yet |
| NFR-19 | Technical documentation supports maintenance | Implemented — pending acceptance | No workflow yet |
| NFR-20 | Staff with varied experience can use the system | Planned — not verified | WF-01, WF-02, WF-03 |
| NFR-21 | Workflows are staff-assisted; guests need no device | Implemented — pending acceptance | WF-01, WF-03 |
| NFR-22 | Rule acknowledgements do not require electronic signing | Implemented — pending acceptance | WF-01 |
| NFR-23 | New services, fields, programs, rules without major redevelopment | In progress | WF-12 |
| FR-NTH-01 | Identify and merge duplicate profiles | Implemented — pending acceptance | WF-02 |
| FR-NTH-02 | Schedule activity days; show only today's activities | Implemented — pending acceptance | WF-09 |
| FR-NTH-03 | Configure room accessibility and occupancy restrictions | In progress | WF-12 |
| FR-NTH-04 | Bin selection prioritizes prior usage and linen cleanliness | Implemented — pending acceptance | WF-06 |
| FR-NTH-05 | Create, edit, remove shelter programs | Implemented — pending acceptance | WF-11 |
| FR-NTH-06 | Partner users submit reserved-placement info with limited access | Planned — not verified | No workflow yet |
| FR-NTH-07 | Administrators modify guest intake surveys | Planned — not verified | WF-10 |
| FR-NTH-08 | Advanced statistical, demographic, comparative reports | Implemented — pending acceptance | WF-13 |
| FR-NTH-09 | Geographic origin reports | Implemented — pending acceptance | WF-13 |
| FR-NTH-10 | Manage roles and individual permissions | Implemented — pending acceptance | WF-12, WF-14 |

---

## Remaining features and workflows

| Feature / workflow | Requirements / origin | Related WF | Next step |
|---|---|---|---|
| Guest Profile editing (more editable fields) | Issue #20; FR-01 | WF-02 | Profile foundation is merged; gather acceptance evidence and identify any remaining fields. |
| Guest Search Buttons (Profile, Suspension, Third Party Verification Letter, Emergency Contacts, Survey, Merge, Delete) | Issue #21; FR-01, FR-19, FR-23, FR-28, FR-NTH-01 | WF-02, WF-08, WF-10 | All tabs exist; the verification letter was merged in PR #131 (issue #101). |
| Missing guest profile name fields (preferred, middle); search by any three names | Issue #22; FR-01, FR-02 | WF-02 | Preferred and middle names are delivered; verify the intended multi-name search acceptance case. |
| Guest event attendance tracking per guest | Issue #23; FR-11, FR-12 | WF-09 | Activity recording and profile history are available; gather acceptance evidence. |
| Log activity (Shower, Laundry, Movie, Art) via Guest List | Issue #24; FR-11 | WF-09 | Guest List attendance panel is available; gather acceptance evidence. |
| Activity/Event page makeover (edit events, view prior events) | Issue #25; FR-11, FR-13, FR-NTH-02 | WF-09 | Recurring event administration and date-based attendance/history are delivered; gather acceptance evidence for scheduling and automatic-attendance behavior. |
| Storage bins available on the Guest List | Issue #26; FR-16 | WF-06 | Delivered; gather acceptance evidence for assignment, reassignment, and release behavior. |
| Admin page + admin tools (suspension rules, basic configuration) | Issue #27; FR-13, FR-15, FR-20, FR-27, FR-36 | WF-08, WF-11, WF-12 | Facility settings, storage capacity, suspension rules, staff roles, program allocation, and recurring events are available. |
| Tablet layout support | Issues #30, #118; NFR-01, NFR-20 | WF-01, WF-03 | PR #135 makes controls finger-sized on touch screens and fixes the phone top bar; check on the shelter's iPads. |
| FR-03: Attach signed documents; signed indicator | RTM FR-03; Milestone-1 Call-In; issues #74, #103 | WF-01 | Guest photo and rules-agreement upload and the "Rules signed" badge are implemented and covered by `guest_documents.sql`. Other required new-guest forms have no separate document type or signed indicator. The Storage bucket is required. |
| FR-06: Record reservation outcome; see spaces available | RTM FR-06; Milestone-1 Emergency shelter | WF-04 | Guest List shows counts by status and vacant bins (facility total and per program); gather acceptance evidence. |
| FR-09: Late arrivals; separate no-show processes | RTM FR-09; Milestone-1 No-Show Processing | WF-04, WF-05 | Staff can record late-arrival reasons. Program deadlines release eligible holds. Called-in rows have no direct no-show action. |
| FR-10: Configurable reservation rules for program participants | RTM FR-10; Milestone-1 Program-Specific Rules | WF-05, WF-11 | Staff handle program-specific decisions manually; physical bin allocations and check-in deadlines are available. Legacy `no_show_exempt` and `reserved_capacity` fields remain stored but are not enforced. |
| FR-11: Record participation in services and activities | RTM FR-11 | WF-09 | Activity recording is available from the Activity page and Guest List; gather stakeholder acceptance evidence. |
| FR-12: View guest activity and attendance histories | RTM FR-12 | WF-09 | Profile attendance history is available and has automated history coverage; gather stakeholder acceptance evidence. |
| FR-13: Configure additional activity and service types | RTM FR-13; Milestone-1 Activity Tracking | WF-09, WF-12 | Facility-managed recurring events replace the hard-coded activity list; gather authorization and acceptance evidence. |
| FR-14: Support multiple shelter locations | RTM FR-14; signed SLA | WF-12 | The facility selector limits staff to their assigned facilities, and facility-scoped RPCs preserve data boundaries; gather stakeholder acceptance evidence. |
| FR-15: Configure capacity, rooms, storage spaces | RTM FR-15; Rooms list/details and room management API | WF-12 | Administrators can change physical bin capacity; retiring bins preserves history and protects bins in use or allocated to a program. |
| FR-17: Record linen usage; identify linens requiring washing | RTM FR-17; signed SLA | WF-07 | Bin assignment and release update linen state, and the Storage Bins page identifies bins needing cleaning; gather stakeholder acceptance evidence. |
| FR-18: Print wash list; bulk-mark linens clean | RTM FR-18; Milestone-1 Storage and Linen | WF-07 | Printable wash list and bulk clean-all-available action are delivered; gather acceptance evidence. |
| FR-19: Record suspensions with reason and period | RTM FR-19; signed SLA | WF-08 | Guest-profile suspension creation and history are available and covered by targeted tests; gather stakeholder acceptance evidence. |
| FR-20: Configure and modify suspension rules | RTM FR-20; signed SLA | WF-08, WF-12 | Admin-managed suspension rules are available; gather authorization and rule-effect acceptance evidence. |
| FR-21: See suspension info and earliest return date | RTM FR-21; signed SLA | WF-08 | Suspension details and return date are available in the profile and nightly-list indicator; gather stakeholder acceptance evidence. |
| FR-22: Block reservations for suspended guests | RTM FR-22; signed SLA | WF-08 | Reservation creation rejects guests with an active covering suspension; targeted suspension tests pass. |
| FR-23: Initiate suspension from guest profile | RTM FR-23; signed SLA | WF-08 | Available from the guest-profile suspension tab; targeted suspension tests pass. |
| FR-24: Support distinct program rules | RTM FR-24; signed SLA | WF-05, WF-11 | Program records, enrollment, allocations, and check-in deadlines exist; verify the required program-rule differences end to end. |
| FR-25: Program managers add/remove participants | RTM FR-25; signed SLA | WF-11 | Permission-gated guest-program controls add and end memberships; gather stakeholder acceptance evidence. |
| FR-26: Participants receive applicable reservation benefits | RTM FR-26; signed SLA | WF-05, WF-11 | Program membership and reservation allocation logic exist; verify benefit application end to end. |
| FR-27: Configure spaces allocated to designated programs | RTM FR-27; signed SLA | WF-11, WF-12 | Program allocation and bin-allocation controls exist; gather stakeholder acceptance evidence. |
| FR-28: Administer intake surveys; record demographics | RTM FR-28; signed SLA | WF-10 | Guest Survey tab is delivered; gather acceptance evidence (see Survey_Acceptance_Testing.md). |
| FR-29: Review/modify survey data per permissions | RTM FR-29; signed SLA | WF-10 | Review needs `SURVEY_READ`; PR #137 tests that administer-only staff cannot read answers back. |
| FR-30: Intake supports accessibility needs and operational data | RTM FR-30; signed SLA | WF-10 | The questionnaire covers the client's list, including movement disability (copied to the profile); gather acceptance evidence. |
| FR-31: Separate permissions for survey admin vs review | RTM FR-31; signed SLA | WF-10 | Separate `SURVEY_ADMINISTER` and `SURVEY_READ` permissions; covered by PR #136 and PR #137. |
| FR-32: Report on stays, repeat visits, occupancy | RTM FR-32; signed SLA | WF-13 | Reports include stays, unique and returning guests, and nightly occupancy; gather acceptance evidence. |
| FR-33: Report reservation outcomes, call-ins, actual stays | RTM FR-33; signed SLA | WF-13 | Facility reporting includes reservation outcomes, accepted call-ins, and stay totals; gather stakeholder acceptance evidence. |
| FR-34: Report service and activity participation | RTM FR-34; signed SLA | WF-13 | Facility reporting includes activity totals and types; gather stakeholder acceptance evidence. |
| FR-35: Report selected date ranges | RTM FR-35; signed SLA | WF-13 | The reporting screen accepts a date range; gather stakeholder acceptance evidence for inclusive date boundaries. |
| NFR-01: Clear, intuitive interface with minimal training | RTM NFR-01; Milestone-1 "too click-heavy" | WF-01, WF-02, WF-03 | Ongoing usability review |
| NFR-02: Minimize processing time for call-in, intake, check-in | RTM NFR-02; Milestone-1 rapid call-in | WF-01, WF-03, WF-04 | Timed workflow test needed |
| NFR-03: Avoid unnecessary entry; reuse existing information | RTM NFR-03; signed SLA | WF-01, WF-02 | Guest search links existing profiles to nightly-list entries and avoids duplicate entry; gather stakeholder acceptance evidence. |
| NFR-04: Configure operations without source changes | RTM NFR-04; signed SLA | WF-12 | Administrators can configure facility settings, rooms, programs, roles, and suspension rules through the application; gather stakeholder acceptance evidence. |
| NFR-05: Location-specific capacities, eligibility, schedules | RTM NFR-05; signed SLA | WF-12 | Capacity, schedules, program eligibility, and suspension rules are stored per facility; gather stakeholder acceptance evidence with two facilities. |
| NFR-06: Support future facilities with differing policies | RTM NFR-06; signed SLA | WF-12 | Facility-scoped records and the accessible-facility selector support independently configured locations; gather stakeholder acceptance evidence. |
| NFR-07: Reliable and continuously available during operating hours | RTM NFR-07 | No workflow yet | Hosted on Vercel and Supabase with documented backups. Still to do: uptime monitoring or a smoke test during check-in hours. |
| NFR-08: Prevent loss, duplication, corruption of records | RTM NFR-08; signed SLA | WF-04, WF-06 | Database constraints, row locks, history-preserving operations, and concurrency coverage protect operational records; gather stakeholder acceptance evidence. |
| NFR-09: Updates reflected consistently throughout system | RTM NFR-09 | WF-04, WF-06 | The Guest List and its bin list refetch every 5 seconds, so the storeroom tablet sees the door's check-in; other pages refetch after the user's own change and on focus. |
| NFR-10: Common operations respond quickly | RTM NFR-10 | No workflow yet | Response-time test with agreed thresholds |
| NFR-11: Peak-period check-ins do not degrade service | RTM NFR-11 | WF-03, WF-06 | Correctness under concurrent bin assignment is tested (`scripts/test-bin-concurrency.sh`); a timed test with two tablets at 6 PM is still needed. |
| NFR-12: Grows without major architectural redesign | RTM NFR-12 | No workflow yet | Scalability architecture review |
| NFR-18: Architecture is modular and maintainable | RTM NFR-18 | No workflow yet | Code/architecture review |
| NFR-19: Technical documentation supports maintenance | RTM NFR-19 | No workflow yet | Setup, deployment, staging/backups, schema, testing and auth are documented; final review before handover. |
| NFR-20: Staff with varied experience can use the system | RTM NFR-20 | WF-01, WF-02, WF-03 | Assisted usability review |
| NFR-21: Workflows are staff-assisted; guests need no device | RTM NFR-21; signed SLA | WF-01, WF-03 | Call-in and check-in are staff-operated workflows; gather stakeholder acceptance evidence with an assisted-use scenario. |
| NFR-22: Rule acknowledgements do not require electronic signing | RTM NFR-22; signed SLA | WF-01 | The application has no guest-facing electronic-signing prerequisite; gather stakeholder acceptance evidence for the paper/offline acknowledgement process. |
| FR-NTH-01: Identify and merge duplicate profiles | RTM FR-NTH-01; signed SLA | WF-02 | Duplicate list and merge exist; PR #130 also moves stays, programs and the survey, and asks for confirmation. |
| FR-NTH-02: Schedule activity days; show only today's activities | RTM FR-NTH-02; Milestone-1 Activity Tracking | WF-09 | Active recurring events are scheduled by weekday and only applicable events appear for the selected service date; gather acceptance evidence. |
| FR-NTH-03: Configure room accessibility and occupancy restrictions | RTM FR-NTH-03; issue #104 | WF-12 | Gender and capacity per room exist; accessibility attributes not started (nice-to-have; issue #104 "Revamp Rooms" has no description yet). |
| FR-NTH-04: Bin selection prioritizes prior usage and linen cleanliness | RTM FR-NTH-04; Milestone-1 Storage and Linen | WF-06 | Guest List orders never-used and least-recently-used bins first, using cleanliness as a tie-breaker; `workflow.test.ts` covers ordering. Gather acceptance evidence. |
| FR-NTH-05: Create, edit, remove shelter programs | RTM FR-NTH-05; signed SLA | WF-11 | Create, edit, and guarded deletion are available in the Partner Programs page; gather stakeholder acceptance evidence. |
| FR-NTH-06: Partner users submit reserved-placement info with limited access | RTM FR-NTH-06; Milestone-1 County initiative nice-to-have | No workflow yet | Not started (nice-to-have) |
| FR-NTH-07: Administrators modify guest intake surveys | RTM FR-NTH-07; Milestone-1 intake-survey note | WF-10 | Not started (nice-to-have) |
| FR-NTH-08: Advanced statistical, demographic, comparative reports | RTM FR-NTH-08; Milestone-1 Reporting measures | WF-13 | Delivered on the Reports page (comparison period, mean/median/mode, distributions, cohorts, gender, suspension follow-up); gather acceptance evidence. |
| FR-NTH-09: Geographic origin reports | RTM FR-NTH-09; Milestone-1 geographic map | WF-13 | Survey origins by county and state are listed; a map is not built. |
