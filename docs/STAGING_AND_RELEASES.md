# Staging, releases and backups

This is the checklist for shipping a change to the live app, plus how to back
up and restore the database. Anyone on the team with the access listed below
should be able to follow it without help. For how the pieces fit together, see
[DEPLOYMENT.md](DEPLOYMENT.md); for the overview of all operations (health
checks, logs, routine tasks, incidents), see [OPERATIONS_GUIDE.md](OPERATIONS_GUIDE.md).

> **Staging status (2026-12-05):** the `bvoa-staging` Supabase project and the
> Vercel Preview variables are not set up yet, so previews use the production
> database. Until [One-time staging setup](#one-time-staging-setup) is done,
> treat previews as live and skip release step 2.

## The three environments

| Environment | Frontend | Database | Who uses it |
| --- | --- | --- | --- |
| Local | `npm run dev` on your computer | Local Supabase in Docker ([LOCAL_DEVELOPMENT.md](LOCAL_DEVELOPMENT.md)) | You, while coding |
| **Staging** | The Vercel **preview** deployment that every pull request gets (URL is commented on the PR) | A **separate** Supabase project, `bvoa-staging` | The team, to check a release before it goes live |
| Production | <https://bvoa-facility-management-web-app.vercel.app> (deployed on every merge to `main`) | Supabase project `llfowvjwrpgebvgqoeiw` | The shelter |

Staging needs no extra servers or workflows. Vercel already builds a preview of
every pull request; staging is simply that preview pointed at its own database
through Vercel's **Preview** environment variables. Until those variables are
set, previews fall back to the production database (see
[One-time staging setup](#one-time-staging-setup)).

## Access you need

| To do this | You need |
| --- | --- |
| Open a release PR, read the preview URL | Write access to the GitHub repository |
| Apply migrations to staging or production | The Supabase project's **database password** (from the project owner, privately), and to be logged in with `npx supabase@2 login` |
| Take or restore a backup | The database's **connection string** (Supabase dashboard > **Connect** > **Session pooler**; it contains the password). Docker running, and `psql` for restores |
| Roll back the frontend | Membership of the Vercel team that owns the project |

Never paste a password or connection string into the repository, a PR, Jira or
a chat. On Windows, run the shell commands below in **Git Bash**.

## Releasing a change (the repeatable process)

Do this for every change that should reach the shelter. Copy the checklist into
the PR description and tick it as you go.

```markdown
- [ ] 1. PR is open from a branch in this repo, CI is green
- [ ] 2. Migrations (if any) applied to STAGING
- [ ] 3. Preview (staging) smoke test passed
- [ ] 4. PR reviewed and approved
- [ ] 5. Production backup taken (only if the PR has a migration)
- [ ] 6. Migrations applied to PRODUCTION
- [ ] 7. PR merged, production deploy finished
- [ ] 8. Production smoke test passed
```

### 1. Open the pull request

Push your branch to this repository (not a fork: forks get no preview) and open
a PR into `main`. Wait for the checks (`frontend`, plus `validate` and
`gateway` from the **Supabase migrations** workflow if you touched `supabase/`) and for the **Vercel deploy** workflow
to comment `Preview deployed: https://...` on the PR. That URL is staging.

### 2. Apply new migrations to staging

Skip this step if the PR adds nothing under `supabase/migrations/`.

```bash
npx supabase@2 link --project-ref <staging-ref>   # asks for the STAGING database password
npx supabase@2 db push --dry-run                  # lists what it will apply; check it is only your new files
npx supabase@2 db push
```

`<staging-ref>` is in the staging project's URL
(`https://supabase.com/dashboard/project/<ref>`).

### 3. Smoke test the preview

Open the preview URL and check, in this order:

1. Sign in works (use your staging account, not a production one).
2. Open the browser's developer tools > Network, reload, and confirm requests
   go to `<staging-ref>.supabase.co`, **not** `llfowvjwrpgebvgqoeiw`. If they go
   to production, stop: the Preview environment variables are missing.
3. Guests page loads; add a test guest and find it with search.
4. Tonight's guest list loads; add the test guest and change their status.
5. Whatever the PR changed works as described in the PR.

Write "Smoke test passed on <preview URL>" in a PR comment.

### 4. Review

At least one other teammate approves the PR.

### 5. Back up production (only for PRs with a migration)

```bash
DB_URL='<production session pooler connection string>' scripts/db-backup.sh production
```

This takes about a minute and writes `backups/production-<time>/`. Keep that
folder until the release is confirmed good. See [Backups](#backups) below.

### 6. Apply migrations to production

```bash
npx supabase@2 link --project-ref llfowvjwrpgebvgqoeiw   # asks for the PRODUCTION database password
npx supabase@2 db push --dry-run
npx supabase@2 db push
npx supabase@2 link --project-ref <staging-ref>           # point your clone back at staging
```

Do this right before merging, so the live frontend never calls a database
function that does not exist yet. Migrations should only add things (new
tables, columns, functions), so the current live frontend keeps working with
them for the minute until the new one is deployed.

### 7. Merge

Merge the PR on GitHub. The **Vercel deploy** workflow builds and publishes
production in about a minute; it shows under the repository's **Actions** tab
and **Deployments** (`Production`).

### 8. Smoke test production

Repeat step 3 on <https://bvoa-facility-management-web-app.vercel.app>, but
do not create test guests in production: only check that sign-in, the guest
list and tonight's list load, and look at the changed feature without saving
anything. Then run `scripts/health-check.sh` (or Actions > **Health check** >
Run workflow) and confirm every line says PASS. Note "Released" in the PR or
Jira ticket.

### If something goes wrong

| Problem | Fix |
| --- | --- |
| The new frontend is broken | Vercel dashboard > project > **Deployments** > last good production deployment > **Instant Rollback**. Then open a PR that reverts the bad commit. |
| A migration broke data or functions | Write a new migration that undoes it and release that. If data was lost, [restore the backup](#restoring) from step 5. |
| Deploy workflow failed | Actions tab > the failed **Vercel deploy** run > read the error. Re-run it with **Run workflow** on `main` once fixed. |

## One-time staging setup

Done once by whoever owns the Supabase and Vercel accounts. Until it is done,
previews use the production database, so treat them as live.

1. **Create the staging database.** In Supabase, create a new project named
   `bvoa-staging` (free plan) in the `SWE-Domain` organization. Save its
   database password somewhere private. If Supabase refuses because of the free
   project limit, a teammate can create it in their own account and invite the
   owner.
2. **Create the schema.** From a clone of the repository:
   ```bash
   npx supabase@2 link --project-ref <staging-ref>
   npx supabase@2 db push
   ```
3. **Create the first staging admin.** The migrations create no facility or
   staff. In the staging project's **SQL Editor**, run the contents of
   `supabase/seed.sql` after replacing `admin@example.com` with your own email,
   then sign up on a preview with that email. Approve teammates from the Admin
   page as usual.
4. **Staging sign-in links.** Staging project > Authentication > URL
   Configuration: set **Site URL** to
   `https://bvoa-facility-management-web-app.vercel.app` and add
   `https://bvoa-facility-management-web-app-*.vercel.app/**` to
   **Redirect URLs**, so confirmation emails open a preview.
5. **Point previews at staging.** Vercel > project > Settings > Environment
   Variables. For the **Preview** environment only (leave Production as it is):

   | Variable | Value |
   | --- | --- |
   | `VITE_SUPABASE_URL` | `https://<staging-ref>.supabase.co` |
   | `VITE_SUPABASE_PUBLISHABLE_KEY` | staging project > Settings > API Keys > publishable key |
   | `VITE_FACILITY_ID` | `1` |

6. **Check it.** Push any commit to an open PR, open the new preview, and
   confirm step 3.2 above (requests go to the staging ref).

Free Supabase projects pause after a week without use. If staging is paused,
open it in the Supabase dashboard and press **Restore**; it takes a few
minutes.

## Backups

The Supabase free plan gives us no backups we can restore from the dashboard,
so we take our own with two scripts in `scripts/`:

- `scripts/db-backup.sh` dumps the schema (`schema.sql`) and all rows in the
  `public` and `auth` schemas (`data.sql`: guests, staff, roles, sign-in
  accounts with their password hashes) into `backups/<label>-<time>/`.
- `scripts/db-restore.sh` replaces all rows in a database with a backup's rows.

`backups/` is git-ignored. **A backup holds confidential guest data**: keep it
on your own computer or the team's private drive, never in git, Jira, Discord
or email, and delete old ones.

### When to back up

- Before every release that has a migration (release step 5).
- Once a week while the shelter is using the app, and before any manual change
  in the Supabase SQL Editor.

### Taking a backup

```bash
DB_URL='<session pooler connection string>' scripts/db-backup.sh production
```

Use the **Session pooler** string from Supabase dashboard > **Connect** (the
direct connection only works over IPv6). Docker must be running.

### Restoring

`db-restore.sh` deletes every row in the target database's `public` and `auth`
schemas and loads the backup in a single transaction: if anything fails,
nothing changes. It asks you to type `restore` first.

**Into a database that has the same migrations as the backup** (the usual
case, e.g. undoing bad data in production):

```bash
DB_URL='<target connection string>' scripts/db-restore.sh backups/production-20261117T021734Z
```

**Into a brand-new Supabase project** (production project lost or deleted):

1. Create the project, then `npx supabase@2 link --project-ref <new-ref>` and
   `npx supabase@2 db push` to build the schema from the migrations.
2. Run `db-restore.sh` with the new project's connection string.
3. Update the Vercel **Production** variables (`VITE_SUPABASE_URL`,
   `VITE_SUPABASE_PUBLISHABLE_KEY`) and the Supabase Auth URL configuration as
   in [DEPLOYMENT.md](DEPLOYMENT.md), then redeploy (Actions > **Vercel deploy**
   > Run workflow on `main`).

Staff keep their passwords after a restore, because the `auth` schema is
restored too.

### Practise a restore

Once per semester (and after big schema changes) prove the backups work,
using your local stack so no real data leaves your computer:

```bash
npx supabase@2 start                     # local stack, from the repository root
npx supabase@2 db reset --no-seed        # empty local database with the current migrations
DB_URL='postgresql://postgres:postgres@127.0.0.1:54322/postgres' \
  scripts/db-restore.sh backups/<production backup folder>
```

Then run the frontend against the local stack ([LOCAL_DEVELOPMENT.md](LOCAL_DEVELOPMENT.md))
and sign in with your production account. When done, `npx supabase@2 db reset`
deletes the copied data.

This exact sequence was tested on 2026-11-17 against a local stack with all
migrations up to `20261031000000`: after the restore, the original account
signed in with its original password, `list_guests` returned the backed-up
guests, and new rows continued the ID numbering.

### Verify current migrations and restore integrity

For a repeatable check using only fictional data, run this from the repository
root. It applies every current migration to a fresh local database, creates a
linked facility/guest/room/program/reservation fixture, backs it up, restores
it into a schema-only local database, and asserts the relationships and a
post-restore ID sequence.

```bash
scripts/verify-migration-restore.sh
```

This resets the local database twice and retains the generated local backup in
`backups/`. It requires Docker and the Supabase CLI; the local database
container supplies `psql` when it is not installed on the host. It never
connects to a hosted database or uses real guest data.
