# Testing

Run `npm test`, `npm run lint`, and `npm run build` in `frontend/` for frontend
checks. The Supabase workflow applies migrations to disposable PostgreSQL and
runs the SQL files under `supabase/tests/` with `ON_ERROR_STOP` enabled. The
security baseline requires Supabase API roles, so it runs in the gateway job
against local Supabase and skips the plain PostgreSQL job.

The SQL suites are grouped by the behaviors they exercise:

| File | Coverage |
| --- | --- |
| `attendance_presence.sql` | Attendance only for guests present that night |
| `default_roles_and_permissions.sql` | Every checked permission exists and ADMIN holds all of them |
| `emergency_contact_edit_delete.sql` | Editing and deleting emergency contacts |
| `facility_reporting_totals.sql` | Reporting totals and facility scope |
| `facility_rpc_authorization.sql` | Facility-scoped RPC authorization |
| `facility_staff_suspension.sql` | Facility and room management, staff access, suspensions and inventory |
| `guest_activity_suspension_bins.sql` | Guest creation, attendance, suspensions and bin cleaning |
| `guest_documents.sql` | Guest photo and rules-agreement documents and the rules-signed indicator |
| `guest_reservation_staff_configuration.sql` | Reservation and check-in flow, staff roles, facility and room configuration |
| `guest_security_activity.sql` | Guest access, profile search, activity history and facility isolation |
| `indefinite_suspension_reservations.sql` | Indefinite suspensions block reservations |
| `partner_program_activation.sql` | Reactivating a partner program |
| `security_baseline.sql` | RLS, client table access, RPC grants, fixed search paths and permission guards |
| `service_date.sql` | Eastern service-date boundaries |
| `staff_delegation.sql` | Permission ceilings, scoped role edits and administrator continuity |
| `staff_delegation_acl.sql` | Browser-role access to delegation RPCs and internal helpers |
| `third_party_verification_letter.sql` | Third Party Verification Letter data and permissions |
| `common_nightly_workflows.sql` | Call-in through check-in, bins, linens, partial survey sync, stay history and retained list entries |
| `intake_survey_profile_sync.sql` | Optional-name clears, saved-answer profile sync, and custom gender identity (including blank and legacy capitalization) |
| `program_deadline_workflow.sql` | Program bin hold release at the deadline without an automatic no-show |
| `room_assignment_workflow.sql` | Checked-in room candidates, gender and capacity restrictions, and room release |
| `survey_role_workflow.sql` | Survey administration, confidential review and correction, blind updates, dependent-answer cleanup, and denied access |
| `storage_capacity_management.sql` | Capacity changes, protected bins, history preservation, reactivation, isolation and authorization |
| `workflow_events_and_programs.sql` | Event schedules and automatic attendance; program membership, reserved bins and authorization |

### Workflow catalogue coverage

The following are automated regression evidence for the implemented portions of
[WORKFLOW_TRACEABILITY.md](WORKFLOW_TRACEABILITY.md), not proof of complete
browser end-to-end or stakeholder acceptance coverage.

| Workflow | Representative automated tests |
| --- | --- |
| WF-01 Call-in and list | `common_nightly_workflows.sql`, `guest_documents.sql` |
| WF-02 Guest profiles | `guest_security_activity.sql`, `emergency_contact_edit_delete.sql`, `merge_guest_moves_all_records.sql`, `delete_merged_guests.sql` |
| WF-03 Two-station check-in | `common_nightly_workflows.sql`, `guest_reservation_staff_configuration.sql` |
| WF-04 Status and notes | `common_nightly_workflows.sql`, `guest_reservation_staff_configuration.sql` |
| WF-05 No-show and late arrival | `common_nightly_workflows.sql`, `program_deadline_workflow.sql`; covers status RPC behavior and program hold release |
| WF-06 Bin assignment | `common_nightly_workflows.sql`, `scripts/test-bin-concurrency.sh` |
| WF-07 Linens | `common_nightly_workflows.sql`, `guest_activity_suspension_bins.sql` |
| WF-08 Suspensions | `guest_activity_suspension_bins.sql`, `indefinite_suspension_reservations.sql` |
| WF-09 Events and attendance | `workflow_events_and_programs.sql`, `attendance_presence.sql`, `guest_security_activity.sql` |
| WF-10 Intake survey | `common_nightly_workflows.sql`, `intake_survey_profile_sync.sql`, `survey_role_workflow.sql`, `frontend/src/pages/guest/surveySubmission.test.ts` |
| WF-11 Programs | `workflow_events_and_programs.sql`, `partner_program_activation.sql`; staff apply program-specific rules manually |
| WF-12 Configuration | `guest_reservation_staff_configuration.sql`, `workflow_events_and_programs.sql`, `room_assignment_workflow.sql`, `storage_capacity_management.sql`; room accessibility is deferred |
| WF-13 Reporting | `facility_reporting_totals.sql` |
| WF-14 Authentication and authorization | `facility_rpc_authorization.sql`, `roles_and_permissions_matrix.sql`, `staff_delegation.sql`, `scripts/test-supabase-gateway.mjs` |

These SQL tests call database functions directly. The browser suite in
`frontend/browser-tests/` checks main-menu and profile navigation, guest search and
creation, restricted-role visibility, status and cleaning confirmations, deletion
cancellation, survey confirmation and save failure, and print layouts for the guest
list, wash list and report with fictional mocked RPCs. Run `npm ci`,
`npx playwright install chromium`, then
`npm run test:browser` from `frontend/`; CI runs the same checks. It does not
prove full browser end-to-end behavior, real authentication, physical printing,
or the unimplemented steps listed in the catalogue. The gateway script exercises
real authentication separately. The status-change browser scenario starts with
a checked-in guest and covers the dropdown confirmation. The called-in
**Check-in** button and automatic room assignment still need browser acceptance.
See [WORKFLOW_ACCEPTANCE_CHECKLIST.md](WORKFLOW_ACCEPTANCE_CHECKLIST.md)
for the pending stakeholder scenarios and sign-off.

The SQL regression suite covers reporting totals, guest creation, activity
deduplication, a cross-facility permission check, suspensions and storage-bin
cleaning. Additional SQL tests cover reservation and bin workflows, activity
removal, suspension merging, staff and role management, facility configuration,
room validation, cross-facility authorization and service-date boundaries. A
two-connection test verifies that competing bin assignments cannot both succeed.

SQL tests supply request claims directly. The separate gateway CI job starts a
local Supabase stack and tests real Auth sign-in, valid and forged JWTs, the
HTTP gateway, facility permissions and table access. The authorization contract
also exercises facility-scoped database functions against a caller with access
only to another facility. Capability-reporting functions are checked separately
because they return permissions rather than rejecting the request.

## Requirements evidence

[REQUIREMENTS_TRACEABILITY_MATRIX.md](REQUIREMENTS_TRACEABILITY_MATRIX.md) names the test file that backs each requirement. When you add or rename a test, update that column too.
