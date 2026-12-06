# Operations and deployment guide

Start here to run, ship, monitor, back up or hand over the BVoA facility
management app. It is the single entry point: each section says what to do
and links to the detailed guide. Someone who has never seen the project should
be able to go from an empty computer to a released change using only this page
and the pages it links.

| You want to | Go to |
| --- | --- |
| Run the app on your computer | [Local environment](#1-local-environment) |
| Understand where things run and what is secret | [What runs where](#what-runs-where), [Configuration and secrets](#3-configuration-and-secrets) |
| Ship a change to the shelter | [Releasing](#5-releasing-a-change) |
| Know whether production is up, and read logs | [Health checks and logs](#6-health-checks-and-logs) |
| Back up or restore the database | [Backups and recovery](#7-backups-and-recovery) |
| Fix an outage | [When something breaks](#9-when-something-breaks) |
| Hand the system to Bigger Vision | [HANDOFF.md](HANDOFF.md) |
| Prove a teammate can follow all this | [DEPLOYMENT_WALKTHROUGH_SIGNOFF.md](DEPLOYMENT_WALKTHROUGH_SIGNOFF.md) |

## What runs where

There is no server of our own. Two hosted services and GitHub do everything:

| Part | Service | Address |
| --- | --- | --- |
| React frontend (`frontend/`) | Vercel project `bvoa-facility-management-web-app` (team `nlabibs-projects`) | <https://bvoa-facility-management-web-app.vercel.app> |
| Database, staff sign-in, API | Supabase project `llfowvjwrpgebvgqoeiw` | `https://llfowvjwrpgebvgqoeiw.supabase.co` |
| Code, CI, deploys, health checks | GitHub `nlabib/bvoa-facility-management-web-app` + GitHub Actions | [Actions tab](https://github.com/nlabib/bvoa-facility-management-web-app/actions) |

The browser downloads static files from Vercel, then talks to Supabase
directly. Every data call is a permission-checked database function; tables
are not readable with the public key. The full picture, with diagrams, is in
[DEPLOYMENT.md](DEPLOYMENT.md).

### Who holds access

Keep this table current. "Backup owner" is the second person who can do the
job if the owner is unavailable (see the [sign-off sheet](DEPLOYMENT_WALKTHROUGH_SIGNOFF.md)).

| Access | Needed for | Owner | Backup owner |
| --- | --- | --- | --- |
| GitHub repository admin | Secrets, branch protection, re-enabling workflows | Nasimul Labib | _fill in_ |
| Vercel team `nlabibs-projects` | Rollback, environment variables, deploy token | Nasimul Labib | _fill in_ |
| Supabase organization (project `llfowvjwrpgebvgqoeiw`) | Dashboard, logs, Auth settings | Nasimul Labib | _fill in_ |
| Production database password / connection string | `db push`, backups, restores | Nasimul Labib | _fill in_ |
| App `ADMIN` role at facility 1 | Approving staff in the app | Shelter director + team admin | _fill in_ |

Passwords and tokens are shared privately (in person or a password manager),
never in the repository, a PR, Jira, Discord or email.

## 1. Local environment

The local stack is a private copy of everything: React on
<http://localhost:5173> and Supabase (Postgres, Auth, API, Studio, Mailpit) in
Docker, with all migrations and a ready-made `admin@example.com` administrator.
It never touches the hosted database.

Pick one:

| Option | You install | Start with |
| --- | --- | --- |
| One command | Node.js 22, Docker Desktop, Git | `scripts/dev-up.sh` |
| Dev container | Docker Desktop, VS Code + Dev Containers extension | VS Code > **Reopen in Container**, then `scripts/dev-up.sh` |
| Step by step | Node.js 22, Docker Desktop, Git | [LOCAL_DEVELOPMENT.md](LOCAL_DEVELOPMENT.md) sections 1-6 |

All three end at the same place: open <http://localhost:5173>, sign up as
`admin@example.com` with any 8+ character password, and you are an
administrator. Confirmation emails land in Mailpit at <http://127.0.0.1:54324>.

`npx supabase@2 db reset` rebuilds the local database from the migrations and
seed whenever you want a clean slate.

## 2. Repository layout that matters for operations

| Path | What it is |
| --- | --- |
| `frontend/` | The React app. `frontend/vercel.json` turns off Vercel's own Git deploys and rewrites every path to `index.html`. |
| `supabase/migrations/` | The database schema, in order. The source of truth; never edit one that has been applied, add a new one. |
| `supabase/seed.sql` | Local-only seed (facility 1, roles, local admin). Never runs on the hosted database. |
| `supabase/tests/` | SQL regression tests run by CI. |
| `scripts/dev-up.sh` | One-command local start. |
| `scripts/health-check.sh` | Checks production (or any deployment) is up. |
| `scripts/db-backup.sh`, `scripts/db-restore.sh` | Database backup and restore. |
| `scripts/verify-migration-restore.sh` | Local drill: migrations + backup + restore with fictional data. |
| `.github/workflows/` | CI, deploys and health checks ([section 4](#4-automated-build-test-and-deploy)). |
| `.devcontainer/` | The containerized development environment. |
| `.env.example` | Every environment variable the app reads, with local defaults. |

## 3. Configuration and secrets

The full tables (every variable and secret, where to get it) are in
[DEPLOYMENT.md > Configuration, variables and secrets](DEPLOYMENT.md#configuration-variables-and-secrets).
The rules:

1. **Nothing secret is in git.** `.env` and `.env.*` are git-ignored; only
   `.env.example` (local, public values) is committed.
2. **`VITE_*` values are public.** Vite bakes them into the JavaScript bundle.
   Only the Supabase URL, the *publishable* key, the facility ID and the site
   URL go there. Never the Supabase secret / `service_role` key or the database
   password.
3. **Where each kind of setting lives:**

   | Place | Holds | Secret? |
   | --- | --- | --- |
   | GitHub > Settings > Secrets and variables > Actions | `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` | Token yes |
   | Vercel > Project > Settings > Environment Variables | `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_FACILITY_ID`, `VITE_SITE_URL` (per Production / Preview) | No (public) |
   | Supabase dashboard | Auth Site URL and redirect URLs, email/SMTP settings, database password, secret keys | Password and keys yes |
   | Your own `.env` (local only) | Local Supabase URL and key | No |

4. **Changing a `VITE_*` value** has no effect until the next deploy (merge to
   `main`, or Actions > **Vercel deploy** > Run workflow on `main`).
5. **Rotate** the Vercel token and the database password when someone with
   access leaves the team, and at handoff ([HANDOFF.md](HANDOFF.md#4-rotate-secrets)).
   A new Vercel token goes into the `VERCEL_TOKEN` repository secret; a new
   database password only affects people who run `db push` and backups.

## 4. Automated build, test and deploy

Everything runs in GitHub Actions; nothing is deployed from a laptop.

| Workflow | Runs on | What it does | Needs secrets |
| --- | --- | --- | --- |
| [CI](../.github/workflows/ci.yml) (`frontend` job) | Every PR, every push to `main` | `npm ci`, ESLint, Vitest, type-check + production build | No |
| [Supabase migrations](../.github/workflows/supabase.yml) (`validate`, `gateway`) | PRs that change `supabase/` or the DB test scripts | Applies every migration to an empty Postgres, runs the SQL tests and the bin-concurrency test; starts a local Supabase and tests Auth + API grants | No |
| [Vercel deploy](../.github/workflows/vercel-deploy.yml) | Every same-repo PR (preview), every push to `main` (production) | `vercel pull` / `build` / `deploy --prebuilt`; comments the preview URL on the PR | `VERCEL_*` |
| [Health check](../.github/workflows/health-check.yml) | Every 6 hours, and on demand | `scripts/health-check.sh` against production | No |

Reproduce CI locally before pushing:

```bash
cd frontend && npm ci && npm run lint && npm test && npm run build
```

Make the checks required in Settings > Branches > `main` (require `frontend`
and `validate`), so nothing merges red.

Database migrations are **not** applied automatically: merging a migration
changes nothing in the hosted database until someone runs `supabase db push`
([section 5](#5-releasing-a-change)).

## 5. Releasing a change

Follow [STAGING_AND_RELEASES.md](STAGING_AND_RELEASES.md) every time. In short:

1. Open a PR from a branch in this repository; wait for green checks and the
   `Preview deployed: https://...` comment.
2. If the PR adds migrations, apply them to staging (`supabase link` to the
   staging ref, `db push --dry-run`, `db push`).
3. Smoke test the preview (sign in, guests, tonight's list, the changed feature).
4. Get one approval.
5. If the PR has a migration: back up production (`scripts/db-backup.sh production`).
6. Apply migrations to production (`supabase link --project-ref llfowvjwrpgebvgqoeiw`, `db push`).
7. Merge. Production deploys in about a minute.
8. Smoke test production read-only, and run the health check
   (`scripts/health-check.sh`, or Actions > **Health check** > Run workflow).

**Rollback:** Vercel > project > Deployments > last good production deployment
> **Instant Rollback**, then revert the commit on `main`. Database changes are
undone with a new migration, or a restore for lost data.

### Staging environment status

The staging design (PR previews pointed at a separate `bvoa-staging` Supabase
project through Vercel **Preview** environment variables) is in
[STAGING_AND_RELEASES.md > One-time staging setup](STAGING_AND_RELEASES.md#one-time-staging-setup).

As of 2026-12-05 the `bvoa-staging` project has **not been created** and
Vercel has no Preview variables, so **previews still use the production
database**. Until the account owner completes that setup, treat every preview
as live (test guest names only) and skip release step 2. To check a preview
against staging once it exists:

```bash
APP_URL='https://<preview-url>' SUPABASE_URL='https://<staging-ref>.supabase.co' \
  SUPABASE_PUBLISHABLE_KEY='<staging publishable key>' scripts/health-check.sh
```

## 6. Health checks and logs

### Health check

`scripts/health-check.sh` makes four read-only requests and prints PASS/FAIL
for each:

| Check | Passes when | A failure usually means |
| --- | --- | --- |
| Frontend home page | Vercel returns 200 and the app shell | Vercel outage, broken deploy, project paused |
| Frontend deep link `/login` | 200 and the app shell | `frontend/vercel.json` rewrites broken |
| Supabase Auth `/auth/v1/health` | 200 | Supabase project paused or down; staff cannot sign in |
| Anonymous call to `list_guests` | Refused with 401/403/404 | 5xx/no answer: API or database down. 2xx: **data exposed**, a grant is wrong |

Run it any time (`scripts/health-check.sh`, needs only `bash` and `curl`). The
**Health check** workflow runs it every 6 hours. A failed run is a red X in the
Actions tab, and GitHub emails the person who last changed the workflow's
schedule, so that person should be whoever is on call (re-save the file to take
over). GitHub pauses scheduled workflows after 60 days without repository
activity; the Actions tab shows a banner to re-enable it.

### Where the logs are

| What happened | Where to look |
| --- | --- |
| A deploy failed or a PR check is red | GitHub > Actions > the run > the failed step |
| What is live in production, and when it changed | Vercel > project > **Deployments** (each one links its build log); GitHub > **Deployments** > `Production` |
| Requests to the site (status codes, paths) | Vercel > project > **Logs** |
| A database function errored, permission denied, slow queries | Supabase > **Logs** > *API* (PostgREST requests) and *Postgres* (errors raised by functions, e.g. `bvoa_require_permission`) |
| Sign-in, sign-up, password reset, emails | Supabase > **Logs** > *Auth* |
| Database size, connections, CPU | Supabase > **Reports** |
| Security and performance warnings | Supabase > **Advisors** |
| What a staff member did in the app | The app's own activity records (Guests > profile history, Reports); stored in the database, so they are in backups |

The browser console (F12 > Console / Network) on the staff member's device
shows the exact failing request and its error message; ask for a screenshot of
it when someone reports a problem.

## 7. Backups and recovery

Full procedure: [STAGING_AND_RELEASES.md > Backups](STAGING_AND_RELEASES.md#backups)
and [DATABASE_SCHEMA_AND_OPERATIONS.md](DATABASE_SCHEMA_AND_OPERATIONS.md#backup-and-restore-runbook).

- **Take one:** `DB_URL='<session pooler connection string>' scripts/db-backup.sh production`
  writes `backups/production-<time>/schema.sql` + `data.sql` (all rows in
  `public` and `auth`). Needs Docker and Node.
- **Restore:** `DB_URL='<target>' scripts/db-restore.sh backups/<folder>` replaces
  every row in one transaction (all or nothing) after you type `restore`.
- **New project after a total loss:** create the project, `supabase db push`,
  restore, update Vercel Production variables and the Auth URLs, redeploy.
- **When:** before every release with a migration, weekly while the shelter
  uses the app, and before any manual SQL. On the free plan these are the only
  backups, so a week without one means up to a week of lost records.
- **Practise:** `scripts/verify-migration-restore.sh` (fictional data, local
  only) once per semester and after big schema changes.
- **Backups contain confidential guest data.** Keep them on an encrypted
  personal drive or the shelter's private storage; never in git, chat or email.
  Delete old ones.

## 8. Routine operations

| When | Task | Who |
| --- | --- | --- |
| Every release | The release checklist, including a backup if there is a migration | Whoever merges |
| Weekly | Take a production backup; glance at the Health check runs in Actions | Ops owner |
| Monthly | Supabase > Advisors (fix new warnings); Supabase > Reports (database size vs. plan limit); `npm audit` in `frontend/` | Ops owner |
| Each semester / team change | Restore drill; update the access table above; rotate the Vercel token and database password if anyone left | Ops owner + backup owner |
| When staff change at the shelter | Approve new accounts and remove leavers on the app's Admin page | Shelter admin |

Free Supabase projects pause after about a week with no activity. Nightly use
by the shelter keeps it awake; if it pauses (e.g. over a break), open the
project in the Supabase dashboard and press **Restore**.

## 9. When something breaks

Run `scripts/health-check.sh` first; it tells you which layer is failing.

| Symptom | Check | Fix |
| --- | --- | --- |
| Site does not load at all | Health check frontend lines; Vercel Deployments | Instant Rollback to the last good deployment; check [Vercel status](https://www.vercel-status.com) |
| Site loads, sign-in fails for everyone | Health check Auth line; Supabase dashboard project status | Restore a paused project; check [Supabase status](https://status.supabase.com); Auth logs |
| Signed in, but pages show errors or "function does not exist" | Supabase Postgres logs; was a migration merged but not pushed? | `npx supabase@2 db push` to production; or roll back the frontend |
| One person gets "403" / sees nothing | Their roles on the app's Admin page | Assign the right role at facility 1 |
| Sign-up / reset emails never arrive | Supabase Auth logs (rate limit) | Configure custom SMTP (see DEPLOYMENT.md, issue #105) |
| Wrong or lost data | When it went wrong; the newest backup before that | Restore that backup (all rows) after agreeing with the shelter what recent entries will be lost |
| Deploy workflow fails with "Missing repository secrets" | GitHub repository secrets | Re-add the `VERCEL_*` secrets (a new token from vercel.com/account/tokens) |
| Health check emails stopped | Actions tab banner | Re-enable the scheduled workflow |

After any incident, write two lines in the Jira ticket or PR: what happened and
what fixed it.

## 10. Related documents

- [LOCAL_DEVELOPMENT.md](LOCAL_DEVELOPMENT.md): local stack step by step
- [DEPLOYMENT.md](DEPLOYMENT.md): architecture, pipelines, every variable and secret, one-time account setup
- [STAGING_AND_RELEASES.md](STAGING_AND_RELEASES.md): the release checklist, staging setup, backups
- [DATABASE_SCHEMA_AND_OPERATIONS.md](DATABASE_SCHEMA_AND_OPERATIONS.md): schema, migrations, recovery runbook
- [AUTHENTICATION_AND_AUTHORIZATION.md](AUTHENTICATION_AND_AUTHORIZATION.md): roles, permissions, approving staff
- [TESTING.md](TESTING.md): what the automated tests cover
- [HANDOFF.md](HANDOFF.md): transferring the system to Bigger Vision
- [DEPLOYMENT_WALKTHROUGH_SIGNOFF.md](DEPLOYMENT_WALKTHROUGH_SIGNOFF.md): teammate validation and backup-owner walkthrough
