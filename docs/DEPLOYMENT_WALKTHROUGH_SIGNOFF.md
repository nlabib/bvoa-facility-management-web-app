# Deployment walkthrough and sign-off

This sheet proves that the deployment documentation works for someone other
than its author. A teammate follows the docs **on their own computer, without
help from the author** (the author may watch but not type or explain beyond
what the docs say). Every place they get stuck is a docs bug: note it, fix the
doc in a PR, and continue.

Copy this file into a PR comment or Jira ticket (or print it), fill it in, and
link the result from the ticket.

| Part | Proves | Jira |
| --- | --- | --- |
| A. Docs review | Deploy steps and restore approach reviewed by someone else | SCRUM-160 |
| B. Staging release by a teammate | Another member can deploy a release with the documented process | SCRUM-166, SCRUM-179 |
| C. Walkthrough with the backup owner | Deployment knowledge transferred; a second person can operate the system | SCRUM-185 |

**Participants**

| Role | Name | Date |
| --- | --- | --- |
| Doc author / ops owner | | |
| Reviewer / teammate (Parts A, B) | | |
| Backup owner (Part C) | | |

## Part A. Docs review (about 30 minutes)

The reviewer reads, in order: [OPERATIONS_GUIDE.md](OPERATIONS_GUIDE.md),
[DEPLOYMENT.md](DEPLOYMENT.md), [STAGING_AND_RELEASES.md](STAGING_AND_RELEASES.md).
For each question, answer from the docs alone:

- [ ] Where does the frontend run, where does the database run, and which one sees guest data?
- [ ] Which configuration values are secret, and where is each one stored?
- [ ] What happens automatically when a PR is merged, and what does **not** (migrations)?
- [ ] What are the 8 release steps, and which ones only apply when a PR has a migration?
- [ ] How do you roll back a broken frontend? A broken migration?
- [ ] How is a backup taken, where must it be kept, and what does a restore delete?
- [ ] How would you rebuild production in a brand-new Supabase project?
- [ ] Do previews use their own database today? (Answer: not until staging is set up.)

Unclear or wrong passages (page, section, problem):

| # | Doc / section | Problem | Fixed in PR |
| --- | --- | --- | --- |
| 1 | | | |
| 2 | | | |

- [ ] Reviewer: "I reviewed the deploy steps and the restore approach and they are clear and correct (after the fixes above)."

Reviewer signature / date: ______________________

## Part B. Staging release by a teammate (about 1-2 hours)

The teammate needs: write access to GitHub, Docker Desktop, Node.js 22, Git
(Windows: Git Bash). For step B5-B6 they also need the staging (or, if staging
does not exist yet, production) database password, given privately by the ops owner.

| # | Step (docs section) | Done | Time | Notes / where stuck |
| --- | --- | --- | --- | --- |
| B1 | Clone and start locally with `scripts/dev-up.sh` or the dev container ([OPERATIONS_GUIDE §1](OPERATIONS_GUIDE.md#1-local-environment)) | [ ] | | |
| B2 | Sign up as `admin@example.com` locally and open the Guests page | [ ] | | |
| B3 | Make a tiny change (e.g. a word in a page title), run the CI commands locally ([§4](OPERATIONS_GUIDE.md#4-automated-build-test-and-deploy)) | [ ] | | |
| B4 | Push a branch, open a PR, wait for green checks and the preview URL comment ([STAGING_AND_RELEASES step 1](STAGING_AND_RELEASES.md#1-open-the-pull-request)) | [ ] | | |
| B5 | Apply migrations to staging, or confirm the PR has none (step 2) | [ ] | | |
| B6 | Smoke test the preview, including the Network tab check (step 3); comment "Smoke test passed" | [ ] | | |
| B7 | Run `APP_URL=<preview URL> scripts/health-check.sh` (plus staging URL/key if staging exists) | [ ] | | |
| B8 | Take a backup of the staging database (or of the **local** database with `DB_URL='postgresql://postgres:postgres@127.0.0.1:54322/postgres'`) with `scripts/db-backup.sh` | [ ] | | |
| B9 | Restore that backup into the local database (STAGING_AND_RELEASES > [Practise a restore](STAGING_AND_RELEASES.md#practise-a-restore)) | [ ] | | |
| B10 | After approval, merge; confirm the new production deployment in Vercel / GitHub Deployments (step 7) | [ ] | | |
| B11 | Smoke test production read-only and run `scripts/health-check.sh` (step 8) | [ ] | | |
| B12 | Practise a rollback: identify the previous production deployment in Vercel and explain the Instant Rollback (do not press it unless production is broken) | [ ] | | |

PR used for this release: ______________________

- [ ] Teammate: "I deployed a release to staging and production using only the documented process."

Teammate signature / date: ______________________

## Part C. Walkthrough with the backup owner (about 1 hour)

The ops owner walks the backup owner through the system; the backup owner
drives the keyboard.

- [ ] Access: the backup owner can sign in to GitHub (admin), Vercel team, Supabase organization; they have the database password stored privately. Update "Who holds access" in [OPERATIONS_GUIDE.md](OPERATIONS_GUIDE.md#who-holds-access).
- [ ] Health: they run `scripts/health-check.sh` and the **Health check** workflow from the Actions tab, and read the summary.
- [ ] Logs: they find a recent deploy's build log in Vercel, a request in Supabase > Logs > API, and an Auth log entry.
- [ ] Secrets: they locate the three GitHub secrets and the Vercel environment variables (without revealing values), and explain which ones are public.
- [ ] Migrations: they run `npx supabase@2 db push --dry-run` against production and explain the output (no push needed if nothing is pending).
- [ ] Backup: they take a production backup with `scripts/db-backup.sh production` and store it on approved private storage.
- [ ] Restore drill: they restore it into their **local** stack and sign in with their production account, then `npx supabase@2 db reset` to remove the copy.
- [ ] Rollback: they show where Instant Rollback is in Vercel and explain when to use it vs. a revert PR.
- [ ] Incidents: for three rows of [When something breaks](OPERATIONS_GUIDE.md#9-when-something-breaks), they explain the first check and fix.
- [ ] Handoff: they read [HANDOFF.md](HANDOFF.md) and agree who does each transfer step.

Questions raised and answers:

| # | Question | Answer / doc updated |
| --- | --- | --- |
| 1 | | |

- [ ] Backup owner: "I can deploy, monitor, back up, restore and roll back the system without the ops owner."

Backup owner signature / date: ______________________
Ops owner signature / date: ______________________

## Part C (client handoff)

Use the same Part C checklist with BVoA's named account owner at handoff, then
complete the sign-off table at the end of [HANDOFF.md](HANDOFF.md).

## After sign-off

1. Attach or link the filled-in sheet in the Jira tickets above.
2. Merge any doc fixes found.
3. Move SCRUM-160 (Part A), SCRUM-166 and SCRUM-179 (Part B) and SCRUM-185 (Part C) to Done.
