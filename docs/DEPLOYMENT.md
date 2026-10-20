# Running and deploying the app (Docker + GitHub Actions + GitHub Pages)

Vercel and Supabase are not required. The stack runs from Docker, and GitHub provides CI/CD and hosting for the frontend.

| Piece | Where it runs |
|---|---|
| Postgres | `db` container (docker-compose) |
| Spring Boot API (`backend/`) | `backend` container, port 8080 |
| React frontend (`frontend/`) | `frontend` container (nginx), port 3000, or GitHub Pages |
| CI (tests, lint, build) | `.github/workflows/ci.yml` |
| Frontend to Pages | `.github/workflows/pages.yml` |
| Docker images to GHCR | `.github/workflows/docker-publish.yml` |

## Run everything locally (teammates start here)

1. Install [Docker Desktop](https://www.docker.com/products/docker-desktop/) and start it.
2. `git clone https://github.com/BVoA-Dev-Team/bvoa-facility-management-web-app.git && cd bvoa-facility-management-web-app`
3. `cp .env.example .env` (the defaults work as-is; never commit `.env`).
4. `docker compose up --build`
5. Open the frontend at http://localhost:3000. The API is at http://localhost:8080 (e.g. `GET /api/guests`).
6. Stop with `Ctrl+C`; `docker compose down -v` also wipes the database.

For day-to-day coding, run only the database in Docker and the apps natively:
`docker compose up db`, then `cd backend && ./mvnw spring-boot:run` and `cd frontend && npm run dev` (http://localhost:5173).

Backend settings come from environment variables: `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`, `CORS_ALLOWED_ORIGINS`, `DDL_AUTO`. Defaults point at the local compose database.

## One-time GitHub setup (repo admin)

1. **Pages:** Settings > Pages > Source: **GitHub Actions**.
2. **Actions permissions:** Settings > Actions > General > Workflow permissions: **Read and write** (needed to push images to GHCR).
3. **API URL for Pages (optional until the API is hosted):** Settings > Secrets and variables > Actions > Variables > New: `VITE_API_URL` = the public URL of the backend.
4. **Branch protection on `main`:** Settings > Branches > require a pull request and require the `backend`, `frontend` and `docker-build` checks to pass.
5. **Images:** after the first run, Packages shows `...-backend` and `...-frontend`. Set visibility under Package settings if teammates should `docker pull` them without logging in.
6. Pages on a private repo needs a GitHub plan that supports it (Pro/Team/Enterprise). Otherwise make the repo public or use the Docker route only.

The Pages site is served at `https://bvoa-dev-team.github.io/bvoa-facility-management-web-app/`.

## Hosting the backend

GitHub Pages only serves static files, so the Spring Boot API and Postgres need a host that runs containers (a team VM, Render, Railway, Fly.io, etc.). Pull the published image (`ghcr.io/bvoa-dev-team/bvoa-facility-management-web-app-backend:latest`), set the `DB_*` variables and `CORS_ALLOWED_ORIGINS` to include the Pages URL, and point `VITE_API_URL` at it.

## Troubleshooting

- Port 5432/8080/3000 already in use: stop the other process or change the port mapping in `docker-compose.yml`.
- Backend exits at startup: the database is not ready or `DB_*` is wrong; check `docker compose logs backend`.
- Pages shows a blank page: confirm the workflow ran after Pages was set to GitHub Actions and that `VITE_BASE` matches the repo name.
