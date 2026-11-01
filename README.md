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
- Vercel (frontend, deployed by GitHub Actions)
- Supabase (database, sign-in, and the API the browser calls)
- GitHub Actions

### Testing
- JUnit
- Mockito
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
| `npm run build` | Build frontend for production |
| `npm run lint` | Run ESLint, once configured |
| `npm ci` | Install dependencies from lockfile |

### Backend

| Command | Description |
|---|---|
| `./mvnw clean compile` | Compile backend |
| `./mvnw test` | Run backend tests |
| `./mvnw spring-boot:run` | Start Spring Boot |
| `./mvnw clean package` | Build application JAR |

On Windows, replace `./mvnw` with `.\mvnw.cmd`.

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
