# bvoa-facility-management-web-app
Web application for Bigger Vision of Athens that supports shelter guest management, nightly reservations and check-in, storage and linen workflows, activities, programs, surveys, reporting, and facility-scoped roles and permissions.

## Requirements baseline

The signed **Service Level Agreement v1.1** dated October 30, 2026 is the authoritative requirements baseline. It commits the project to FR-01 through FR-38 and NFR-01 through NFR-23; FR-NTH-01 through FR-NTH-10 are explicitly optional. The detailed requirement and workflow traceability records are maintained in [docs/REQUIREMENTS_TRACEABILITY_MATRIX.md](docs/REQUIREMENTS_TRACEABILITY_MATRIX.md) and [docs/WORKFLOW_TRACEABILITY.md](docs/WORKFLOW_TRACEABILITY.md).


## Tech Stack

### Frontend
- React
- TypeScript
- Vite
- Axios
- ESLint
- TanStack Query
- TanStack Router

### Backend
- Java 21
- Spring Boot
- Spring Data JPA
- Spring Security
- Spring Boot Actuator
- Maven

### Database
- Supabase (PostgreSQL)
- Versioned Supabase SQL migrations (validated in CI)

### Hosting & Deployment
- Vercel (frontend, deployed by GitHub Actions)
- Supabase (database, sign-in, and the API the browser calls)
- GitHub Actions

### Testing
- JUnit
- Mockito
- Vitest (frontend unit tests)
- ESLint and TypeScript/Vite production builds

### Database
- Supabase (PostgreSQL)

## Project Structure

```text
project/
├── frontend/          # React + TypeScript application
├── backend/           # Spring Boot REST API
├── docs/              # Project, deployment, testing, and security documentation
├── supabase/          # PostgreSQL schema migrations
├── setup.sh           # macOS environment setup
├── setup.ps1          # Windows environment setup
├── .gitignore
└── README.md
```

## Getting Started

**[docs/LOCAL_DEVELOPMENT.md](docs/LOCAL_DEVELOPMENT.md)** walks through
starting the whole app on your computer: the React frontend plus a local
Supabase stack (database, sign-in and API) with a ready-made admin account.
The short version, with Node.js 22 and Docker Desktop running:

```bash
git clone https://github.com/nlabib/bvoa-facility-management-web-app.git
cd bvoa-facility-management-web-app
npx supabase@2 start              # local database + auth + API, runs migrations and seed
cp .env.example .env              # Windows: Copy-Item .env.example .env
cd frontend && npm ci && npm run dev
```

Open <http://localhost:5173>, choose **Create an account**, and sign up as
`admin@example.com` (any 8+ character password); that account is already an
administrator in the local database.

The Java backend in `backend/` is no longer needed to run the app; see the
guide's last section if you work on it.

**How deployment works** (Vercel previews and production, environment
variables, secrets, applying database migrations, rollback):
[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). Also see the
[architecture diagram](docs/architecture/bvoa-architecture.png) and the
[authentication and authorization guide](docs/AUTHENTICATION_AND_AUTHORIZATION.md).
The reservation foundation and planned follow-on work for the nightly
workflow, bin assignment, and two-station check-in are documented in
[RESERVATIONS_AND_CHECKIN.md](docs/RESERVATIONS_AND_CHECKIN.md).

## Development Commands

### Frontend

| Command | Description |
|---|---|
| `npm run dev` | Start development server |
| `npm run build` | Type-check and build frontend for production |
| `npm run lint` | Run ESLint |
| `npm test` | Run Vitest unit tests once |
| `npm ci` | Install dependencies from lockfile |

### Backend

| Command | Description |
|---|---|
| `./mvnw clean compile` | Compile backend |
| `./mvnw test` | Run backend tests |
| `./mvnw spring-boot:run` | Start Spring Boot |
| `./mvnw clean package` | Build application JAR |

On Windows, replace `./mvnw` with `.\mvnw.cmd`.

## Continuous integration

