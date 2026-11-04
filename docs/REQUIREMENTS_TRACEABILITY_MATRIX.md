# Requirements Traceability Matrix (RTM)

**Project:** BVoA Facility Management Web App  
**Version:** 0.3
**Updated:** October 30, 2026
**Status convention:** `Planned — not verified` means the requirement is in the approved working baseline but has not yet been verified as delivered. `Implemented — pending acceptance` means code and targeted automated evidence exist, but release/feature acceptance remains outstanding.

## Purpose and scope

This matrix traces the supplied functional requirements (FRs), non-functional requirements (NFRs), and explicitly optional nice-to-have requirements (FR-NTHs) to the project scope, supporting business rules, and a future acceptance-test identifier. It is a planning and verification artifact; it does **not** claim that listed features already exist.

The intended core deliverable is the daily shelter workflow: guest management and intake, nightly call-in/reservation/check-in, storage and linen handling, suspensions, and collection of guest data. Reporting, broad administrative configuration, and expanded role/program features remain traceable but are conditional on project capacity unless the team explicitly promotes them. Every acceptance test must use fictional or sanitized guest data, consistent with [TESTING.md](TESTING.md).

## Trace sources

| Source ID | Source | How it is used |
| --- | --- | --- |
| SRC-01 | Drafted Software Requirements | Authoritative FR, NFR, and nice-to-have identifiers and statements. |
| SRC-02 | [Milestone-1_Feedback.md](Milestone-1_Feedback.md) | Operational rules, workflow details, exceptions, and reporting measures. |
| SRC-03 | [README.md](../README.md) | Product purpose and planned technology architecture. |
| SRC-04 | [TESTING.md](TESTING.md) | Acceptance-test process, privacy constraints, and evidence expectations. |
| SRC-05 | [DEPLOYMENT.md](DEPLOYMENT.md) | Deployment architecture and configuration constraints. |
| SRC-06 | [AUTHENTICATION_AND_AUTHORIZATION.md](AUTHENTICATION_AND_AUTHORIZATION.md) | Implemented browser-session, CSRF, and configurable facility-authorization design. |

Workflow-level tracing (requirement ↔ workflow) and the list of remaining features with their origins live in [WORKFLOW_TRACEABILITY.md](WORKFLOW_TRACEABILITY.md).

## Implementation update — October 30, 2026

