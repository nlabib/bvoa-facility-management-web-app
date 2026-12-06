# Testing

Run `npm test`, `npm run lint`, and `npm run build` in `frontend/` for frontend
checks. The Supabase workflow applies migrations to disposable PostgreSQL and
runs the SQL files under `supabase/tests/` with `ON_ERROR_STOP` enabled. The
security baseline requires Supabase API roles, so it runs in the gateway job
against local Supabase and skips the plain PostgreSQL job.

The SQL suites are grouped by the behaviors they exercise:

| File | Coverage |
| --- | --- |
| `facility_reporting_totals.sql` | Reporting totals and facility scope |
| `facility_rpc_authorization.sql` | Facility-scoped RPC authorization |
| `facility_staff_suspension.sql` | Facility and room management, staff access, suspensions and inventory |
| `guest_activity_suspension_bins.sql` | Guest creation, attendance, suspensions and bin cleaning |
| `guest_reservation_staff_configuration.sql` | Reservation and check-in flow, staff roles, facility and room configuration |
| `guest_security_activity.sql` | Guest access, profile search, activity history and facility isolation |
| `security_baseline.sql` | RLS, client table access, RPC grants, fixed search paths and permission guards |
| `service_date.sql` | Eastern service-date boundaries |
| `staff_delegation.sql` | Permission ceilings, scoped role edits and administrator continuity |
| `staff_delegation_acl.sql` | Browser-role access to delegation RPCs and internal helpers |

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
