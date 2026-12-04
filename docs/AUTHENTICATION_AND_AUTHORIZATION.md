# Authentication and facility permissions

Staff sign in with Supabase Auth. The browser sends the access token when it
calls Supabase database functions. New staff accounts have no facility access
until an administrator assigns roles on the Admin page.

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