The project now has protected API routes, staff password sign-in, server-side sessions, CSRF protection, credentialed browser requests, and session-aware guest API calls. `GuestSecurityTests` provides passing automated evidence for unauthenticated rejection, CSRF enforcement, authenticated reads/mutations, and password-login session access; see [TESTING.md](TESTING.md).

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
inventory. The program/no-show policy processor, capacity display, full
room/storage configuration, and acceptance evidence remain outstanding.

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
| FR-11 | Staff can record participation in services and activities. | Conditional | SRC-02 Activity Tracking | AT-FR-11 activity recording and invalid-entry test | In progress |
| FR-12 | Staff can view guest activity and attendance histories. | Conditional | SRC-01; SRC-04 activity scenarios | AT-FR-12 history accuracy and guest-isolation test; `ActivityHistoryTests` targeted evidence | In progress |
| FR-13 | Administrators can configure additional activity and service types. | Conditional | SRC-01 | AT-FR-13 authorized activity-type configuration | Planned — not verified |
| FR-14 | The system supports multiple shelter locations. | Core | SRC-01; SRC-05 architecture | AT-FR-14 location-specific data and capacity test | Planned — not verified |
| FR-15 | Administrators can configure capacity, rooms, and storage spaces. | Core | SRC-02 Storage and Linen | AT-FR-15 authorized resource configuration test; storage-bin inventory management is implemented | In progress |
| FR-16 | Staff can assign, update, and reassign guest storage bins. | Core | SRC-02 Storage and Linen | AT-FR-16 assignment, reassignment, and availability test | Implemented — pending acceptance |
| FR-17 | Staff can record linen usage and identify linens requiring washing. | Core | SRC-02 Storage and Linen | AT-FR-17 counter/threshold and reassignment-reset test | Planned — not verified |
| FR-18 | Staff can print a wash list and bulk-mark linens clean after laundering. | Core | SRC-02 Storage and Linen | AT-FR-18 printable list and bulk-clean test | Planned — not verified |
| FR-19 | Staff can record suspensions with reason and applicable period. | Core | SRC-02 Guest Profile and Intake | AT-FR-19 suspension creation and audit-visible details; `GuestSuspensionTests` targeted evidence | In progress |
| FR-20 | Administrators can configure and modify suspension rules. | Core | SRC-01 | AT-FR-20 authorization and rule-change effect test; facility rule configuration is implemented | In progress |
| FR-21 | Authorized users can see suspension information and earliest return date. | Core | SRC-02 Call-In workflow | AT-FR-21 suspension display and date calculation test; `GuestSuspensionTests` targeted evidence | In progress |
| FR-22 | Suspended guests cannot receive reservations when ineligible. | Core | SRC-02 Call-In workflow | AT-FR-22 blocked add action/server-side denial test | Planned — not verified |
| FR-23 | Staff can initiate a suspension directly from a guest profile. | Core | SRC-02 Guest Profile and Intake | AT-FR-23 profile-level suspension action test; `GuestSuspensionTests` targeted evidence | In progress |
| FR-24 | The system supports Emergency Shelter, Community Impact, and County initiative programs with distinct rules. | Core | SRC-02 Program-Specific Operating Rules | AT-FR-24 rule differentiation, including Community Impact exception | Planned — not verified |
| FR-25 | Program managers can add/remove participants in assigned programs. | Conditional | SRC-01 | AT-FR-25 program-manager authorization and membership test | Planned — not verified |
| FR-26 | Participants are associated with programs and receive their applicable reservation benefits. | Core | SRC-02 Program-Specific Operating Rules | AT-FR-26 membership-to-benefit integration test | Planned — not verified |
| FR-27 | Administrators can configure spaces allocated to designated programs. | Core | SRC-02 County initiative allocation | AT-FR-27 allocation configuration and release-time test | Planned — not verified |
| FR-28 | Authorized users can administer intake surveys and record demographics. | Core | SRC-02 actual intake questionnaire | AT-FR-28 survey completion and persistence test | Planned — not verified |
| FR-29 | Staff can review/modify previously collected survey data as their permissions allow. | Core | SRC-01; SRC-02 privacy-sensitive note | AT-FR-29 permitted and denied survey review/edit tests | Planned — not verified |
| FR-30 | Intake supports operationally relevant information, including accessibility needs. | Core | SRC-02 Guest Profile and Intake | AT-FR-30 accessibility and required questionnaire data test | Planned — not verified |
| FR-31 | Permissions are separate for survey administration and completed-response review. | Core | SRC-01; SRC-02 privacy-sensitive note | AT-FR-31 role-separation authorization test | Planned — not verified |
| FR-32 | Users can report on stays, repeat visits, and occupancy. | Conditional | SRC-02 Reporting | AT-FR-32 report data/authorization test | Planned — not verified |
| FR-33 | Users can report reservation outcomes, call-ins, and actual stays. | Conditional | SRC-02 Reporting | AT-FR-33 report reconciliation test | Planned — not verified |
| FR-34 | Users can report service and activity participation. | Conditional | SRC-02 Reporting | AT-FR-34 activity-report accuracy test | Planned — not verified |
| FR-35 | Users can report selected date ranges. | Conditional | SRC-02 Reporting | AT-FR-35 date-boundary/range test | Planned — not verified |
| FR-36 | Administrators can assign roles to user accounts. | Conditional | SRC-01; SRC-06 | AT-FR-36 role-assignment UI/API and effect test; `StaffManagementTests` targeted evidence | In progress |
| FR-37 | Features and guest information are restricted by assigned roles/permissions. | Core | SRC-01; SRC-02 baseline employee visibility; SRC-06 | AT-FR-37 facility-permission authorization matrix test | In progress |
| FR-38 | The system supports administrator, staff, and program-manager access levels. | Core | SRC-01; SRC-06 | AT-FR-38 configured representative-role access test | In progress |

