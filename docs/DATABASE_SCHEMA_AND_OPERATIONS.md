# Database schema, migrations, and recovery

This is the current database reference for the BVoA Facility Management App.
The application data lives in PostgreSQL's `public` schema in Supabase. Supabase
also owns the `auth` schema, which stores sign-in identities and password hashes.
Database changes are the versioned SQL files in
[`supabase/migrations/`](../supabase/migrations/); treat those files as the
source of truth for the physical schema.

The diagram deliberately shows persisted relationships, rather than the RPC
functions and reports built on top of them. It is current through
`20261202010000_complete_survey_permission_workflow.sql`.

## Entity-relationship diagram

```mermaid
erDiagram
    facility ||--o| facility_settings : configures
    facility ||--o{ room : contains
    room ||--o{ bed : contains
    facility ||--o{ storage_bin : owns
    facility ||--o{ facility_guest_types_enabled : enables
    bed ||--o{ bed_tags : has
    tags ||--o{ bed_tags : labels
    storage_bin ||--o{ storage_bin_tags : has
    tags ||--o{ storage_bin_tags : labels

    staff_users ||--o{ facility_staff_roles : receives
    facility ||--o{ facility_staff_roles : scopes
    roles ||--o{ facility_staff_roles : grants
    roles ||--o{ role_permissions : includes
    permissions ||--o{ role_permissions : permits
    staff_users ||--o{ facility_staff_permission_overrides : overrides
    facility ||--o{ facility_staff_permission_overrides : scopes
    permissions ||--o{ facility_staff_permission_overrides : changes

    facility ||--o{ reservation_requests : receives
    staff_users ||--o{ reservation_requests : creates
    reservation_requests ||--|| reservations : becomes
    facility ||--o{ reservations : hosts
    guests o|--o{ reservations : checks_in_as
    room o|--o{ reservations : stays_in
    reservations ||--o{ bin_assignments : has
    storage_bin ||--o{ bin_assignments : is_assigned
    staff_users ||--o{ bin_assignments : assigns
    reservations ||--o{ check_in_confirmations : confirms
    staff_users ||--o{ check_in_confirmations : records

    guests ||--o{ guest_emergency_contact : has
    guests ||--o{ guest_intake_survey : completes
    guests ||--o{ guest_suspensions : receives
    facility ||--o{ guest_suspensions : scopes
    facility ||--o{ suspension_rules : defines
    guests ||--o{ activities : attends
    facility ||--o{ activities : records
    facility ||--o{ facility_events : schedules

    facility ||--o{ shelter_programs : runs
    shelter_programs ||--o{ program_participations : has
    guests ||--o{ program_participations : joins
    staff_users ||--o{ program_participations : records
    shelter_programs o|--o{ storage_bin : allocates
```

## Table guide

| Area | Tables | Purpose and important relationships |
| --- | --- | --- |
| Facility configuration | `facility`, `facility_settings`, `room`, `bed`, `storage_bin`, `facility_guest_types_enabled`, `tags`, `bed_tags`, `storage_bin_tags` | A facility owns rooms, bins, guest-type settings, and scheduled settings. Rooms contain beds. Tags are reusable labels for beds and bins. A bin may be allocated to one facility program. The current nightly workflow allocates **storage bins**; the `bed` tables remain the physical-layout model. |
| Staff access | `staff_users`, `roles`, `permissions`, `role_permissions`, `facility_staff_roles`, `facility_staff_permission_overrides` | `staff_users` are application identities; Supabase Auth is the sign-in identity provider. Roles and direct permission overrides are always scoped to a facility. `role_permissions` is the role-to-permission join table. |
| Guest records | `guests`, `guest_emergency_contact`, `guest_intake_survey`, `guest_suspensions`, `suspension_rules` | Guest profiles can be merged through `guests.merged_into_guest_id`. Contacts belong to a guest and only one may be primary. Intake responses are confidential JSON data and are accessed through permission-checked functions. Suspensions and their rules are facility-scoped. |
| Nightly reservations | `reservation_requests`, `reservations`, `bin_assignments`, `check_in_confirmations` | A request has at most one reservation (`reservations.request_id` is unique). A reservation can check in a guest, optionally reference a room, receive bin-assignment history, and have confirmation records for the entrance and storage-area stations. Partial unique indexes allow at most one active bin assignment per bin and per reservation. |
| Programs and activities | `shelter_programs`, `program_participations`, `activities`, `facility_events` | Programs belong to a facility. Participation connects a guest to a program and preserves start/end dates. Bins can be allocated to a program only within the same facility. Activities record guest attendance; facility events define the recurring automatic or manual activity schedule. |

`auth.users` and other objects in the `auth` schema are managed by Supabase and
are intentionally not modeled as application tables. Backups include them so
staff can still sign in after a full restore.

## Data and access rules

- The database enforces facility boundaries for the operational workflow. For
  example, a bin assignment must match the reservation's facility.
