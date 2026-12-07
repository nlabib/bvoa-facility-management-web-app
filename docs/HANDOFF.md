# Client handoff: transferring the system to Bigger Vision of Athens

This is the plan and checklist for handing the app, its code and its hosting
accounts from the KSU student team to Bigger Vision of Athens (BVoA) at the end
of the project, so the shelter keeps working after the students leave. Day-to-day
operation after the handoff is in [OPERATIONS_GUIDE.md](OPERATIONS_GUIDE.md).

Nothing in this document has been executed yet. Transfers move ownership and
some cannot be undone without the receiving side's help, so do them together
with BVoA on an agreed date, in this order, and tick each box.

## 1. What BVoA receives

| Item | Today | After handoff |
| --- | --- | --- |
| Source code, history, issues, docs | GitHub `nlabib/bvoa-facility-management-web-app` | A GitHub account or organization BVoA controls |
| Frontend hosting | Vercel project in team `nlabibs-projects` | A Vercel account or team BVoA controls |
| Database, staff accounts, guest data | Supabase project `llfowvjwrpgebvgqoeiw` in the student team's organization | A Supabase organization BVoA controls |
| Production URL | <https://bvoa-facility-management-web-app.vercel.app> | Expected to stay the same (domains move with a transferred Vercel project; confirm after 3.3), or a BVoA domain |
| Documentation | `docs/` in the repository | Same; this file plus [OPERATIONS_GUIDE.md](OPERATIONS_GUIDE.md) are the starting points |
| Latest database backup | Taken by the team | Given to BVoA's named owner privately, then deleted from student machines |

## 2. Decisions BVoA needs to make first

- [ ] **Who owns the accounts.** A shared BVoA email (e.g. a director or IT
      mailbox), not a personal one, for GitHub, Vercel and Supabase. Name a
      primary and a backup person.
- [ ] **Plans and cost.** Today everything runs on free plans. Review before
      handoff:
  - Supabase Free pauses a project after about a week with no activity and
    has no restorable backups in the dashboard; the Pro plan adds daily
    backups and never pauses. See <https://supabase.com/pricing>.
  - Vercel's Hobby plan is for personal, non-commercial use; check whether an
    organization's internal tool qualifies, or use a Pro team. See
    <https://vercel.com/docs/plans/hobby>.
- [ ] **Email.** Supabase's built-in email only sends to project team members
      and a few per hour. For staff sign-up and password-reset emails, BVoA
      needs custom SMTP (any transactional email provider) in Supabase >
      Authentication > Emails. See issue #105 and DEPLOYMENT.md.
- [ ] **Domain (optional).** A custom domain such as `app.bvoa.org`: add it in
      Vercel > project > Domains and update the Supabase Auth URLs.
- [ ] **Ongoing support.** Who BVoA contacts for bugs after the semester.

## 3. Transfer steps (in this order)

### 3.1 Before the transfer

- [ ] All intended PRs merged; every migration applied to production
      (`npx supabase@2 migration list` shows no local-only migrations).
- [ ] CI is green on `main`; `scripts/health-check.sh` passes.
- [ ] Production backup taken with `scripts/db-backup.sh production` and kept
      privately until the handoff is confirmed.
- [ ] Demo and test data removed from production (test guests, test staff
      accounts), with the shelter's agreement.

### 3.2 GitHub repository

- [ ] BVoA creates its GitHub account or organization.
- [ ] Repository > Settings > General > Danger Zone > **Transfer ownership**
      to it. GitHub redirects the old URL and keeps issues, PRs and Actions
      history; collaborators may need to be re-invited.
- [ ] In the new location, check Settings > Secrets and variables > Actions
      still lists `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` (they
      are replaced in 3.3 anyway).
- [ ] Settings > Branches: branch protection on `main` (PRs + `frontend` and
      `validate` checks required).
- [ ] Update the clone URL in README.md and LOCAL_DEVELOPMENT.md if the
      redirect is not wanted long-term.

### 3.3 Vercel project

- [ ] BVoA creates a Vercel account (or team) and gives the current owner its
      team slug.
- [ ] Vercel > project > Settings > General > **Transfer Project** to BVoA's
      team; BVoA accepts. Deployments, domains and environment variables move
      with the project; see <https://vercel.com/docs/projects/transferring-projects>.
- [ ] BVoA creates a new token (vercel.com/account/tokens) and updates the
      repository secrets: `VERCEL_TOKEN`, `VERCEL_ORG_ID` (new team ID),
      `VERCEL_PROJECT_ID` (unchanged unless the project was recreated).
- [ ] Actions > **Vercel deploy** > Run workflow on `main`; confirm a new
      production deployment appears under BVoA's team.
- [ ] Delete the old student token at vercel.com/account/tokens.

### 3.4 Supabase project

- [ ] BVoA creates a Supabase organization (choose the plan, see section 2).
- [ ] Supabase > project > Settings > General > **Transfer project** to the
      BVoA organization (the current owner must be an owner of both, so BVoA
      invites them temporarily). The project ref, URL, keys and data stay the
      same, so the frontend needs no change.
- [ ] If transfer is not possible: create a new project in BVoA's
      organization, `supabase link` + `db push`, restore the backup with
      `scripts/db-restore.sh`, then update the Vercel Production variables
      (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`) and redeploy.
- [ ] Authentication > URL Configuration: Site URL and redirect URLs match the
      production URL (or new domain).
- [ ] Custom SMTP configured (section 2).

### 3.5 Staff accounts in the app

- [ ] At least two BVoA staff have the `ADMIN` role at facility 1.
- [ ] Student accounts removed or reduced to no role on the Admin page.

## 4. Rotate secrets

After 3.2-3.4, every credential a student has seen is replaced:

- [ ] Supabase > Project Settings > Database > **Reset database password**
      (stored by BVoA's owner in a password manager).
- [ ] Supabase > Project Settings > API Keys: roll the secret / `service_role`
      key if anyone outside BVoA ever had it. (The publishable key is public
      and can stay.)
- [ ] New Vercel token (done in 3.3).
- [ ] Remove students from the GitHub repository, Vercel team and Supabase
      organization, except anyone BVoA asks to keep for support.

## 5. Knowledge transfer

- [ ] Walk BVoA's owner through [OPERATIONS_GUIDE.md](OPERATIONS_GUIDE.md):
      health check, logs, rollback, backup, restore drill.
- [ ] They take one backup and run `scripts/health-check.sh` themselves.
- [ ] Record the session on the [sign-off sheet](DEPLOYMENT_WALKTHROUGH_SIGNOFF.md#part-c-client-handoff).

## 6. After the handoff

- [ ] Health check workflow passes in the new repository (Actions > **Health check** > Run workflow).
- [ ] BVoA's owner edits `.github/workflows/health-check.yml` once (any
      comment change) so failure emails go to them.
- [ ] Students delete their local backups and `.env` files containing hosted values.
- [ ] Update the "Who holds access" table in OPERATIONS_GUIDE.md.

## Handoff sign-off

| Role | Name | Date | Signature / initials |
| --- | --- | --- | --- |
| Student team ops owner | | | |
| Student team backup owner | | | |
| BVoA account owner | | | |
| BVoA director | | | |