## Non-functional requirements

| ID | Requirement / measurable acceptance focus | Delivery scope | Business-rule trace | Planned verification | Status |
| --- | --- | --- | --- | --- | --- |
| NFR-01 | Interface is clear and intuitive for routine staff/volunteer work with minimal training. | Core | SRC-01; SRC-02 prototype too click-heavy feedback | AT-NFR-01 task-based usability review | Planned — not verified |
| NFR-02 | Call-in, intake, and check-in workflows minimize processing time, especially for returning guests. | Core | SRC-02 rapid call-in workflow | AT-NFR-02 timed returning-guest workflow | Planned — not verified |
| NFR-03 | Avoid unnecessary entry/navigation; retrieve and reuse existing information. | Core | SRC-01; SRC-02 one-click add/search | AT-NFR-03 workflow-step review | Planned — not verified |
| NFR-04 | Administrators can configure operations without source changes. | Core | SRC-01; SRC-06 | AT-NFR-04 configuration-change test | In progress |
| NFR-05 | Location-specific capacities, eligibility, schedules, and policies are supported. | Core | SRC-01; SRC-02 program rules | AT-NFR-05 two-location configuration test | Planned — not verified |
| NFR-06 | Supports future facilities with differing capacities, populations, services, and policies. | Core | SRC-01 | AT-NFR-06 architecture/configuration review | Planned — not verified |
| NFR-07 | Remains reliable and continuously available during operating hours. | Core | SRC-01 | AT-NFR-07 availability/operational smoke-test evidence | Planned — not verified |
| NFR-08 | Prevents unintended loss, duplication, or corruption of operational records. | Core | SRC-01; SRC-04 | AT-NFR-08 validation, constraint, and regression tests | Planned — not verified |
| NFR-09 | Updates are reflected consistently throughout the system. | Core | SRC-01 | AT-NFR-09 cross-view consistency test | Planned — not verified |
| NFR-10 | Common real-time operations respond quickly enough for staff interaction. | Core | SRC-01 | AT-NFR-10 response-time test with agreed thresholds | Planned — not verified |
| NFR-11 | Multiple peak-period check-ins do not significantly degrade service. | Core | SRC-01 | AT-NFR-11 concurrent/volume check-in test | Planned — not verified |
| NFR-12 | Grows in operational data and users without major architectural redesign. | Core | SRC-01; SRC-03 | AT-NFR-12 scalability architecture review | Planned — not verified |
| NFR-13 | Sensitive guest information is protected from unauthorized disclosure. | Core | SRC-01; SRC-06 | AT-NFR-13 data-access/security test | In progress |
| NFR-14 | Administrative/configuration functions use role-based access control. | Core | SRC-01; SRC-06 | AT-NFR-14 denied non-admin access test | In progress |
| NFR-15 | Users receive only functions/data appropriate to their responsibilities. | Core | SRC-01; SRC-06 | AT-NFR-15 least-privilege role test | In progress |
| NFR-16 | Sensitive surveys, suspensions, and reports obey assigned permissions. | Core | SRC-01; SRC-06 | AT-NFR-16 sensitive-resource authorization test | In progress |
| NFR-17 | Authenticated sessions and protected resources resist unauthorized access. | Core | SRC-01; SRC-03; SRC-06 | AT-NFR-17 session/protected-route security test; `GuestSecurityTests` pass | Implemented — pending acceptance |
| NFR-18 | Architecture is modular and maintainable. | Core | SRC-01; SRC-03 | AT-NFR-18 code/architecture review | Planned — not verified |
| NFR-19 | Technical documentation supports maintenance and troubleshooting. | Core | SRC-01; SRC-03–06 | AT-NFR-19 documentation completeness review | Implemented — pending acceptance |
| NFR-20 | Staff/volunteers with varied technical experience can use the system. | Core | SRC-01 | AT-NFR-20 assisted usability review | Planned — not verified |
| NFR-21 | Workflows are staff-assisted; guests need no personal technology. | Core | SRC-01 | AT-NFR-21 no-guest-device workflow test | Planned — not verified |
| NFR-22 | Rule acknowledgements do not require electronic/online guest signing. | Core | SRC-01; SRC-02 signed-forms indicator | AT-NFR-22 paper/offline acknowledgement test | Planned — not verified |
| NFR-23 | New services, fields, facility types, programs, and rules can be introduced without major redevelopment. | Core | SRC-01; SRC-06 | AT-NFR-23 extensibility design review | In progress |

