# bvoa-facility-management-web-app
Web application built to manage guests and facility resources, assign workers roles and permissions, and make daily services more efficient.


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
- Vercel (Frontend)
- Render or Railway (Backend)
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

## Prerequisites

The setup scripts install missing development tools where supported.

**macOS:**
- Homebrew
- Git

**Windows:**
- WinGet
- Git
- PowerShell

The project requires Java 21, Node.js, and npm.

## Getting Started

### 1. Clone the Repository

```bash
git clone https://github.com/Code-Cruncher-Omega/bvoa-facility-management-web-app.git
cd bvoa-facility-management-web-app
```

### 2. Set Up the Development Environment

**macOS:**

```bash
chmod +x setup.sh
./setup.sh
```

**Windows (PowerShell):**

```powershell
.\setup.ps1
```

The scripts will:

1. Check for Java 21, Node.js, and npm.
2. Install missing tools using the platform's package manager.
3. Install frontend dependencies.
4. Download backend dependencies and compile the application.

### 3. Start the Local Database

Copy `.env.example` to `.env` and replace its placeholder database and local
administrator values. The backend reads its database settings from the
environment. Never commit passwords, database connection strings containing
credentials, or other secrets to GitHub.

For a local database, start the included PostgreSQL container from the
repository root:

```powershell
docker compose up -d postgres
```

This starts PostgreSQL on `localhost:5432` with the development database and
credentials shown in `.env.example`. It runs only the database; start the
backend and frontend separately in the next steps. Use `docker compose down`
to stop it. Flyway applies the versioned SQL migrations automatically when the
backend starts. An existing
local database is baselined at the latest migration so its data is preserved;
a fresh database receives the full migration history.

The Docker database and the deployed database are separate:

- **Local development:** use the `local` Spring profile. It connects to the
  Docker database on `localhost:5432` and enables the local-only admin
  initializer.
- **Deployment:** continue using Supabase PostgreSQL. Configure the backend
  host's environment with `DB_URL`, `DB_USERNAME`, and `DB_PASSWORD` from your
  Supabase session-pooler connection details, plus `DDL_AUTO=validate`. For
  example, Supabase provides a JDBC URL similar to
  `jdbc:postgresql://aws-0-<region>.pooler.supabase.com:5432/postgres?sslmode=require`;
  use the matching Supabase username and database password. Do not activate
  the `local` Spring profile in deployment.

Never commit production passwords, database connection strings containing
credentials, or other secrets to GitHub.

### 5. Start the Backend

**macOS:**

```bash
cd backend
export LOCAL_ADMIN_PASSWORD="choose-a-local-dev-password"
SPRING_PROFILES_ACTIVE=local ./mvnw spring-boot:run
```

**Windows:**

```powershell
cd backend
$env:SPRING_PROFILES_ACTIVE = "local"
$env:LOCAL_ADMIN_EMAIL = "admin@localhost"
$env:LOCAL_ADMIN_PASSWORD = "choose-a-local-dev-password"
.\mvnw.cmd spring-boot:run
```

The backend runs at:

`http://localhost:8080`

**Note:** The database connection must be configured before starting the
backend. The SQL files under `supabase/migrations/` are the shared migration
source; Flyway applies them automatically to local PostgreSQL. H2 tests disable
Flyway because they use their own test schema.

### 6. Start the Frontend

Open a separate terminal:

```bash
cd frontend
npm run dev
```

The frontend typically runs at:

`http://localhost:5173`

See the [architecture diagram](docs/architecture/bvoa-architecture.png), [deployment guide](docs/DEPLOYMENT.md), and [authentication and authorization guide](docs/AUTHENTICATION_AND_AUTHORIZATION.md).
The implemented reservation foundation and planned follow-on work for the
name-based nightly workflow, transactional bin assignment, and two-station
check-in are documented in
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

## Authentication and authorization

The API uses staff email/password sign-in with server-side HTTP sessions. All protected `/api/**` routes reject unauthenticated calls with `401`; browser mutations also require a CSRF token. The frontend sends session cookies with credentialed Axios requests and verifies the session before rendering protected routes.

Staff identities are global, while roles and permissions are facility-scoped and data-driven. Flyway applies the staff-account/role migration at startup; provision an enabled staff account before attempting sign-in. See [docs/AUTHENTICATION_AND_AUTHORIZATION.md](docs/AUTHENTICATION_AND_AUTHORIZATION.md) for the request flow, configuration, security model, and production activation steps.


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

The project includes guest management, browser-session security,
facility-scoped authorization, activity recording, and the Guest List's
call-in, status, check-in, and bin-assignment workflow. Production deployment,
program-policy automation, capacity reporting, and several administrative
features remain to be completed.
