# Workflow Traceability

**Project:** BVoA Facility Management Web App  
**Version:** 0.2
**Updated:** October 30, 2026
**Complements:** [REQUIREMENTS_TRACEABILITY_MATRIX.md](REQUIREMENTS_TRACEABILITY_MATRIX.md)

## Purpose

This document provides a bidirectional trace between operational workflows and the requirements defined in the RTM. It resolves GitHub issues **#28** (requirements-to-workflow and workflow-to-requirements tracing) and **#29** (tracking remaining features/workflows to be added, traced to their requirement/origin). Unlike the RTM, which maps each requirement to its verification plan, this document groups requirements into the end-to-end workflows that staff actually perform, making it easier to identify which workflows are complete, which are partially implemented, and which have not yet begun.

**How to maintain:** Update this document when (a) a workflow's steps, screens, or APIs change; (b) a PR that affects a workflow is merged; or (c) a GitHub issue related to a workflow is opened or closed. Keep the RTM as the authoritative source for requirement IDs and statuses; this document only references those IDs.

---

## Workflow catalogue

| Workflow ID | Workflow | Main steps | Screens / API | Requirements (RTM IDs) | Status |
|---|---|---|---|---|---|
| WF-01 | Call-in and Nightly Guest List | Show nightly list with guest search; search returns similar names with one-click add; create name-only profile when no match; auto-count as call-in; record callers who did not receive a space | Guest List (`/reservations`); `POST /api/facilities/{facilityId}/reservation-requests`; `GET /api/facilities/{facilityId}/reservations?serviceDate=YYYY-MM-DD` | FR-02, FR-03, FR-04, FR-05, NFR-02, NFR-03, NFR-21, NFR-22 | Implemented — pending acceptance |
| WF-02 | Guest Profile Management | Search existing guests; create and edit profiles; view activity history; manage program memberships and emergency contacts; identify potential duplicates and merge profiles; delete a profile | Guest Profile page; guest search; shelter program participation APIs | FR-01, FR-02, FR-NTH-01 | Implemented — pending acceptance |
| WF-03 | Two-Station Check-In | Front-entrance confirmation (entry authorization, profile link); storage-area confirmation (belongings deposited); display 0/2, 1/2, or Fully checked-in; flag discrepancy | `POST …/check-in/front-entrance`; `POST …/check-in/storage-area`; Guest List confirmation display | FR-08, NFR-02, NFR-21 | Implemented — pending acceptance |
| WF-04 | Reservation Status and Notes | Record outcome; add stay notes; change status (No-show, Cancelled Early, Cancelled Late, Left Early, Left Late); release space without deleting entry; logical removal from list | `PATCH …/reservations/{id}/status`; `PATCH …/reservations/{id}`; Guest List notes panel; Remove action | FR-06, FR-07, NFR-08, NFR-09 | Implemented — pending acceptance |
| WF-05 | No-Show and Late-Arrival Processing | 7:45 PM reserved-placement no-show (County initiative); 8:00 PM ordinary no-show; exclude approved late-arrival reasons (Education, Religion, Work) and Community Impact participants; apply distinct penalty treatment | Scheduled/manual processing service; `PATCH …/reservations/{id}/status` | FR-09, FR-10, FR-24, FR-26 | Planned — not verified |
| WF-06 | Storage Bin Assignment | Allocate physical bins to programs; select an available bin (ordered by longest unused) and see its program label; assign to reservation after front-entrance check-in; reassign; release on status change; reset linen counter on reassignment | Storage Bins page; Guest List bin selector; facility-scoped bin and program APIs | FR-16, FR-NTH-04 | Implemented — pending acceptance |
| WF-07 | Linen Tracking and Wash List | Record linen usage per bin; identify bins requiring washing; print daily wash list; bulk-mark all clean after laundering | Storage Bins page (issue #26, "later") | FR-17, FR-18 | Planned — not verified |
| WF-08 | Suspension Management | Initiate, view, and lift suspensions from a guest profile; record reason, period, notes, and return date; configure standard suspension rules; show active suspension indicators on the nightly list. Reservations for dates covered by an active suspension are blocked server-side. | Guest Profile suspension tab; Admin page; facility-scoped suspension API | FR-19, FR-20, FR-21, FR-22, FR-23 | In progress |
| WF-09 | Activity and Event Attendance | Record guest participation; view guest activity and attendance history; configure activity types and schedule days | Activity page; Guest List attendance panel; Guest Profile activity history | FR-11, FR-12, FR-13, FR-NTH-02 | In progress |
| WF-10 | Intake Survey Administration | Administer intake survey with actual questionnaire; record demographics and operational data; review/modify survey data per permissions; enforce role separation between administration and review | Guest Survey action (issue #21) | FR-28, FR-29, FR-30, FR-31, FR-NTH-07 | Planned — not verified |
| WF-11 | Program Management and Rules | Search program names and filter a unified internal/external program table; view participant enrollment and physical bin allocation/occupancy; create, edit, and delete programs; add/remove participants from guest profiles; apply program-specific reservation rules | Partner Programs page; Guest Profile page; Storage Bins page; shelter program, bin allocation, and participation APIs | FR-24, FR-25, FR-26, FR-27, FR-NTH-05 | In progress |
| WF-12 | Administrative Configuration | Configure basic facility settings (name, address, bin count, dinner cutoff), suspension rules, rooms (name, optional gender, and capacity), and staff roles/permissions. Rooms can be edited or deleted when unreferenced; current checked-in occupancy is visible in room list and details, and room assignment is optional from the Guest List and room details. Broader capacity management, activity types, program allocation, and location-specific policies remain outstanding. | Admin page; Rooms list/details, Guest List assignment, and room management API; facility configuration API; staff-role management API | FR-13, FR-14, FR-15, FR-20, FR-27, FR-36, FR-NTH-03, NFR-04, NFR-05, NFR-06, NFR-23 | In progress |
| WF-13 | Reporting | Select date ranges; generate reports (stays, repeat visits, occupancy, reservation outcomes, call-ins, activity participation); compare periods; geographic origin maps; distribution by nights stayed | Reports (not yet implemented as a dedicated screen) | FR-32, FR-33, FR-34, FR-35, FR-NTH-08, FR-NTH-09 | Planned — not verified |
| WF-14 | Authentication and Authorization | Staff password sign-in; server-side session management; CSRF protection; facility-scoped permission checks; role-based access control; staff/role/permission administration; least-privilege enforcement | Login; protected API routes; Admin role-management screen; `GuestSecurityTests` | FR-37, FR-38, NFR-13, NFR-14, NFR-15, NFR-16, NFR-17, FR-NTH-10 | In progress |

---

## Requirement to workflow

| Requirement ID | Requirement (short) | Status | Realised by workflow(s) |
|---|---|---|---|
| FR-01 | Create, view, edit guest profiles | Implemented — pending acceptance | WF-02 |
| FR-02 | Search guests; create name-only profile | Implemented — pending acceptance | WF-01, WF-02 |
| FR-03 | Attach signed documents; signed indicator | Planned — not verified | WF-01 |
| FR-04 | Record call-ins; maintain daily request list | Implemented — pending acceptance | WF-01 |
| FR-05 | Add guests to nightly list; create profile in same workflow | Implemented — pending acceptance | WF-01 |
| FR-06 | Record reservation outcome; see spaces available | Planned — not verified | WF-04 |
| FR-07 | Update notes, status, cancellations without deleting history | Implemented — pending acceptance | WF-04 |
| FR-08 | Record front-entrance and storage-area confirmations | Implemented — pending acceptance | WF-03 |
| FR-09 | Late arrivals; separate no-show processes | Planned — not verified | WF-04, WF-05 |
| FR-10 | Configurable reservation rules for program participants | Planned — not verified | WF-05, WF-11 |
| FR-11 | Record participation in services and activities | In progress | WF-09 |
| FR-12 | View guest activity and attendance histories | In progress | WF-09 |
| FR-13 | Configure additional activity and service types | Planned — not verified | WF-09, WF-12 |
| FR-14 | Support multiple shelter locations | Planned — not verified | WF-12 |
| FR-15 | Configure capacity, rooms, storage spaces | In progress — facility-scoped room listing with current checked-in occupancy, creation, editing, and deletion when there are no linked beds or stays; optional assignment of currently checked-in guests from the Guest List or room details; storage-space configuration remains outstanding | WF-12 |
| FR-16 | Assign, update, reassign storage bins | Implemented — pending acceptance | WF-06 |
| FR-17 | Record linen usage; identify linens requiring washing | Planned — not verified | WF-07 |
| FR-18 | Print wash list; bulk-mark linens clean | Planned — not verified | WF-07 |
| FR-19 | Record suspensions with reason and period | In progress | WF-08 |
| FR-20 | Configure and modify suspension rules | In progress | WF-08, WF-12 |
| FR-21 | See suspension info and earliest return date | In progress | WF-08 |
| FR-22 | Block reservations for suspended guests | Planned — not verified | WF-08 |
| FR-23 | Initiate suspension from guest profile | In progress | WF-08 |
| FR-24 | Support distinct program rules (Emergency, Community Impact, County) | Planned — not verified | WF-05, WF-11 |
| FR-25 | Program managers add/remove participants | Planned — not verified | WF-11 |
| FR-26 | Participants receive applicable reservation benefits | Planned — not verified | WF-05, WF-11 |
| FR-27 | Configure spaces allocated to designated programs | Planned — not verified | WF-11, WF-12 |
| FR-28 | Administer intake surveys; record demographics | Planned — not verified | WF-10 |
| FR-29 | Review/modify survey data per permissions | Planned — not verified | WF-10 |
| FR-30 | Intake supports accessibility needs and operational data | Planned — not verified | WF-10 |
| FR-31 | Separate permissions for survey admin vs review | Planned — not verified | WF-10 |
| FR-32 | Report on stays, repeat visits, occupancy | Planned — not verified | WF-13 |
| FR-33 | Report reservation outcomes, call-ins, actual stays | Planned — not verified | WF-13 |
| FR-34 | Report service and activity participation | Planned — not verified | WF-13 |
| FR-35 | Report selected date ranges | Planned — not verified | WF-13 |
| FR-36 | Assign roles to user accounts | In progress | WF-12, WF-14 |
| FR-37 | Restrict features by assigned roles/permissions | In progress | WF-14 |
| FR-38 | Support admin, staff, program-manager access levels | In progress | WF-14 |
| NFR-01 | Clear, intuitive interface with minimal training | Planned — not verified | WF-01, WF-02, WF-03 |
| NFR-02 | Minimize processing time for call-in, intake, check-in | Planned — not verified | WF-01, WF-03, WF-04 |
| NFR-03 | Avoid unnecessary entry; reuse existing information | Planned — not verified | WF-01, WF-02 |
| NFR-04 | Configure operations without source changes | In progress | WF-12 |
| NFR-05 | Location-specific capacities, eligibility, schedules | Planned — not verified | WF-12 |
| NFR-06 | Support future facilities with differing policies | Planned — not verified | WF-12 |
| NFR-07 | Reliable and continuously available during operating hours | Planned — not verified | No workflow yet |
| NFR-08 | Prevent loss, duplication, corruption of records | Planned — not verified | WF-04, WF-06 |
| NFR-09 | Updates reflected consistently throughout system | Planned — not verified | WF-04, WF-06 |
| NFR-10 | Common operations respond quickly | Planned — not verified | No workflow yet |
| NFR-11 | Peak-period check-ins do not degrade service | Planned — not verified | WF-03, WF-06 |
| NFR-12 | Grows without major architectural redesign | Planned — not verified | No workflow yet |
| NFR-13 | Protect sensitive guest information | In progress | WF-14 |
| NFR-14 | Administrative functions use RBAC | In progress | WF-12, WF-14 |
| NFR-15 | Users receive only appropriate functions/data | In progress | WF-14 |
| NFR-16 | Sensitive surveys, suspensions, reports obey permissions | In progress | WF-08, WF-10, WF-13 |
| NFR-17 | Authenticated sessions resist unauthorized access | Implemented — pending acceptance | WF-14 |
| NFR-18 | Architecture is modular and maintainable | Planned — not verified | No workflow yet |
| NFR-19 | Technical documentation supports maintenance | Implemented — pending acceptance | No workflow yet |
| NFR-20 | Staff with varied experience can use the system | Planned — not verified | WF-01, WF-02, WF-03 |
| NFR-21 | Workflows are staff-assisted; guests need no device | Planned — not verified | WF-01, WF-03 |
| NFR-22 | Rule acknowledgements do not require electronic signing | Planned — not verified | WF-01 |
| NFR-23 | New services, fields, programs, rules without major redevelopment | In progress | WF-12 |
| FR-NTH-01 | Identify and merge duplicate profiles | In progress | WF-02 |
| FR-NTH-02 | Schedule activity days; show only today's activities | Planned — not verified | WF-09 |
| FR-NTH-03 | Configure room accessibility and occupancy restrictions | Planned — not verified | WF-12 |
| FR-NTH-04 | Bin selection prioritizes prior usage and linen cleanliness | Planned — not verified | WF-06 |
| FR-NTH-05 | Create, edit, remove shelter programs | In progress — unified Partner Programs page supports search, status filtering, create, edit, and guarded deletion | WF-11 |
| FR-NTH-06 | Partner users submit reserved-placement info with limited access | Planned — not verified | No workflow yet |
| FR-NTH-07 | Administrators modify guest intake surveys | Planned — not verified | WF-10 |
| FR-NTH-08 | Advanced statistical, demographic, comparative reports | Planned — not verified | WF-13 |
| FR-NTH-09 | Geographic origin reports | Planned — not verified | WF-13 |
| FR-NTH-10 | Manage roles and individual permissions | In progress | WF-12, WF-14 |

---

## Remaining features and workflows

| Feature / workflow | Origin | Related WF | Next step |
|---|---|---|---|
| Guest Profile editing (more editable fields) | Issue #20; FR-01 | WF-02 | Profile foundation is merged; gather acceptance evidence and identify any remaining fields. |
| Guest Search Buttons (Profile, Suspension, Third Party Verification Letter, Emergency Contacts, Survey, Merge, Delete) | Issue #21; FR-01, FR-19, FR-23, FR-28, FR-NTH-01 | WF-02, WF-08, WF-10 | Profile, suspension, emergency-contact, and merge actions are available. Verification letters and intake surveys remain outstanding. |
| Missing guest profile name fields (preferred, middle); search by any three names | Issue #22; FR-01, FR-02 | WF-02 | Preferred and middle names are delivered; verify the intended multi-name search acceptance case. |
| Guest event attendance tracking per guest | Issue #23; FR-11, FR-12 | WF-09 | Activity recording and profile history are available; gather acceptance evidence. |
| Log activity (Shower, Laundry, Movie, Art) via Guest List | Issue #24; FR-11 | WF-09 | Guest List attendance panel is available; gather acceptance evidence. |
| Activity/Event page makeover (edit events, view prior events) | Issue #25; FR-11, FR-13, FR-NTH-02 | WF-09 | Not started — design needed |
| Storage bins available on the Guest List | Issue #26; FR-16 | WF-06 | Delivered; gather acceptance evidence for assignment, reassignment, and release behavior. |
| Admin page + admin tools (suspension rules, basic configuration) | Issue #27; FR-13, FR-15, FR-20, FR-27, FR-36 | WF-08, WF-11, WF-12 | Facility settings, suspension rules, and staff-role administration are available. Resource, program, and activity configuration remain outstanding. |
| Tablet layout support | Issue #30; NFR-01, NFR-20 | WF-01, WF-03 | Not started — design needed |
| FR-03: Attach signed documents; signed indicator | RTM FR-03; Milestone-1 Call-In | WF-01 | Not started |
| FR-06: Record reservation outcome; see spaces available | RTM FR-06; Milestone-1 Emergency shelter | WF-04 | Not started |
| FR-09: Late arrivals; separate no-show processes | RTM FR-09; Milestone-1 No-Show Processing | WF-04, WF-05 | Not started |
| FR-10: Configurable reservation rules for program participants | RTM FR-10; Milestone-1 Program-Specific Rules | WF-05, WF-11 | Not started |
| FR-12: View guest activity and attendance histories | RTM FR-12 | WF-09 | Profile attendance history is available; gather acceptance evidence, including guest isolation. |
| FR-13: Configure additional activity and service types | RTM FR-13; Milestone-1 Activity Tracking | WF-09, WF-12 | Not started |
| FR-14: Support multiple shelter locations | RTM FR-14 | WF-12 | Not started |
| FR-15: Configure capacity, rooms, storage spaces | RTM FR-15; Rooms list/details and room management API | WF-12 | Room list/create/details with gender and capacity; current-stay assignment is optional; storage-space configuration remains |
| FR-17: Record linen usage; identify linens requiring washing | RTM FR-17; Milestone-1 Storage and Linen | WF-07 | Not started |
| FR-18: Print wash list; bulk-mark linens clean | RTM FR-18; Milestone-1 Storage and Linen | WF-07 | Not started |
| FR-19: Record suspensions with reason and period | RTM FR-19; Milestone-1 Guest Profile and Intake | WF-08 | Guest-profile suspension creation and history are available; gather acceptance evidence. |
| FR-20: Configure and modify suspension rules | RTM FR-20 | WF-08, WF-12 | Admin-managed suspension rules are available; gather authorization and rule-effect evidence. |
| FR-21: See suspension info and earliest return date | RTM FR-21; Milestone-1 Call-In | WF-08 | Suspension details and return date are available in the profile and nightly-list indicator; gather acceptance evidence. |
| FR-22: Block reservations for suspended guests | RTM FR-22; Milestone-1 Call-In | WF-08 | Not started |
| FR-23: Initiate suspension from guest profile | RTM FR-23; Milestone-1 Guest Profile and Intake | WF-08 | Available from the guest-profile suspension tab; gather acceptance evidence. |
| FR-24: Support distinct program rules | RTM FR-24; Milestone-1 Program-Specific Rules | WF-05, WF-11 | Not started |
| FR-25: Program managers add/remove participants | RTM FR-25 | WF-11 | Not started |
| FR-26: Participants receive applicable reservation benefits | RTM FR-26; Milestone-1 Program-Specific Rules | WF-05, WF-11 | Not started |
| FR-27: Configure spaces allocated to designated programs | RTM FR-27; Milestone-1 County initiative | WF-11, WF-12 | Not started |
| FR-28: Administer intake surveys; record demographics | RTM FR-28; Milestone-1 Guest Profile and Intake | WF-10 | Not started |
| FR-29: Review/modify survey data per permissions | RTM FR-29 | WF-10 | Not started |
| FR-30: Intake supports accessibility needs and operational data | RTM FR-30; Milestone-1 Guest Profile and Intake | WF-10 | Not started |
| FR-31: Separate permissions for survey admin vs review | RTM FR-31; Milestone-1 privacy-sensitive note | WF-10 | Not started |
| FR-32: Report on stays, repeat visits, occupancy | RTM FR-32; Milestone-1 Reporting | WF-13 | Not started |
| FR-33: Report reservation outcomes, call-ins, actual stays | RTM FR-33; Milestone-1 Reporting | WF-13 | Not started |
| FR-34: Report service and activity participation | RTM FR-34; Milestone-1 Reporting | WF-13 | Not started |
| FR-35: Report selected date ranges | RTM FR-35; Milestone-1 Reporting | WF-13 | Not started |
| NFR-01: Clear, intuitive interface with minimal training | RTM NFR-01; Milestone-1 "too click-heavy" | WF-01, WF-02, WF-03 | Ongoing usability review |
| NFR-02: Minimize processing time for call-in, intake, check-in | RTM NFR-02; Milestone-1 rapid call-in | WF-01, WF-03, WF-04 | Timed workflow test needed |
| NFR-03: Avoid unnecessary entry; reuse existing information | RTM NFR-03; Milestone-1 one-click add/search | WF-01, WF-02 | Workflow-step review |
| NFR-05: Location-specific capacities, eligibility, schedules | RTM NFR-05 | WF-12 | Two-location configuration test |
| NFR-06: Support future facilities with differing policies | RTM NFR-06 | WF-12 | Architecture/configuration review |
| NFR-07: Reliable and continuously available during operating hours | RTM NFR-07 | No workflow yet | Availability/operational smoke-test evidence |
| NFR-08: Prevent loss, duplication, corruption of records | RTM NFR-08 | WF-04, WF-06 | Validation, constraint, and regression tests |
| NFR-09: Updates reflected consistently throughout system | RTM NFR-09 | WF-04, WF-06 | Verify consistency after a user's own mutation. The SPA does not poll or push other staff members' changes; data is cached for 60 seconds and is refetched on later navigation, focus, or reconnect. |
| NFR-10: Common operations respond quickly | RTM NFR-10 | No workflow yet | Response-time test with agreed thresholds |
| NFR-11: Peak-period check-ins do not degrade service | RTM NFR-11 | WF-03, WF-06 | Concurrent/volume check-in test |
| NFR-12: Grows without major architectural redesign | RTM NFR-12 | No workflow yet | Scalability architecture review |
| NFR-18: Architecture is modular and maintainable | RTM NFR-18 | No workflow yet | Code/architecture review |
| NFR-19: Technical documentation supports maintenance | RTM NFR-19 | No workflow yet | Documentation completeness review |
| NFR-20: Staff with varied experience can use the system | RTM NFR-20 | WF-01, WF-02, WF-03 | Assisted usability review |
| NFR-21: Workflows are staff-assisted; guests need no device | RTM NFR-21 | WF-01, WF-03 | No-guest-device workflow test |
| NFR-22: Rule acknowledgements do not require electronic signing | RTM NFR-22; Milestone-1 signed-forms indicator | WF-01 | Paper/offline acknowledgement test |
| FR-NTH-01: Identify and merge duplicate profiles | RTM FR-NTH-01; Milestone-1 duplicate detection | WF-02 | Duplicate list and merge action exist on the profile page; gather history-preservation acceptance evidence. |
| FR-NTH-02: Schedule activity days; show only today's activities | RTM FR-NTH-02; Milestone-1 Activity Tracking | WF-09 | Not started (nice-to-have) |
| FR-NTH-03: Configure room accessibility and occupancy restrictions | RTM FR-NTH-03 | WF-12 | Not started (nice-to-have) |
| FR-NTH-04: Bin selection prioritizes prior usage and linen cleanliness | RTM FR-NTH-04; Milestone-1 Storage and Linen | WF-06 | Not started (nice-to-have) |
| FR-NTH-05: Create, edit, remove shelter programs | RTM FR-NTH-05 | WF-11 | Not started (nice-to-have) |
| FR-NTH-06: Partner users submit reserved-placement info with limited access | RTM FR-NTH-06; Milestone-1 County initiative nice-to-have | No workflow yet | Not started (nice-to-have) |
| FR-NTH-07: Administrators modify guest intake surveys | RTM FR-NTH-07; Milestone-1 intake-survey note | WF-10 | Not started (nice-to-have) |
| FR-NTH-08: Advanced statistical, demographic, comparative reports | RTM FR-NTH-08; Milestone-1 Reporting measures | WF-13 | Not started (nice-to-have) |
| FR-NTH-09: Geographic origin reports | RTM FR-NTH-09; Milestone-1 geographic map | WF-13 | Not started (nice-to-have) |