## Nice-to-have requirements

These items are explicitly optional. Promote an item to a committed release scope only through a documented team decision; otherwise retain it as `Deferred` when the release is baselined.

| ID | Requirement / concise acceptance outcome | Delivery scope | Business-rule trace | Planned verification | Status |
| --- | --- | --- | --- | --- | --- |
| FR-NTH-01 | Staff can identify and merge duplicate profiles. | Nice-to-have | SRC-01; SRC-02 duplicate detection | AT-NTH-01 duplicate merge/history-preservation test; suspension-transfer coverage in `GuestSuspensionTests` | In progress |
| FR-NTH-02 | Administrators can schedule activity days and show only today’s activities. | Nice-to-have | SRC-01; SRC-02 Activity Tracking | AT-NTH-02 schedule-driven activity display test | Planned — not verified |
| FR-NTH-03 | Administrators can configure room accessibility and occupancy restrictions. | Nice-to-have | SRC-01 | AT-NTH-03 room-attribute configuration test | Planned — not verified |
| FR-NTH-04 | Storage-bin selection prioritizes prior usage and linen cleanliness. | Nice-to-have | SRC-01; SRC-02 Storage and Linen | AT-NTH-04 ordered-bin recommendation test | Planned — not verified |
| FR-NTH-05 | Administrators can create, edit, and remove shelter programs. | Nice-to-have | SRC-01 | AT-NTH-05 program lifecycle/authorization test | Planned — not verified |
| FR-NTH-06 | Partner users can submit reserved-placement information without broad profile/history access. | Nice-to-have | SRC-01; SRC-02 separate partner possibility | AT-NTH-06 partner least-privilege test | Planned — not verified |
| FR-NTH-07 | Administrators can modify guest intake surveys. | Nice-to-have | SRC-01; SRC-02 intake-survey note | AT-NTH-07 survey-version/configuration test | Planned — not verified |
| FR-NTH-08 | Users can create advanced statistical, demographic, historical, and comparative reports. | Nice-to-have | SRC-01; SRC-02 Reporting measures | AT-NTH-08 advanced-calculation report test | Planned — not verified |
| FR-NTH-09 | Users can create geographic origin reports. | Nice-to-have | SRC-01; SRC-02 geographic map | AT-NTH-09 geographic-report data/permission test | Planned — not verified |
| FR-NTH-10 | Administrators can manage roles and individual permissions. | Nice-to-have | SRC-01; SRC-06 | AT-NTH-10 role/permission lifecycle UI/API test | In progress |

## Release-gate checklist

Before marking a requirement `Accepted`, link the evidence (PR, test record, screenshot with fictional data, or automated-test result) in the relevant row or issue and confirm:

- The related acceptance test passed, including invalid and unauthorized scenarios where applicable.
- Applicable frontend build/lint and backend tests were run per [TESTING.md](TESTING.md), with known failures recorded rather than ignored.
- Privacy-sensitive information, credentials, and real guest data are absent from evidence.
- Interactions with nightly-list status, program rules, storage, suspensions, and permissions were regression-tested when affected.
- Any requirement outside the final deliverable is marked `Deferred` with an owner and decision date.
