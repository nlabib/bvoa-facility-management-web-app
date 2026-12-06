# Deployment: how Vercel and Supabase run the app

The deployed app has two parts and no server of our own:

| Part | Service | What it does |
| --- | --- | --- |
| React frontend (`frontend/`) | **Vercel** | Builds the app into static files and serves them worldwide at <https://bvoa-facility-management-web-app.vercel.app>. |
| Database, sign-in and API | **Supabase** (project `llfowvjwrpgebvgqoeiw`) | Postgres holds the data; Supabase Auth signs staff in; the browser calls our database functions through Supabase's built-in API. |

GitHub Actions connects them to the repository: it checks every pull request
and tells Vercel to deploy. To run all of this on your own computer, see
[LOCAL_DEVELOPMENT.md](LOCAL_DEVELOPMENT.md). To ship a release, set up
staging, or back up and restore the database, follow
[STAGING_AND_RELEASES.md](STAGING_AND_RELEASES.md).

![BVoA architecture](architecture/bvoa-architecture.png)

The editable diagram is [architecture/bvoa-architecture.drawio](architecture/bvoa-architecture.drawio) (open it with [diagrams.net](https://app.diagrams.net)).

## How a request works

```mermaid
sequenceDiagram
    participant B as Browser
    participant V as Vercel
    participant A as Supabase Auth
    participant P as Supabase API + Postgres
    B->>V: GET bvoa-facility-management-web-app.vercel.app
    V-->>B: index.html + JS bundle (static files)
    B->>A: sign in (email + password)
    A-->>B: access token (JWT)
    B->>P: supabase.rpc('list_guests', {p_facility_id: 1}) + token
    P->>P: bvoa_require_permission(facility, 'GUEST_READ')
    P-->>B: JSON rows
```

- Vercel only serves files. Once the page is loaded, the browser talks to
  Supabase directly; Vercel never sees guest data.
- Calls go to `SECURITY DEFINER` functions defined in the migrations. Facility
  endpoints check the caller's permission using database roles, permissions and
  per-user overrides.
- Every application table has row-level security with no client-facing
  policies, so the public key in the browser cannot read tables directly.
  Signed-in users can execute the granted endpoint functions, but not internal
  helpers or trigger functions.
- Anyone can create a Supabase account, but a new staff account has no roles
  and every function returns 403 until an administrator approves it on the
  Admin page. See [AUTHENTICATION_AND_AUTHORIZATION.md](AUTHENTICATION_AND_AUTHORIZATION.md).

## What happens when you push

```mermaid
flowchart LR
    dev([Developer]) -->|push branch, open PR| pr[Pull request]
    pr -->|ci.yml| checks[Checks:<br/>frontend lint + tests + build]
    pr -->|supabase.yml<br/>only if supabase/ changed| validate[Apply all migrations<br/>to a throwaway Postgres]
    pr -->|vercel-deploy.yml| preview[Preview deploy<br/>URL posted on the PR]
    pr -->|review + merge| main[main]
    main -->|vercel-deploy.yml| prod[Production deploy<br/>bvoa-facility-management-web-app.vercel.app]
    main -.->|manual step| db[(Hosted Supabase:<br/>apply new migrations)]
```

| Event | What runs | Result |
| --- | --- | --- |
| Pull request opened or updated | `ci.yml`, `vercel-deploy.yml`, and `supabase.yml` if `supabase/` changed | Checks on the PR; a preview deployment whose URL the workflow comments on the PR (one comment, updated on each push) |
| Pull request from a fork | `ci.yml` only | No preview: forks cannot read the repository's secrets |
| Push or merge to `main` | `ci.yml` and `vercel-deploy.yml` | New production deployment, live at the production URL in about a minute |
| Actions tab > **Vercel deploy** > Run workflow | `vercel-deploy.yml` | Redeploys production from the chosen branch (use `main`) |
| New file in `supabase/migrations/` merged | nothing automatic | Someone must apply it to the hosted database (see below) |

Both deploy kinds also appear under the repository's **Deployments** (GitHub
environments `Preview` and `Production`) with their URLs.

### Why deploys go through GitHub Actions

Vercel can deploy straight from GitHub, but on our plan it refuses to deploy a
commit whose author is not a member of the Vercel team, and most of our commits
are by teammates without Vercel seats. So:

- `frontend/vercel.json` sets `"git": { "deploymentEnabled": false }`, which
  turns off Vercel's own Git deploys.
- `.github/workflows/vercel-deploy.yml` deploys with the Vercel CLI and the
  project owner's token instead. Its steps are:
  1. `vercel pull --environment=preview|production`: downloads the Vercel
     project settings and that environment's variables.
  2. `vercel build [--prod]`: runs `npm run build` in `frontend/` on the
     GitHub runner, with those variables.
  3. `rm -rf .git` then `vercel deploy --prebuilt [--prod]`: uploads the built
     files. Removing `.git` stops the CLI attaching the commit author, which
     Vercel would otherwise check and reject (PR #59).
  4. On a PR, comments the preview URL.

Production runs `--prod`, which moves the production URL to the new build.
Previews get their own unique URL and never touch production.

## Configuration, variables and secrets

There are three places configuration lives. Nothing secret is in the repository.

### 1. GitHub repository secrets (Settings > Secrets and variables > Actions)

Used only by `vercel-deploy.yml`.

| Secret | What it is | Where to get it |
| --- | --- | --- |
| `VERCEL_TOKEN` | Lets the workflow deploy as the project owner | [vercel.com/account/tokens](https://vercel.com/account/tokens), scoped to the team that owns the project |
| `VERCEL_ORG_ID` | The Vercel team's ID | Vercel team Settings > General |
| `VERCEL_PROJECT_ID` | The Vercel project's ID | Vercel project Settings > General |

`npx vercel link` inside `frontend/` also writes the two IDs to
`frontend/.vercel/project.json` (git-ignored). If any secret is missing, the
workflow fails with "Missing repository secrets" and names it.

### 2. Vercel environment variables (Project > Settings > Environment Variables)

`vercel pull` reads these, and Vite bakes every `VITE_*` value into the
JavaScript bundle at build time. So:

- they are **public** (anyone can read them in the browser), and
- changing one has no effect until the next deploy (push to `main`, or re-run
  the workflow).

| Variable | Value | Notes |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | `https://llfowvjwrpgebvgqoeiw.supabase.co` | Optional: `frontend/src/services/supabase.ts` falls back to this |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | the project's publishable key (`sb_publishable_...`) | Optional, same fallback. Public by design: it only lets a browser call Supabase Auth and the granted functions |
| `VITE_FACILITY_ID` | `1` | Which facility this deployment serves; defaults to `1` |
| `VITE_SITE_URL` | `https://bvoa-facility-management-web-app.vercel.app` | Optional, Production only: base URL for links in auth emails. Unset, the app uses the origin it is running on (right for previews) |

Set each for both **Production** and **Preview**. Never put the Supabase
**secret** / `service_role` key or the database password in a `VITE_*`
variable: it would be published to every visitor.

`VITE_API_URL` is no longer used by the frontend.

### 3. Supabase dashboard

| Setting | Where | Value |
| --- | --- | --- |
| Site URL | Authentication > URL Configuration | `https://bvoa-facility-management-web-app.vercel.app` |
| Redirect URLs | same page | see [Auth email links](#auth-email-links) |
| Custom SMTP | Authentication > Emails > SMTP Settings | On, see [Auth email delivery](#auth-email-delivery-custom-smtp); without it reset and confirmation emails only reach Supabase team members |
| Email confirmation | Authentication > Providers > Email | On: new staff confirm their email before signing in |
| Password protection | Authentication > Passwords | Keep leaked-password protection and an appropriate minimum password length enabled |
| Database password, secret keys | Project Settings > Database / API Keys | Only for people applying migrations; never commit or share in chat |

### Auth email links

The sign-up confirmation and password-reset emails link back to the app. The
app asks Supabase to redirect to `<site URL>/login` (confirmation) or
`<site URL>/reset-password` (reset). The site URL comes from
`frontend/src/lib/siteUrl.ts` (`VITE_SITE_URL`,
else the page's own origin). Supabase only follows that redirect if it matches
an allowed Redirect URL; otherwise it falls back to the **Site URL**. If the
Site URL is still Supabase's default `http://localhost:3000`, confirmation and
reset links point at localhost. In Authentication > URL Configuration set:

- **Site URL:** `https://bvoa-facility-management-web-app.vercel.app`
- **Redirect URLs:**
  - `https://bvoa-facility-management-web-app.vercel.app/**`
  - `https://*-nlabibs-projects.vercel.app/**` (preview deployments)
  - `http://localhost:5173/**` (Vite dev server)
  - `http://localhost:3000/**`

The `/**` wildcards cover both `/login` and `/reset-password`; without them the
reset email falls back to the Site URL. As a safety net, a recovery link
(`type=recovery`) that still lands on `/` or `/login` is moved to
`/reset-password` before the app starts (`frontend/src/app/redirectRecoveryLink.ts`),
so the person chooses a new password instead of being signed straight in. After
saving it they are signed out and sign in again with the new password. An
expired or used link shows "This link has expired or is invalid" with a button
to request a new one.

Links in emails already sent keep their old target; sign up again (or request a
new reset link) after changing these.

### Auth email delivery (custom SMTP)

**Password-reset and sign-up confirmation emails are only delivered once custom
SMTP is set up**. Supabase's built-in email service is for demos:
it refuses every address that isn't a member of the Supabase organization's team
("Email address not authorized") and sends at most 2 emails an hour. Staff
outside the team never get the email, even though the app's request is correct.

To fix it, an owner of the Supabase project:

1. Creates an account with an email provider that offers SMTP (for example
   Resend, Brevo, SendGrid or Postmark; most have a free tier large enough for
   this app) and verifies a sending domain or address there, such as
   `no-reply@bvoa.org`.
2. Opens **Authentication > Emails > SMTP Settings**
   (`https://supabase.com/dashboard/project/llfowvjwrpgebvgqoeiw/auth/smtp`),
   turns on custom SMTP and enters the provider's host, port, username and
   password, the sender email (the verified address) and a sender name such as
   "Bigger Vision of Athens".
3. Checks **Authentication > Rate Limits**: with custom SMTP, Supabase starts at
   30 emails an hour, which is enough for staff sign-ups and resets.
4. Requests a reset from **Forgot password?** on the live sign-in page with an
   address that is not on the Supabase team, and confirms the email arrives and
   its link opens `/reset-password`.

Until then, when Supabase refuses or fails to send, the sign-in page tells
staff the email couldn't be sent and to contact their administrator. If emails still
don't arrive, check **Logs > Auth** for the provider's error. The SMTP password
is a secret: keep it in the Supabase dashboard only, never in the repository or
Vercel.

## Previews share the production database

There is one Supabase project. A preview deployment is a different build of the
frontend, but it signs in to and writes to the **same database** as production.
Treat a preview as live: use test guest names, and don't merge a PR whose
preview needs a migration that hasn't been applied (its functions will fail
with "function does not exist").

[STAGING_AND_RELEASES.md](STAGING_AND_RELEASES.md#one-time-staging-setup)
describes how to give previews their own staging database.

## Applying migrations to the hosted database

Merging a migration does not change the hosted database. `supabase.yml` only
checks that the SQL applies cleanly to an empty Postgres. After a PR with a new
file in `supabase/migrations/` is approved, someone with the database password
applies it:

```bash
npx supabase@2 login                                  # once, opens the browser
npx supabase@2 link --project-ref llfowvjwrpgebvgqoeiw  # once per clone; asks for the database password
npx supabase@2 db push --dry-run                      # lists the migrations it would apply
npx supabase@2 db push                                # applies them
```

`db push` applies only migrations the hosted database hasn't recorded yet, and
never runs `supabase/seed.sql`. Pasting the file into the Supabase SQL Editor
also works but does not record the migration, so `db push` would try it again
later; prefer `db push`.

Order matters when a frontend change calls a new function: apply the migration
just before or right after merging, so production is never running code that
calls a function the database doesn't have yet.

### Security checks after a database release

After applying a migration, sign in to the live app and check the affected
pages and workflows. Then run the Supabase Dashboard's **Advisors → Security**
check; it should not report RLS or public-function exposure warnings for the
`public` schema. Confirm email verification remains enabled: staff accounts
are matched by email, so disabling it could allow an unverified sign-up to
claim an approved staff address first.

## Rolling back

- **Frontend:** Vercel dashboard > the project > Deployments, pick the last good
  production deployment, then **Instant Rollback** (or **Promote to
  Production**). This takes seconds and needs no new commit. Then revert the
  bad commit on `main` so the next deploy doesn't bring it back.
- **Database:** migrations don't roll back automatically. Write a new migration
  that undoes the change. Before a risky migration, take a backup with
  `scripts/db-backup.sh` (see
  [STAGING_AND_RELEASES.md](STAGING_AND_RELEASES.md#backups)).

## One-time setup (already done for this project)

Kept for reference, or if the project ever moves to new accounts.

1. **Supabase:** create a project, then `supabase link` and `supabase db push`
   to create the schema. Seed the first administrator: sign up in the app, then
   in the SQL Editor give that email the `ADMIN` role at facility 1 (insert
   into `facility_staff_roles`). From then on administrators approve everyone
   else in the app. `supabase/seed.sql` shows the roles and permissions to
   create.
2. **Vercel:** import the GitHub repository at [vercel.com/new](https://vercel.com/new)
   with **Root Directory** `frontend` and framework Vite. Add the environment
   variables above.
3. **GitHub:** add the three repository secrets above, then run the
   **Vercel deploy** workflow on `main` once.
4. **Branch protection** (Settings > Branches > `main`): require pull requests
   and the CI checks before merging.
