# Authentication and facility permissions

Staff sign in with Supabase Auth. The browser sends the access token when it
calls Supabase database functions.

Supabase's API gateway verifies the access token before an RPC runs. The RPC
then identifies the staff member from the verified token claims and rejects
disabled accounts. New sign-ups receive no roles, so they cannot use a
facility endpoint until an administrator has approved them.

Database functions check permissions against facility-specific roles and
per-user overrides. Direct table access is restricted by row-level security.
Staff managers may grant only permissions they themselves hold at the facility;
explicit denies are respected. Only administrators may manage staff with
greater access or assign the administrator role, and the final administrator
cannot be removed or denied staff-management access. Edits to a shared role
create a facility-local copy, leaving other facilities unchanged.
The local seed grants the `admin@example.com` account administrator access at
facility 1; see [local development](LOCAL_DEVELOPMENT.md). For deployment and
auth email configuration, see [deployment](DEPLOYMENT.md).

## Sidebar visibility

The sidebar uses the staff member's effective permissions at the selected
facility. Assign a role that includes the relevant permission, taking
per-user overrides into account.

| Sidebar item | Permission that shows the item |
| --- | --- |
| Dashboard | Available to signed-in staff in the facility workspace |
| Guest List | `RESERVATION_READ` |
| Storage Bins/Linens | `STORAGE_BIN_MANAGE` |
| Rooms, Activities & Events, Search for Guests | `GUEST_READ` |
| Programs | `RESERVATION_READ` or `PROGRAM_MANAGE` |
| Reports | `REPORT_VIEW` |
| Admin | `FACILITY_CONFIGURE` or `STAFF_ROLE_MANAGE` |

Actions inside a page can require additional permissions. For example, the
Guest List uses `RESERVATION_UPDATE` for check-in and `FACILITY_CONFIGURE`
for room assignment. See the [Guest List RPC permission table](RESERVATIONS_AND_CHECKIN.md#supabase-rpcs-and-permissions).

## RPC access boundary

The browser cannot access application tables directly: every application table
has row-level security enabled and no client-facing policies. Browser actions
use `SECURITY DEFINER` RPCs with a fixed `search_path`. Facility operations
check the caller's permission before reading or changing data. Endpoint functions
are granted to the `authenticated` role. Internal `bvoa_*` helpers and trigger
functions are not callable by client roles. The database-security checks in
[`security_baseline.sql`](../supabase/tests/security_baseline.sql) enforce
these rules in CI.
