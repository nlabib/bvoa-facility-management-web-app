# Supabase Security Review (Java Backend Replacement)

**Issue:** #116. **Reviewed:** 2026-12-05, against every migration on `main` (through `20261204040000`) applied to a database with Supabase's default role privileges.

The Spring Boot API is being dropped. This page lists each security control the Java backend had, where the same control now lives in Supabase, and what was fixed. `supabase/tests/security_baseline.sql` checks the database rules in CI (the `gateway` job, which runs a real local Supabase) on every pull request that touches `supabase/`, so they cannot quietly regress.

## How the Supabase setup works

The browser calls database functions with `supabase.rpc()`. It never reads tables directly.

- Every table has row-level security turned on and **no policies**, so the REST API returns no rows and accepts no writes for `anon` or `authenticated`.
- Each endpoint function is `SECURITY DEFINER` with a fixed `search_path`. It runs as its owner, so it can read the tables, but its first step is `bvoa_require_permission(facility_id, permission)`. That step identifies the signed-in staff member from the verified Supabase token and refuses (`403`) unless they hold the permission at that facility.
- Only signed-in users (`authenticated`) may execute endpoint functions. Internal `bvoa_*` helpers and trigger functions can't be called by any client.

## Control-by-control comparison

| Java backend control | Supabase replacement | Status |
|---|---|---|
| Supabase access token verified (signature, expiry, issuer, `authenticated` audience) in `SecurityConfig.jwtDecoder` | Supabase's API gateway (PostgREST) verifies the same token before any function runs. Functions read the verified claims through `request.jwt.claims`. | Equivalent |
| `/api/**` requires sign-in, everything else denied (only `/actuator/health` public) | `anon` can execute no function, and RLS blocks all table access | **Fixed:** 31 functions were callable by `anon` (see gaps 2 and 3) |
| Staff account found or created by token email (`StaffAccountService.signedInStaff`) | `bvoa_current_staff_id()` does the same, creating a role-less account on first call | Equivalent |
| Disabled account (`staff_users.enabled = false`) rejected | `bvoa_current_staff_id()` raises `401`, and `bvoa_has_permission()` ignores disabled accounts | Equivalent |
| New sign-ups have no roles, so every facility endpoint returns `403` until approved | Same: no role means `bvoa_require_permission` fails | Equivalent |
| Facility permission per endpoint (`@PreAuthorize hasPermission(…, #facilityId, 'CODE')`) | Each function calls `bvoa_require_permission` with the same code. CI compares all 38 Java endpoints with their functions. | Equivalent, CI-checked |
| Per-user overrides beat role permissions (`FacilityPermissionService`) | `bvoa_has_permission()`: an override wins, otherwise any enabled role at the facility | Equivalent |
| Resources loaded within the route's facility (guest, reservation, bin must belong to `facilityId`) | Each function filters by `p_facility_id`. Covered by `facility_rpc_authorization.sql` and the other ported tests in `supabase/tests/`. | Equivalent, tested |
| Clients can't touch tables or internal service methods | RLS with no policies on every table. Internal helpers revoked from all client roles. | **Fixed:** `facility_events` had no RLS, and three data-changing helpers were callable (gaps 1 and 3) |
| No session, so no CSRF | No cookies; supabase-js sends a bearer token | Equivalent |
| CORS limited to the frontend origins | Not needed: the publishable key is public by design, and access depends on the user's token and the rules above | Not applicable |
| Creating a facility limited to an existing administrator (`isFacilityAdministrator`) | `create_facility` / `can_create_facility` (migration `20261202030000`) | Equivalent |

## Gaps found and fixed

Fixed by `supabase/migrations/20261205000000_close_supabase_security_gaps.sql`:

1. **`facility_events` had no row-level security.** It was added after RLS was enabled table by table. Hosted Supabase gives `anon` and `authenticated` full table privileges by default, so anyone with the public API key could read, add, change or delete facility events through the REST API.
2. **New functions could be called without signing in.** PostgreSQL grants `EXECUTE` to `PUBLIC` on every new function. The schema-level revoke in `20261031000000` doesn't stop that, and Supabase also grants `anon` by default. As a result, 31 functions added after that migration were callable by `anon`. Most still refused because they check permissions first, but see gap 3.
3. **Three internal helpers change data without checking anything:** `bvoa_release_completed_stays`, `bvoa_apply_automatic_event_attendance` and `bvoa_set_partner_program_bin_allocation`. Anyone, signed in or not, including unapproved sign-ups, could call them directly for any facility.

The migration:

- turns on RLS for `facility_events`
- removes `EXECUTE` from `PUBLIC` and `anon` on every function, and from `authenticated` on internal `bvoa_*` helpers and trigger functions
- re-grants every endpoint function that signed-in users could already call as an explicit grant to `authenticated`, so the app keeps working. All 70 functions the frontend calls stay callable.
- stops future functions from being granted to `PUBLIC` or `anon` automatically

## Rules for new database functions

`security_baseline.sql` fails CI if any of these is broken:

- Every table has RLS on, and there are no RLS policies or readable views.
- `anon` can execute nothing.
- Signed-in users can execute only functions that are `SECURITY DEFINER`, set `search_path`, and call `bvoa_require_permission`, `bvoa_has_permission` or `bvoa_current_staff_id`.
- Internal helpers are named `bvoa_*`. They are never callable by clients.
- Each Java endpoint's function still checks the Java permission code.

## Settings outside the database (check in the Supabase dashboard)

The database can't enforce these, so check them before release:

- **Confirm email must stay on** (Authentication, Sign In / Providers, Email). Accounts are matched to staff by email. Without confirmation, someone could sign up with an approved staff member's address before that person does and inherit their roles. The Java backend relied on the same setting.
- **Leaked password protection and a minimum password length** (Authentication, Passwords). Java had no equivalent. These are recommended.
- **The service role key and database password stay out of the frontend and out of Vercel's public env vars.** The frontend needs only `VITE_SUPABASE_URL` and the publishable key.
- **Run the Supabase Security Advisor** (Advisors, Security) after applying the migration. It should report no RLS or function-exposure warnings for `public`.

## Applying to production

Migrations are not applied automatically. After this is merged, apply it with `supabase db push` (see [DEPLOYMENT.md](DEPLOYMENT.md)), then sign in to the live app and check that the guest list, reports and admin pages still load.
