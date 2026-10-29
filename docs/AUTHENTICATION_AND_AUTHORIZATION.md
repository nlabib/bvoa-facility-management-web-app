# Authentication, Sessions, and Facility Permissions

**Status:** Implemented in the application. Production activation still requires a verified Flyway baseline for the existing hosted schema and at least one provisioned staff account.

## What is protected

The backend uses Spring Security and server-side HTTP sessions. All `/api/**` routes require an authenticated session except:

| Endpoint | Purpose |
| --- | --- |
| `GET /api/auth/csrf` | Creates/exposes the browser CSRF token. |
| `POST /api/auth/login` | Processes form-encoded credentials. |
| `GET /actuator/health` | Health probe. |

An unauthenticated request to any other API route receives `401 Unauthorized`. The security configuration is in `backend/src/main/java/com/bvoa/facilitymanagement/config/SecurityConfig.java`.

## Browser sign-in flow

1. The frontend calls `GET /api/auth/csrf`.
2. The backend supplies an `XSRF-TOKEN` cookie and returns its value in the response body.
3. The frontend retains that CSRF value in memory and sends it as `X-XSRF-TOKEN` with form-encoded `username` and `password` to `POST /api/auth/login`.
4. On success, Spring Security creates an HTTP session and returns `204 No Content`.
5. Protected routes use `GET /api/auth/me` to confirm the session. Logout posts to `/api/auth/logout`, which invalidates the server session and clears `JSESSIONID`.

The Axios configuration (`frontend/src/services/api.ts`) uses `withCredentials` and never stores an authentication token in local or session storage. `frontend/src/app/router.tsx` protects the application layout by calling `/api/auth/me`; client-side route hiding is therefore not the access-control boundary—the API is.

## CSRF protection

CSRF protection is enabled for all state-changing requests, including login and logout. The SPA CSRF handler accepts the raw token sent by Axios in `X-XSRF-TOKEN`; this is necessary because Spring Security's default masked-token handler is intended for server-rendered forms. The frontend obtains that value from `/api/auth/csrf` and keeps it in memory instead of depending on JavaScript access to the API host's cookie. This works when the frontend and API are hosted on different origins; the API still validates the header against the cookie it receives.

Do not disable CSRF to resolve a `403`. First obtain a token from `/api/auth/csrf`, retain the returned value in memory, and send it in the configured header.

## Staff accounts and password handling

`staff_users` holds global sign-in identities:

- `email` is unique and normalized to lowercase by the entity.
- `password_hash` must contain a BCrypt hash; never store or commit plaintext passwords.
- `enabled=false` prevents sign-in.

`StaffUserDetailsService` loads this record for Spring Security. A staff account alone does not grant access to a facility.

For local development, run `docker compose up -d` from the repository root and
start the backend with the `local` Spring profile. The local-only initializer
creates `admin@localhost` with the default password `local-admin`, creates a
local facility if needed, and assigns the `ADMIN` role to the account at every
facility. The `ADMIN` role grants all facility permission codes. Set
`LOCAL_ADMIN_EMAIL` and `LOCAL_ADMIN_PASSWORD` to override the default login.
Do not activate this profile or use these credentials in production.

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

`FacilityPermissionService` resolves this effective permission. Future facility-scoped controller methods should use it with method security, for example:

```java
@PreAuthorize("@facilityPermissionService.hasPermission(authentication, #facilityId, 'RESERVATION_CREATE')")
```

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
facility, edit staff role assignments at that facility, and remove staff from
that facility without deleting their account or other facility assignments.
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
| `CORS_ALLOWED_ORIGINS` | `http://localhost:5173` | Exact frontend origins, comma-separated; never `*` with sessions. |
| `VITE_API_URL` | `http://localhost:8080` | Public API origin, without `/api`. |
| `SESSION_COOKIE_SAME_SITE` | `Lax` | Use `None` only for a cross-site HTTPS deployment. |
| `SESSION_COOKIE_SECURE` | `false` | Set `true` in HTTPS production, especially with `SameSite=None`. |

Prefer frontend and API subdomains under one parent site (for example, `app.example.org` and `api.example.org`). If they are on unrelated sites, modern browsers can restrict session cookies even when CORS is correct.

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
2. Create an enabled staff account with a BCrypt password hash through a controlled administrative procedure.
3. Set the exact production frontend origin(s) in `CORS_ALLOWED_ORIGINS`.
4. Set cookie security variables appropriate to the deployment topology.
5. Set `DDL_AUTO=validate` against Supabase so Hibernate checks mappings without
   changing the schema. After baselining, set `SPRING_FLYWAY_ENABLED=true`;
   Flyway should be the only production migration runner.

## Security-test coverage

`backend/src/test/java/com/bvoa/management_api/GuestSecurityTests.java` verifies:

- anonymous protected reads return `401`;
- an authenticated staff identity can read protected data;
- a state-changing request without CSRF receives `403`;
- a matching CSRF cookie/header permits a protected mutation;
- a successful password login creates a session that can access a protected endpoint.
- a staff member granted access at one facility is denied when changing the facility route.

The application tests use the in-memory H2 configuration in
`backend/src/test/resources/application.properties`. CI also applies Flyway
migrations to disposable PostgreSQL and validates the JPA mappings against the
resulting schema.
