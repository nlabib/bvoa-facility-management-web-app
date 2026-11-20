# Requirements Traceability Matrix (RTM)

**Project:** BVoA Facility Management Web App  
**Version:** 1.0
**Updated:** November 20, 2026
**Status convention:** `Planned — not verified` means the requirement is in the approved working baseline but has not yet been verified as delivered. `Implemented — pending acceptance` means code and targeted automated evidence exist, but release/feature acceptance remains outstanding.

## Purpose and scope

This matrix traces the signed functional requirements (FRs), non-functional requirements (NFRs), and explicitly optional nice-to-have requirements (FR-NTHs) to the project scope, supporting business rules, and a future acceptance-test identifier. It is a planning and verification artifact; it does **not** claim that listed features already exist.

The intended core deliverable is the full set of FR-01 through FR-38 and NFR-01 through NFR-23 in the signed agreement: guest management and intake, nightly call-in/reservation/check-in, storage and linen handling, suspensions, programs, surveys, reporting, and role-based access. Only FR-NTH-01 through FR-NTH-10 are optional. Every acceptance test must use fictional or sanitized guest data, consistent with [TESTING.md](TESTING.md).

## Trace sources

| Source ID | Source | How it is used |
| --- | --- | --- |
| SRC-01 | Signed Service Level Agreement v1.1, dated October 30, 2026 | Authoritative FR, NFR, nice-to-have identifiers, scope, and milestones. |
| SRC-02 | [Milestone-1_Feedback.md](Milestone-1_Feedback.md) | Operational rules, workflow details, exceptions, and reporting measures. |
| SRC-03 | [README.md](../README.md) | Product purpose and planned technology architecture. |
| SRC-04 | [TESTING.md](TESTING.md) | Acceptance-test process, privacy constraints, and evidence expectations. |
| SRC-05 | [DEPLOYMENT.md](DEPLOYMENT.md) | Deployment architecture and configuration constraints. |
| SRC-06 | [AUTHENTICATION_AND_AUTHORIZATION.md](AUTHENTICATION_AND_AUTHORIZATION.md) | Implemented Supabase-authenticated, configurable facility-authorization design. |

Workflow-level tracing (requirement ↔ workflow) and the list of remaining features with their origins live in [WORKFLOW_TRACEABILITY.md](WORKFLOW_TRACEABILITY.md).

## Baseline update — November 17, 2026

The signed Service Level Agreement v1.1 is the requirements baseline for this repository. It supersedes draft requirements and prior informal scope classifications. All numbered FRs and NFRs are committed scope; only the separately numbered FR-NTH items are nice-to-have work. The agreement's final-delivery date is December 12, 2026.

## Implementation update — November 17, 2026

The project now has protected API routes, Supabase Auth sign-in, bearer-token verification, and facility-scoped authorization. `GuestSecurityTests` provides automated evidence for unauthenticated rejection, authenticated reads and mutations, verified-token access, and facility isolation; see [TESTING.md](TESTING.md).

The configurable authorization database model (roles, permissions, role permissions, facility assignments, and individual facility overrides) is present. Guest and reservation operations use facility-scoped permission checks. Administrators can now create, edit, and remove staff roles; create staff accounts; and update staff-role assignments for a facility. Resource and sensitive-workflow authorization coverage is still incomplete, so the related requirements remain `In progress`.

The reservation and Guest List foundation is implemented: a name-only request is
separate from a guest profile, a reservation retains the nightly operational
record, PostgreSQL partial unique indexes prevent concurrent active-bin
collisions, and front-entrance/storage-area confirmations are independently
retained. The date-driven Guest List supports guest search/creation, duplicate
prevention, linked profiles, notes, status changes, printed output, logical
removal, and bin selection by public bin label. Guest profiles now support
middle/preferred names, activity-history viewing, suspension history and
creation/lifting, and duplicate-profile merging. Staff can record attendance
from the Guest List and review activity history; administrators can manage
basic facility settings, suspension rules, staff roles, and storage-bin
inventory. Recent work also adds facility selection, room management,
partner-program management and enrollment, program-aware bin allocation,
intake-survey APIs, and facility reporting. The implementation and acceptance
evidence for each requirement must still be verified against the status in this
matrix.

## Implementation update — November 20, 2026

Recent merged work added administrator-managed recurring events (active state, weekday schedules, manual or automatic attendance, and retained attendance history). The Activity and Guest List workflows now use those facility-specific events rather than a hard-coded activity list. This implements the configuration portion of FR-13 and the scheduling portion of FR-NTH-02, pending the listed authorization and acceptance tests.

