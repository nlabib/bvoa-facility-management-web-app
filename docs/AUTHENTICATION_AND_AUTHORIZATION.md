# Authentication, Sessions, and Facility Permissions

**Status:** Implemented. Staff sign in with Supabase Auth; production activation still requires a hosted API and a verified Flyway baseline for the existing hosted schema.

## Sign-in with Supabase Auth

Staff sign in and sign up with **Supabase Auth** (email and password) in the browser. Supabase keeps the passwords; the API never sees them.

1. The login page (`frontend/src/pages/LoginPage.tsx`) calls `supabase.auth.signInWithPassword` or `supabase.auth.signUp` (`frontend/src/services/auth.ts`). Sign-up sends a confirmation email; the person must follow the link before they can sign in.
2. supabase-js keeps the session and refreshes the access token. `frontend/src/services/api.ts` adds `Authorization: Bearer <access token>` to every API request.
3. The API (`SecurityConfig`) is a stateless OAuth2 resource server. It verifies the token's signature against the project's published keys (`<SUPABASE_URL>/auth/v1/.well-known/jwks.json`, ES256), its expiry, its issuer (`<SUPABASE_URL>/auth/v1`), and the `authenticated` audience. There is no server session and therefore no CSRF token.
4. `SupabaseJwtAuthenticationConverter` takes the token's `email` and loads the matching `staff_users` row through `StaffAccountService`, creating it on first sign-in. Controllers keep receiving a `UserDetails` named by the email, so facility permission checks are unchanged.

All `/api/**` routes require a valid token except `GET /actuator/health`. A missing, expired, or forged token gets `401`.

## Sign-up and approval

Anyone can create a Supabase account, but a new staff account has **no facility roles**, so every facility-scoped endpoint returns `403`. `GET /api/auth/me` returns `{ "email", "approved" }`; the app shows a "waiting for approval" notice while `approved` is false.

An administrator approves someone on the Admin page under **Add or Approve Staff** by entering their email and choosing roles. If the person has not signed up yet, the roles are waiting for them when they do. `enabled=false` on `staff_users` blocks an account even with a valid token.

## Staff accounts

`staff_users` links a Supabase user (by email) to facility roles. `password_hash` is empty for Supabase users; it is only used by the local-development administrator. Password changes go through Supabase (`supabase.auth.updateUser`), from the Admin page's **My account** section. Someone who forgot their password uses **Forgot password?** on the sign-in page: Supabase emails a link that signs them in on `/reset-password`, where they choose a new one (`supabase.auth.resetPasswordForEmail`, then `updateUser`); they are then signed out and sign in with the new password. See [Auth email links](DEPLOYMENT.md#auth-email-links).

For local development, sign up in the app with the email you set as `LOCAL_ADMIN_EMAIL`; the `local` profile's initializer gives that email the `ADMIN` role at every facility. Do not activate this profile in production.

## Configurable facility-scoped authorization

The migration `supabase/migrations/20261023210000_add_staff_accounts_and_facility_roles.sql` defines a data-driven model rather than a fixed Java role enum:

```text
staff_users
  └─ facility_staff_roles ──> roles ──> role_permissions ──> permissions

staff_users + facility + permission
  └─ facility_staff_permission_overrides
```

- A staff member may have multiple roles at one facility and different roles at another.
- Roles and permissions can be created later through administrative UI/API work without a schema or source-code change.
- A role's permissions apply at every facility where that role is assigned.
- A direct facility/user override takes precedence over role-derived permission: `granted=true` adds a permission and `granted=false` removes it.

The Supabase `bvoa_has_permission(facilityId, permissionCode)` function resolves
this effective permission. Every facility-scoped RPC calls
`bvoa_require_permission(facilityId, permissionCode)` before reading or
changing facility data.

Do not use global role checks for facility resources. The route or loaded resource must supply the authoritative facility ID. Guest routes are now under `/api/facilities/{facilityId}/guests` and require `GUEST_READ`, `GUEST_CREATE`, or `GUEST_UPDATE` at that facility. The frontend's temporary single-facility selector (`VITE_FACILITY_ID`) is not an authorization decision: the API independently verifies the route facility.