- Reservation, bin-assignment, and participation records retain history rather
  than being overwritten. `released_at`, `ended_on`, and reservation status
  describe the current state.
- The database has Row Level Security (RLS) enabled for application tables.
  Browser access is through `SECURITY DEFINER` RPC functions that first check
  the caller's facility permission; do not grant direct table access to the
  browser client.
- Treat guest, intake-survey, reservation, staff, and `auth` data as
  confidential. Do not place real exports in git, Jira, issue comments, chat,
  or screenshots.

## Making a schema change

Run these commands from the repository root. They affect only the local
Supabase stack until the hosted-apply step.

1. Create a new migration:

   ```bash
   npx supabase@2 migration new describe_the_change
   ```

2. Write the forward-only SQL in the new file under `supabase/migrations/`.
   Do not edit a migration that has reached `main` or a hosted database.
   For a new table, enable RLS and expose required browser operations through
   permission-checking `SECURITY DEFINER` functions.
3. Validate from an empty local schema:

   ```bash
   npx supabase@2 start
   npx supabase@2 db reset
   ```

4. Review the migration in a pull request. The Supabase CI workflow also
   applies the migration set to disposable PostgreSQL.
5. Before applying a risky production change, make a backup. After approval,
   use the documented hosted-database process:

   ```bash
   npx supabase@2 link --project-ref llfowvjwrpgebvgqoeiw
   npx supabase@2 db push --dry-run
   npx supabase@2 db push
   ```

`db push` records applied migrations. Prefer it to pasting SQL into the
Supabase SQL Editor, which would leave the migration history out of sync.

### Correcting a released migration

Migrations do not roll back automatically. Create and review a **new**
compensating migration that safely reverses the schema or data change. If data
may be at risk, stop and take a backup first. See
[DEPLOYMENT.md](DEPLOYMENT.md#rolling-back) for the release rollback policy.

### Why the migrations are not merged into one file (issue #115)

There are about 90 migration files. Merging them into one is **not** recommended before handover:

- **Production already applied every file.** Supabase records each applied file by its timestamp in `supabase_migrations.schema_migrations`. If those files are replaced by one new file, `supabase db push` sees an unapplied migration and tries to run the whole schema again on production. That fails on objects that already exist, or worse, partly succeeds.
- **The history explains the schema.** Many files exist to fix or tighten an earlier one (security grants, permission checks, bin rules). The pull request that added each file explains why it exists.
- **Speed is not a problem.** CI applies all files to an empty database in seconds.

If the team still wants a single baseline after the first release, do it once, on purpose, with everyone's migrations merged first:

1. Take a backup (see the runbook below).
2. On a branch, run `npx supabase@2 migration squash` (it keeps the version of the newest file), or dump the schema into one new baseline file.
3. Tell every hosted database that the old versions are gone and the baseline is applied, using `npx supabase@2 migration repair <version> --status reverted` for each old version and `--status applied` for the baseline. Run `npx supabase@2 migration list` before and after to check.
4. Check that CI and `supabase/tests/` still pass against the baseline, and that `supabase db push --dry-run` reports nothing to apply.
5. Merge, and ask everyone to rebase open branches. Any open PR that adds a migration must keep a newer timestamp than the baseline.

## Backup and restore runbook

The provided scripts create a schema reference and a full data export:

```bash
DB_URL='<session-pooler-connection-string>' scripts/db-backup.sh production
```

This creates `backups/production-<UTC timestamp>/` containing:

- `schema.sql` — database objects for reference and disaster recovery.
- `data.sql` — data in the `public` and `auth` schemas, including guest and
  staff data.

Use the Supabase Dashboard's **Connect → Session pooler** connection string.
It contains the database password, so keep it out of source control and chat.
`backups/` is git-ignored, but it must still be stored only in the team's
approved private location.

Take a backup before every release with a migration, once a week while the
system is in use, and before manual changes in the Supabase SQL Editor.

### Restore safely

`db-restore.sh` is intentionally destructive: it deletes every row in the
target's `public` and `auth` schemas and replaces them with the backup within
one transaction. It requires the target to already have the same schema as the
backup and asks for a typed `restore` confirmation.

```bash
DB_URL='<target-session-pooler-connection-string>' \
  scripts/db-restore.sh backups/production-<UTC timestamp>
```

For a replacement Supabase project, first create the project, link it, and run
`npx supabase@2 db push` to build the schema. Then restore `data.sql`, update
the production environment variables and Supabase Auth URLs, and redeploy.

### Practise and verify recovery

Never rehearse a restore against production. The repeatable local check uses
only fictional fixture data and verifies the restored relationships and ID
sequences:

```bash
scripts/verify-migration-restore.sh
```

It starts/resets the local Supabase stack twice and leaves the generated local
backup in `backups/`. Run it after significant schema changes and at least once
per semester. Detailed release and recovery steps are in
[STAGING_AND_RELEASES.md](STAGING_AND_RELEASES.md).