The Storage Bins/Linens screen now supports a printable wash list and bulk marking of available bins as clean. Guest List bin choices prioritize clean linens and then the least-recently-used bin. These changes implement FR-18 and FR-NTH-04 in code, with acceptance evidence still required.

Intake survey entry, safe profile updates, survey-origin reporting, expanded facility-report totals, and event-attendance reporting were also merged. The survey and reporting requirements remain in progress until their role-boundary and end-to-end acceptance cases are executed.

## Status values

| Value | Meaning |
| --- | --- |
| Planned — not verified | Requirement is recorded; no acceptance evidence is linked yet. |
| In progress | Design or implementation has begun; verification is outstanding. |
| Implemented — pending acceptance | Implementation is believed complete; acceptance evidence is still needed. |
| Accepted | Acceptance criteria and applicable automated checks have passed and evidence is linked. |
| Deferred | Intentionally outside the current release; record the decision and reason. |

## Functional requirements

| ID | Requirement / concise acceptance outcome | Delivery scope | Business-rule trace | Planned verification | Status |
| --- | --- | --- | --- | --- | --- |
| FR-01 | Authorized users can create, view, and edit guest profiles. | Core | SRC-01; SRC-02 Guest Profile and Intake; SRC-06 | AT-FR-01 profile CRUD and denied-access test | Implemented — pending acceptance |
| FR-02 | Staff can search existing guests and create a name-only profile to complete later. | Core | SRC-02 Call-In workflow; Guest Profile and Intake | AT-FR-02 matching search, rapid name-only creation, later completion | Implemented — pending acceptance |
| FR-03 | Staff can attach signed documents and see whether required forms are signed. | Core | SRC-02 Call-In workflow | AT-FR-03 attach, retrieve, and signed-indicator test | Planned — not verified |
| FR-04 | Staff can record shelter call-ins and maintain a daily request list. | Core | SRC-02 Call-In workflow | AT-FR-04 call-in creation and daily-list test | Implemented — pending acceptance |
| FR-05 | Staff can add searched guests to the nightly list, creating a profile in the same workflow when needed. | Core | SRC-02 Call-In workflow | AT-FR-05 existing/new guest nightly-list workflow | Implemented — pending acceptance |
| FR-06 | Staff can record reservation outcome and see spaces available at each location. | Core | SRC-02 Emergency shelter; SRC-01 FR-14 | AT-FR-06 outcome and per-location capacity test | Planned — not verified |
| FR-07 | Staff can update notes, check-in status, cancellations, no-shows, and early departures without deleting reservation history. | Core | SRC-02 Call-In workflow | AT-FR-07 status changes, released space, retained history | Implemented — pending acceptance |
| FR-08 | Staff can record distinct front-entrance and storage-area check-in confirmations. | Core | SRC-02 Check-In and Safety | AT-FR-08 station confirmations and discrepancy indicator | Implemented — pending acceptance |
| FR-09 | The system supports approved late arrivals and separate ordinary/reserved-placement no-show processes. | Core | SRC-02 No-Show Processing; Call-In workflow | AT-FR-09 late exceptions, 7:45 reserved and 8:00 ordinary paths | Planned — not verified |
| FR-10 | The system supports configurable reservation rules for program participants with special benefits. | Core | SRC-02 Program-Specific Operating Rules | AT-FR-10 program-rule application test | Planned — not verified |
| FR-11 | Staff can record participation in services and activities. | Core | SRC-01 | AT-FR-11 activity recording and invalid-entry test; activity screen and Guest List attendance panel | Implemented — pending acceptance |
| FR-12 | Staff can view guest activity and attendance histories. | Core | SRC-01; SRC-04 activity scenarios | AT-FR-12 history accuracy and guest-isolation test; `ActivityHistoryTests` targeted evidence | Implemented — pending acceptance |
| FR-13 | Administrators can configure additional activity and service types. | Core | SRC-01 | AT-FR-13 authorized activity-type configuration; facility-managed recurring-event controls | Implemented — pending acceptance |
| FR-14 | The system supports multiple shelter locations. | Core | SRC-01; SRC-05 architecture | AT-FR-14 location-specific data and capacity test; facility selector and facility-scoped RPCs | Implemented — pending acceptance |
| FR-15 | Administrators can configure capacity, rooms, and storage spaces. | Core | SRC-02 Storage and Linen | AT-FR-15 authorized resource configuration test; storage-bin inventory management is implemented | In progress |
| FR-16 | Staff can assign, update, and reassign guest storage bins. | Core | SRC-02 Storage and Linen | AT-FR-16 assignment, reassignment, and availability test | Implemented — pending acceptance |
| FR-17 | Staff can record linen usage and identify linens requiring washing. | Core | SRC-02 Storage and Linen | AT-FR-17 counter/threshold and reassignment-reset test; storage-bin inventory and cleaning-state updates | Implemented — pending acceptance |
| FR-18 | Staff can print a wash list and bulk-mark linens clean after laundering. | Core | SRC-02 Storage and Linen | AT-FR-18 printable list and bulk-clean test; Storage Bins/Linens print and clean-all controls | Implemented — pending acceptance |
| FR-19 | Staff can record suspensions with reason and applicable period. | Core | SRC-02 Guest Profile and Intake | AT-FR-19 suspension creation and audit-visible details; `GuestSuspensionTests` targeted evidence | Implemented — pending acceptance |
| FR-20 | Administrators can configure and modify suspension rules. | Core | SRC-01 | AT-FR-20 authorization and rule-change effect test; facility rule configuration and suspension tests | Implemented — pending acceptance |
| FR-21 | Authorized users can see suspension information and earliest return date. | Core | SRC-02 Call-In workflow | AT-FR-21 suspension display and date calculation test; `GuestSuspensionTests` targeted evidence | Implemented — pending acceptance |
| FR-22 | Suspended guests cannot receive reservations when ineligible. | Core | SRC-02 Call-In workflow | AT-FR-22 blocked add action/server-side denial test; `GuestSuspensionTests` targeted evidence | Implemented — pending acceptance |
| FR-23 | Staff can initiate a suspension directly from a guest profile. | Core | SRC-02 Guest Profile and Intake | AT-FR-23 profile-level suspension action test; `GuestSuspensionTests` targeted evidence | Implemented — pending acceptance |
| FR-24 | The system supports Emergency Shelter, Community Impact, and County initiative programs with distinct rules. | Core | SRC-01 | AT-FR-24 rule differentiation, including Community Impact exception | In progress |
| FR-25 | Program managers can add/remove participants in assigned programs. | Core | SRC-01 | AT-FR-25 program-manager authorization and membership test; permission-gated program-membership controls | Implemented — pending acceptance |
| FR-26 | Participants are associated with programs and receive their applicable reservation benefits. | Core | SRC-01 | AT-FR-26 membership-to-benefit integration test | In progress |
| FR-27 | Administrators can configure spaces allocated to designated programs. | Core | SRC-01 | AT-FR-27 allocation configuration and release-time test; program and bin-allocation controls | Implemented — pending acceptance |
| FR-28 | Authorized users can administer intake surveys and record demographics. | Core | SRC-01 | AT-FR-28 survey completion and persistence test | In progress |
| FR-29 | Staff can review/modify previously collected survey data as their permissions allow. | Core | SRC-01 | AT-FR-29 permitted and denied survey review/edit tests | In progress |
| FR-30 | Intake supports operationally relevant information, including accessibility needs. | Core | SRC-01 | AT-FR-30 accessibility and required questionnaire data test | In progress |
| FR-31 | Permissions are separate for survey administration and completed-response review. | Core | SRC-01 | AT-FR-31 role-separation authorization test | In progress |
| FR-32 | Users can report on stays, repeat visits, and occupancy. | Core | SRC-01 | AT-FR-32 report data/authorization test | In progress |
| FR-33 | Users can report reservation outcomes, call-ins, and actual stays. | Core | SRC-01 | AT-FR-33 report reconciliation test; facility reporting summary | Implemented — pending acceptance |
| FR-34 | Users can report service and activity participation. | Core | SRC-01 | AT-FR-34 activity-report accuracy test; activity totals and types in facility reporting | Implemented — pending acceptance |
| FR-35 | Users can report selected date ranges. | Core | SRC-01 | AT-FR-35 date-boundary/range test; reporting date-range interface | Implemented — pending acceptance |
| FR-36 | Administrators can assign roles to user accounts. | Core | SRC-01; SRC-06 | AT-FR-36 role-assignment UI/API and effect test; `StaffManagementTests` targeted evidence | Implemented — pending acceptance |
| FR-37 | Features and guest information are restricted by assigned roles/permissions. | Core | SRC-01; SRC-02 baseline employee visibility; SRC-06 | AT-FR-37 facility-permission authorization matrix test; `GuestSecurityTests` and facility-authorization contract test | Implemented — pending acceptance |
| FR-38 | The system supports administrator, staff, and program-manager access levels. | Core | SRC-01; SRC-06 | AT-FR-38 configured representative-role access test; data-driven staff-role management | Implemented — pending acceptance |