The [CI workflow](.github/workflows/ci.yml) runs on every pull request (any
target branch), on every push to `main`, and on demand from the Actions tab
(**CI → Run workflow**). A newer push to the same branch cancels the run in
progress. It needs no secrets and has two jobs:

| Job | What it checks | Reproduce locally |
|---|---|---|
| `frontend` | ESLint, Vitest unit tests, TypeScript type-check and Vite production build (Node 22) | `cd frontend && npm ci && npm run lint && npm test && npm run build` |
| `backend` | Applies the Flyway migrations to a disposable PostgreSQL 16 and validates the JPA mappings, then compiles, runs the JUnit tests (H2) and packages the JAR (Java 21) | `cd backend && ./mvnw -B verify` |

The PostgreSQL schema check needs a database. To run it locally, start
`docker compose up -d` and set `SCHEMA_VALIDATION_DB_URL`,
`SCHEMA_VALIDATION_DB_USERNAME` and `SCHEMA_VALIDATION_DB_PASSWORD` to point at
it before `./mvnw -B -Dtest=PostgresSchemaValidationTests test`; without them
the test is skipped.

Two other workflows also run on pull requests: [Supabase migrations](.github/workflows/supabase.yml)
applies `supabase/migrations/*.sql` to a throwaway PostgreSQL when those files
change, and [Vercel deploy](.github/workflows/vercel-deploy.yml) publishes a
preview.

**Where to see results:** the **Checks** tab of a pull request (and the status
list above the merge button), or the repository's **Actions** tab for every run.
Click a failed job to read its log.

**Make the checks required:** in **Settings → Branches**, add a branch
protection rule (or ruleset) for `main`, enable **Require status checks to pass
before merging**, and add `frontend` and `backend`. The check names are the
job names in `ci.yml`; they appear in the search box once the workflow has run
at least once.

## Database

The application uses PostgreSQL. For local development,
`docker-compose.yml` provides a Dockerized PostgreSQL instance. Production can
continue to use Supabase-hosted PostgreSQL; the local Compose database does
not replace or modify the deployed Supabase database.

Spring Boot communicates with the database through Spring Data JPA and the PostgreSQL JDBC driver.

For the current ERD, table reference, migration workflow, and backup/restore
runbook, see [docs/DATABASE_SCHEMA_AND_OPERATIONS.md](docs/DATABASE_SCHEMA_AND_OPERATIONS.md).

## Authentication and authorization

Staff sign in with Supabase Auth. The browser sends a Supabase access token with each request; protected API routes reject missing, expired, or forged tokens. New accounts have no facility roles until an administrator approves and assigns them.

Staff identities are global, while roles and permissions are facility-scoped and data-driven. See [docs/AUTHENTICATION_AND_AUTHORIZATION.md](docs/AUTHENTICATION_AND_AUTHORIZATION.md) for the request flow, configuration, security model, and production activation steps.


## Git Workflow

1. Pull the latest changes from `main`.
2. Create a feature branch.
3. Make and test your changes.
4. Commit with a descriptive message.
5. Push your branch and open a pull request.
6. Merge after review.

Example:

```bash
git checkout main
git pull origin main
git checkout -b feature/login-page
```

After completing your work:

```bash
git add .
git commit -m "Add login page"
git push -u origin feature/login-page
```

## Team Guidelines

- Do not commit environment variables or credentials.
- Keep frontend code inside `frontend/`.
- Keep backend code inside `backend/`.
- Run ESLint before opening a pull request.
- Compile and test the backend before pushing changes.
- Add versioned SQL migrations under `supabase/migrations/` for database schema
  changes; Flyway applies them at local backend startup. Never edit a migration
  that has already been applied.
- Keep `package-lock.json` committed to ensure consistent frontend dependency versions.

## Project Status

The project includes guest management, Supabase-authenticated facility-scoped
authorization, activity recording, nightly Guest List workflows, rooms,
programs, intake-survey APIs, and date-range facility reporting. The RTM is
the source of truth for implementation and acceptance status; a present screen
or API does not by itself mean its requirement has been accepted.
