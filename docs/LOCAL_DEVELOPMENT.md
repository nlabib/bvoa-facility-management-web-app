# Local development

This guide starts the whole app on your own computer: the React frontend plus
a private copy of Supabase (Postgres, Auth and the API the browser calls). Your
local database is empty, separate from the hosted one, and safe to break.

The browser signs in with Supabase Auth and calls database functions with
`supabase.rpc()`. See [DEPLOYMENT.md](DEPLOYMENT.md) for how these components
run in production.

```mermaid
flowchart LR
    browser([Browser<br/>localhost:5173]) -->|Vite dev server| app[React app<br/>frontend/]
    app -->|supabase-js<br/>auth + rpc| api[Local Supabase API<br/>127.0.0.1:54321]
    api --> db[(Local Postgres<br/>127.0.0.1:54322)]
    api --> mail[Mailpit<br/>127.0.0.1:54324]
```

## Quick start

Two ways to get the same result without following every step below:

- **One command (your own computer).** With Node.js 22 and Docker Desktop
  running, from the repository root (Windows: Git Bash):

  ```bash
  scripts/dev-up.sh
  ```

  It checks your tools, creates `.env` from `.env.example` if missing, starts
  the local Supabase stack (migrations + seed), installs frontend dependencies
  when needed and starts Vite. Stop with Ctrl+C, then `npx supabase@2 stop`.

- **Dev container (nothing installed but Docker and VS Code).** Install the VS
  Code **Dev Containers** extension, open the repository, choose **Reopen in
  Container**, then run `scripts/dev-up.sh` in the container's terminal.
  [`.devcontainer/devcontainer.json`](../.devcontainer/devcontainer.json) pins
  Node 22 and adds Docker, the Supabase CLI, `psql` and the GitHub CLI, and
  forwards the app (5173), API (54321), Studio (54323) and Mailpit (54324)
  ports to your computer, so <http://localhost:5173> works in your normal
  browser. The first build takes several minutes. (GitHub Codespaces also
  opens it, but there the browser cannot reach `127.0.0.1:54321`, so set
  `VITE_SUPABASE_URL` in `.env` to the forwarded 54321 URL.)

