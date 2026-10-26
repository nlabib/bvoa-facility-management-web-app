# bvoa-facility-management-web-app
Web application built to manage guests and facility resources, assign workers roles and permissions, and make daily services more efficient.


## Tech Stack

### Frontend
- React
- TypeScript
- Vite
- Axios
- ESLint
- React Router
- Material UI
- React Hook Form
- Zod
- TanStack Query

### Backend
- Java 21
- Spring Boot
- Spring Data JPA
- Spring Security
- Spring Boot Actuator
- springdoc-openapi
- Maven

### Database
- Supabase (PostgreSQL)
- Flyway
- Flyway PostgreSQL Module

### Hosting & Deployment
- Vercel (Frontend)
- Render or Railway (Backend)
- GitHub Actions

### Testing
- JUnit
- Mockito
- Vitest
- React Testing Library
- Playwright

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

From the repository root, start the Dockerized PostgreSQL database:

```bash
docker compose up -d
```

PostgreSQL is available on the standard port `localhost:5432`. If another
service is already using that port, stop or reconfigure it before starting
this database.

The local Spring profile connects to this database and creates an enabled
`admin@localhost` staff account with the `local-admin` password. It assigns the
`ADMIN` role at every facility and creates a `Local Development Facility` if
the database has no facilities. Override the login with `LOCAL_ADMIN_EMAIL`
and `LOCAL_ADMIN_PASSWORD` when starting the backend. These defaults are for
local development only and must never be used in production.

Stop PostgreSQL with `docker compose down`. The named volume preserves local
data; `docker compose down -v` removes the local database and its data.

### 4. Configure Environment Variables

The Docker database and the deployed database are separate:

- **Local development:** use the `local` Spring profile. It connects to the
  Docker database on `localhost:5432` and enables the local-only admin
  initializer.
- **Deployment:** continue using Supabase PostgreSQL. Configure the backend
  host's environment with `DB_URL`, `DB_USERNAME`, and `DB_PASSWORD` from your
  Supabase session-pooler connection details, plus `DDL_AUTO=none`. For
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
SPRING_PROFILES_ACTIVE=local ./mvnw spring-boot:run
```

**Windows:**

```powershell
cd backend
$env:SPRING_PROFILES_ACTIVE="local"
.\mvnw.cmd spring-boot:run
```

The backend runs at:

`http://localhost:8080`

The local profile initializes the schema with Hibernate and provisions the
local administrator at startup.

### 6. Start the Frontend

Open a separate terminal:

```bash
cd frontend
npm run dev
```

The frontend typically runs at:

`http://localhost:5173`

See the [architecture diagram](docs/architecture/bvoa-architecture.png), [deployment guide](docs/DEPLOYMENT.md), and [authentication and authorization guide](docs/AUTHENTICATION_AND_AUTHORIZATION.md).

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

Staff identities are global, while roles and permissions are facility-scoped and data-driven. Apply the staff-account/role migration and provision an enabled staff account before attempting sign-in. See [docs/AUTHENTICATION_AND_AUTHORIZATION.md](docs/AUTHENTICATION_AND_AUTHORIZATION.md) for the request flow, configuration, security model, and production activation steps.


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
- Use Flyway migrations for database schema changes.
- Keep `package-lock.json` committed to ensure consistent frontend dependency versions.

## Project Status

Initial project setup is in progress. Guest APIs, browser-session security, configurable authorization data structures, and the supporting security tests are present; core shelter workflows and production deployment still require further implementation and configuration.