## Non-functional requirements

| ID | Requirement / measurable acceptance focus | Delivery scope | Business-rule trace | Planned verification | Status |
| --- | --- | --- | --- | --- | --- |
| NFR-01 | Interface is clear and intuitive for routine staff/volunteer work with minimal training. | Core | SRC-01; SRC-02 prototype too click-heavy feedback | AT-NFR-01 task-based usability review | Planned — not verified |
| NFR-02 | Call-in, intake, and check-in workflows minimize processing time, especially for returning guests. | Core | SRC-02 rapid call-in workflow | AT-NFR-02 timed returning-guest workflow | Planned — not verified |
| NFR-03 | Avoid unnecessary entry/navigation; retrieve and reuse existing information. | Core | SRC-01; SRC-02 one-click add/search | AT-NFR-03 workflow-step review; guest search and profile reuse in the nightly-list workflow | Implemented — pending acceptance |
| NFR-04 | Administrators can configure operations without source changes. | Core | SRC-01; SRC-06 | AT-NFR-04 configuration-change test; facility, room, program, and role configuration screens | Implemented — pending acceptance |
| NFR-05 | Location-specific capacities, eligibility, schedules, and policies are supported. | Core | SRC-01; SRC-02 program rules | AT-NFR-05 two-location configuration test; facility-scoped capacity, schedule, program, and suspension settings | Implemented — pending acceptance |
| NFR-06 | Supports future facilities with differing capacities, populations, services, and policies. | Core | SRC-01 | AT-NFR-06 architecture/configuration review; facility selector and facility-scoped data model | Implemented — pending acceptance |
| NFR-07 | Remains reliable and continuously available during operating hours. | Core | SRC-01 | AT-NFR-07 availability/operational smoke-test evidence | Planned — not verified |
| NFR-08 | Prevents unintended loss, duplication, or corruption of operational records. | Core | SRC-01; SRC-04 | AT-NFR-08 validation, constraint, and regression tests; database constraints, locks, and concurrency coverage | Implemented — pending acceptance |
| NFR-09 | Updates are reflected consistently throughout the system. | Core | SRC-01 | AT-NFR-09 cross-view consistency test | Planned — not verified |
| NFR-10 | Common real-time operations respond quickly enough for staff interaction. | Core | SRC-01 | AT-NFR-10 response-time test with agreed thresholds | Planned — not verified |
| NFR-11 | Multiple peak-period check-ins do not significantly degrade service. | Core | SRC-01 | AT-NFR-11 concurrent/volume check-in test | Planned — not verified |
| NFR-12 | Grows in operational data and users without major architectural redesign. | Core | SRC-01; SRC-03 | AT-NFR-12 scalability architecture review | Planned — not verified |
| NFR-13 | Sensitive guest information is protected from unauthorized disclosure. | Core | SRC-01; SRC-06 | AT-NFR-13 data-access/security test; authenticated, facility-scoped RPC boundary | Implemented — pending acceptance |
| NFR-14 | Administrative/configuration functions use role-based access control. | Core | SRC-01; SRC-06 | AT-NFR-14 denied non-admin access test; permission-gated configuration RPCs | Implemented — pending acceptance |
| NFR-15 | Users receive only functions/data appropriate to their responsibilities. | Core | SRC-01; SRC-06 | AT-NFR-15 least-privilege role test; facility role and direct-override model | Implemented — pending acceptance |
| NFR-16 | Sensitive surveys, suspensions, and reports obey assigned permissions. | Core | SRC-01; SRC-06 | AT-NFR-16 sensitive-resource authorization test; distinct survey, reporting, and facility permissions | Implemented — pending acceptance |
| NFR-17 | Authenticated sessions and protected resources resist unauthorized access. | Core | SRC-01; SRC-03; SRC-06 | AT-NFR-17 session/protected-route security test; `GuestSecurityTests` pass | Implemented — pending acceptance |
| NFR-18 | Architecture is modular and maintainable. | Core | SRC-01; SRC-03 | AT-NFR-18 code/architecture review | Planned — not verified |
| NFR-19 | Technical documentation supports maintenance and troubleshooting. | Core | SRC-01; SRC-03–06 | AT-NFR-19 documentation completeness review | Implemented — pending acceptance |
| NFR-20 | Staff/volunteers with varied technical experience can use the system. | Core | SRC-01 | AT-NFR-20 assisted usability review | Planned — not verified |
| NFR-21 | Workflows are staff-assisted; guests need no personal technology. | Core | SRC-01 | AT-NFR-21 no-guest-device workflow test; all operational routes are staff-facing | Implemented — pending acceptance |
| NFR-22 | Rule acknowledgements do not require electronic/online guest signing. | Core | SRC-01; SRC-02 signed-forms indicator | AT-NFR-22 paper/offline acknowledgement test; no guest-facing signing flow is required by the application | Implemented — pending acceptance |
| NFR-23 | New services, fields, facility types, programs, and rules can be introduced without major redevelopment. | Core | SRC-01; SRC-06 | AT-NFR-23 extensibility design review | In progress |

