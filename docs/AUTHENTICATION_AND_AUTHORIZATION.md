# Authentication and facility permissions

Staff sign in with Supabase Auth. The browser sends the access token when it
calls Supabase database functions. New staff accounts have no facility access
until an administrator assigns roles on the Admin page.

Database functions check permissions against facility-specific roles and
per-user overrides. Direct table access is restricted by row-level security.
The local seed grants the `admin@example.com` account administrator access at
facility 1; see [local development](LOCAL_DEVELOPMENT.md). For deployment and
auth email configuration, see [deployment](DEPLOYMENT.md).