Reservation routes use the same facility boundary. Provision
`RESERVATION_CREATE`, `RESERVATION_READ`, `RESERVATION_UPDATE`, `BIN_ASSIGN`,
and `CHECK_IN_CONFIRM` to the applicable facility roles before enabling the
nightly-list, check-in, and bin-assignment endpoints. Storage-bin inventory
and cleaning management separately require `STORAGE_BIN_MANAGE`; this does
not grant nightly bin assignment. The precise reservation routes and workflow
are documented in [RESERVATIONS_AND_CHECKIN.md](RESERVATIONS_AND_CHECKIN.md).

Staff administration is facility-scoped and requires `STAFF_ROLE_MANAGE`.
Administrators can create staff accounts and assign enabled roles at that
facility; submitting an existing facility member adds the selected roles to
their current assignments. They can also edit a staff member's facility roles and direct permission overrides
at that facility, and remove staff from that facility without deleting their
account or other facility assignments. An override can explicitly grant or
deny a permission; leaving it unset inherits the role-derived result.
Role definitions and permission sets are global, while staff role assignments
remain facility-specific; changing role details or permissions affects that
role everywhere. Deleting a role removes all its facility assignments. The
built-in `ADMIN` role cannot be edited or deleted through the staff-management
interface or API. New accounts receive a password hash, not a stored plaintext
password. Staff can change only their own email or password after confirming
their current password; the current session is invalidated after a successful
change.

The Admin navigation item and `/admin` route are available only to staff with
`FACILITY_CONFIGURE` or `STAFF_ROLE_MANAGE` at the selected facility. Each
administration section is further limited to its corresponding permission.

Activity recording is also facility-scoped: `POST /api/facilities/{facilityId}/activities`
requires `ACTIVITY_CREATE`. The facility ID is taken exclusively from the route,
not from the browser request body.

## Configuration and deployment

| Variable | Local default | Production guidance |
| --- | --- | --- |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:5173` | Exact frontend origins, comma-separated. |
| `VITE_API_URL` | `http://localhost:8080` | Public API origin, without `/api`. |
| `SUPABASE_URL` (API) | the BVoA project URL | Supabase project whose tokens the API accepts. |
| `SUPABASE_JWT_SECRET` (API) | unset | Only for a project still signing tokens with the legacy shared secret. |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` | the BVoA project | Public values; the publishable key only allows Supabase Auth calls. |

In the Supabase dashboard (Authentication > URL Configuration), set **Site URL** to the production frontend and add each frontend origin's `/login` page to **Redirect URLs**, so confirmation emails link back to the app.

### Local development administrator

The `local` Spring profile creates a local-only administrator, a development
facility when none exists, and an explicitly enumerated set of application
permissions. Set `LOCAL_ADMIN_EMAIL` and `LOCAL_ADMIN_PASSWORD`; there is no
default password. Start it with `SPRING_PROFILES_ACTIVE=local`. This initializer
never runs in the default or production profile and does not make `ADMIN` a
global permission bypass.

Before production activation:

1. Back up the hosted database and verify its schema matches the existing
   migration history. Baseline Flyway at that verified version before enabling
   Flyway against the hosted database; do not separately apply the same
   migrations through Supabase.
2. Sign up with the first administrator's email, then give that account the `ADMIN` role in `facility_staff_roles` (once); after that, administrators approve others from the Admin page.
3. Set the exact production frontend origin(s) in `CORS_ALLOWED_ORIGINS`.
4. Set `DDL_AUTO=validate` against Supabase so Hibernate checks mappings without
   changing the schema. After baselining, set `SPRING_FLYWAY_ENABLED=true`;
   Flyway should be the only production migration runner.

## Security-test coverage

`backend/src/test/java/com/bvoa/management_api/GuestSecurityTests.java` verifies:

- anonymous protected reads return `401`;
- an authenticated staff identity can read protected data;
- a verified Supabase token reaches the API as that staff member; a forged token gets `401`;
- first sign-in creates a staff account that `/api/auth/me` reports as not approved and that gets `403` on facility data;
- a disabled staff account is rejected even with a valid token;
- a staff member granted access at one facility is denied when changing the facility route.

The application tests use the in-memory H2 configuration in
`backend/src/test/resources/application.properties`. CI also applies Flyway
migrations to disposable PostgreSQL and validates the JPA mappings against the
resulting schema.