Either way, sign in as described in [step 6](#6-sign-in-as-the-local-administrator).
The steps below are what the script does, for when something goes wrong.

## 1. Install the tools (once)

| Tool | Version | Check with |
| --- | --- | --- |
| Git | any recent | `git --version` |
| Node.js | 22 (what CI uses; 20 or newer works) | `node --version` |
| Docker Desktop | any recent, **running** | `docker info` |

- **macOS:** `brew install node@22 git`, and install [Docker Desktop](https://www.docker.com/products/docker-desktop/).
- **Windows:** `winget install OpenJS.NodeJS.LTS Git.Git Docker.DockerDesktop`, then restart the terminal. Docker Desktop needs WSL 2, which its installer sets up.

You do not install the Supabase CLI separately: every command below runs it
with `npx supabase@2`, which downloads it on first use.

## 2. Get the code

```bash
git clone https://github.com/nlabib/bvoa-facility-management-web-app.git
cd bvoa-facility-management-web-app
cd frontend && npm ci && cd ..
```

(`github.com/BVoA-Dev-Team/bvoa-facility-management-web-app` redirects to the
same repository.)

## 3. Start the local Supabase stack

From the repository root, with Docker Desktop running:

```bash
npx supabase@2 start
```

The first run downloads the Supabase Docker images (a few GB, several
minutes); later starts take seconds. The command then:

1. creates an empty Postgres database,
2. applies every file in `supabase/migrations/` in order,
3. runs [`supabase/seed.sql`](../supabase/seed.sql), which creates facility 1
   with 30 storage bins, an `ADMIN` role with every permission, and a staff
   account `admin@example.com` that already has `ADMIN` at facility 1.

When it finishes it prints the local URLs and keys, including:

```text
API URL: http://127.0.0.1:54321
Publishable key: sb_publishable_...
```

Run `npx supabase@2 status` at any time to print them again.

## 4. Point the frontend at the local stack

Vite reads environment variables from the repository root (see
`frontend/vite.config.ts`). Copy the example file there; the copy is
git-ignored.

```bash
# macOS / Linux
cp .env.example .env
# Windows PowerShell
Copy-Item .env.example .env
```

`.env.example` already contains the Supabase CLI's standard local values:

```dotenv
VITE_SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH
VITE_FACILITY_ID=1
```

Compare them with what `supabase start` printed and change them in `.env` if
yours differ. These are local-only values, not secrets.

## 5. Start the frontend

```bash
cd frontend
npm run dev
```

Open <http://localhost:5173>.

## 6. Sign in as the local administrator

1. On the login page click **New staff member? Create an account** and register
   as `admin@example.com` with any password of 8+ characters.
2. Local Supabase does not require email confirmation, so you are signed in
   straight away, already approved, with the Admin page available.

To try the approval flow, sign up a second account (for example
`staff@example.com`): it sees the "waiting for approval" notice until the admin
gives it a role on the Admin page under **Add or Approve Staff**. Emails the app
would send (password resets and so on) appear in Mailpit at
<http://127.0.0.1:54324>; nothing is sent to a real inbox.

**Done when:** you can sign in as `admin@example.com`, open **Guests**, and
create a guest.

## Everyday commands

Run these from the repository root.

| Task | Command |
| --- | --- |
| Start the database stack | `npx supabase@2 start` |
| Start the frontend | `cd frontend && npm run dev` |
| Stop the stack (keeps data) | `npx supabase@2 stop` |
| Wipe local data, re-run all migrations and `seed.sql` | `npx supabase@2 db reset` |
| Print URLs and keys | `npx supabase@2 status` |
| Browse tables and run SQL | Supabase Studio at <http://127.0.0.1:54323> |
| Lint / build the frontend (what CI runs) | `cd frontend && npm run lint && npm run build` |

`db reset` deletes local sign-ups too, so sign up as `admin@example.com` again
afterwards.

## Changing the database

1. Create a migration file: `npx supabase@2 migration new describe_the_change`.
   This adds `supabase/migrations/<timestamp>_describe_the_change.sql`.
2. Write the SQL. New tables need `ALTER TABLE ... ENABLE ROW LEVEL SECURITY;`
   and the browser reaches data only through `SECURITY DEFINER` functions that
   call `bvoa_require_permission(...)` first and are granted to
   `authenticated` (follow `20261031000000_move_api_into_supabase_functions.sql`).
   Set a fixed `search_path`, revoke `EXECUTE` from `PUBLIC` and `anon`, and
   never grant client access to internal `bvoa_*` helpers or trigger functions.
3. Run `npx supabase@2 db reset` to apply all migrations from scratch and test
   the change in the app. Run the relevant SQL regression suite. The gateway
   CI job also runs `supabase/tests/security_baseline.sql` against local
   Supabase to catch RLS and function-grant regressions.
4. Never edit a migration that is already on `main`; add a new one instead.

Merging a migration does **not** change the hosted database. See
[Applying migrations to the hosted database](DEPLOYMENT.md#applying-migrations-to-the-hosted-database).

## Alternative: explicitly use the hosted database

If you intentionally want to use the hosted database, set
`VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in the repository-root
`.env` to the hosted project's values, then restart Vite. Local Vite
development defaults to `http://127.0.0.1:54321`; it no longer silently sends
sign-in attempts to the hosted project when `.env` is missing.

Be careful: that is the **real** database the deployed site uses. You need an
account an administrator has approved, every change you make is visible to
everyone, and you cannot test new migrations this way. Prefer the local stack.

## Auth email links

Leave `VITE_SITE_URL` unset locally: email links then point at the origin you
opened the app on. The local Supabase stack reads `[auth]` in
`supabase/config.toml` (Site URL `http://localhost:5173`, redirects allowed for
`localhost:5173` and `localhost:3000`); restart it with
`npx supabase@2 stop && npx supabase@2 start` after changing that file. The
hosted project's Site URL and Redirect URLs are set in the Supabase dashboard,
see [Auth email links in DEPLOYMENT.md](DEPLOYMENT.md#auth-email-links).

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `failed to connect to the docker API` / `Cannot connect to the Docker daemon` | Start Docker Desktop and wait until it says it is running. |
| `port 54321 (or 54322) is already allocated` | Another Supabase project is running: `npx supabase@2 stop --all`, then start again. |
| `supabase start` is slow or runs out of memory | Skip services the app does not use: `npx supabase@2 start -x realtime,storage-api,imgproxy,edge-runtime,logflare,vector,supavisor`. |
| Local sign-in cannot connect to Supabase | Start Docker Desktop and run `npx supabase@2 start`; local development defaults to `http://127.0.0.1:54321`. |
| The app still uses the wrong Supabase project | Check `.env` in the repository root (not `frontend/`) and restart `npm run dev` after editing it. |
| "Waiting for approval" as `admin@example.com` | The seed did not run. Run `npx supabase@2 db reset`, then sign up again. |
| `You do not have permission to do that at this facility` | `VITE_FACILITY_ID` must be `1` (the facility the seed creates). |
| Sign-up says the email is already registered | Sign in instead, or `db reset` to start over. |