## Nice-to-have requirements

These items are explicitly optional. Promote an item to a committed release scope only through a documented team decision; otherwise retain it as `Deferred` when the release is baselined.

| ID | Requirement / concise acceptance outcome | Delivery scope | Business-rule trace | Planned verification | Status |
| --- | --- | --- | --- | --- | --- |
| FR-NTH-01 | Staff can identify and merge duplicate profiles. | Nice-to-have | SRC-01; SRC-02 duplicate detection | AT-NTH-01 duplicate merge/history-preservation test; suspension-transfer coverage in `GuestSuspensionTests` | Implemented — pending acceptance |
| FR-NTH-02 | Administrators can schedule activity days and show only today’s activities. | Nice-to-have | SRC-01; SRC-02 Activity Tracking | AT-NTH-02 schedule-driven activity display test; recurring facility-event scheduling | Implemented — pending acceptance |
| FR-NTH-03 | Administrators can configure room accessibility and occupancy restrictions. | Nice-to-have | SRC-01 | AT-NTH-03 room-attribute configuration test | Planned — not verified |
| FR-NTH-04 | Storage-bin selection prioritizes prior usage and linen cleanliness. | Nice-to-have | SRC-01; SRC-02 Storage and Linen | AT-NTH-04 ordered-bin recommendation test; Guest List clean-first, least-recently-used ordering | Implemented — pending acceptance |
| FR-NTH-05 | Administrators can create, edit, and remove shelter programs. | Nice-to-have | SRC-01 | AT-NTH-05 program lifecycle/authorization test; Partner Programs create, edit, and guarded deletion controls | Implemented — pending acceptance |
| FR-NTH-06 | Partner users can submit reserved-placement information without broad profile/history access. | Nice-to-have | SRC-01; SRC-02 separate partner possibility | AT-NTH-06 partner least-privilege test | Planned — not verified |
| FR-NTH-07 | Administrators can modify guest intake surveys. | Nice-to-have | SRC-01; SRC-02 intake-survey note | AT-NTH-07 survey-version/configuration test | Planned — not verified |
| FR-NTH-08 | Users can create advanced statistical, demographic, historical, and comparative reports. | Nice-to-have | SRC-01; SRC-02 Reporting measures | AT-NTH-08 advanced-calculation report test | Planned — not verified |
| FR-NTH-09 | Users can create geographic origin reports. | Nice-to-have | SRC-01; SRC-02 geographic map | AT-NTH-09 geographic-report data/permission test | Planned — not verified |
| FR-NTH-10 | Administrators can manage roles and individual permissions. | Nice-to-have | SRC-01; SRC-06 | AT-NTH-10 role/permission lifecycle UI/API test; `StaffManagementTests` targeted evidence | Implemented — pending acceptance |

## Release-gate checklist

Before marking a requirement `Accepted`, link the evidence (PR, test record, screenshot with fictional data, or automated-test result) in the relevant row or issue and confirm:

- The related acceptance test passed, including invalid and unauthorized scenarios where applicable.
- Applicable frontend build/lint and backend tests were run per [TESTING.md](TESTING.md), with known failures recorded rather than ignored.
- Privacy-sensitive information, credentials, and real guest data are absent from evidence.
- Interactions with nightly-list status, program rules, storage, suspensions, and permissions were regression-tested when affected.
- Any requirement outside the final deliverable is marked `Deferred` with an owner and decision date.
