# RecruitAI

RecruitAI is an AI-assisted resume screening platform that helps teams evaluate candidates
consistently and transparently. Instead of keyword matching or gut feel, the system parses a
role's requirements, compares them against submitted resumes using semantic similarity,
grounds every signal in a quoted resume excerpt, and presents the evidence side-by-side with
the scorecard so reviewers can make the final decision.

## Architecture overview

The application follows a classic three-tier structure:

- **Frontend** — React 18 + Vite + TypeScript + Ant Design. A responsive SPA handling
  authentication, screening creation/editing, resume uploads, candidate reviews, and team
  collaboration.
- **Backend** — Python 3.11 + FastAPI (Uvicorn). A RESTful API that orchestrates the business
  logic, exposes the WebSocket/streaming endpoints for long-running evaluations, and manages
  the SQLite/PostgreSQL database.
- **Evaluation worker** — A separate Python process that runs the resume parsing and scoring
  pipeline. It can be threaded inside the API (default) or run as a dedicated process
  (`npm run backend:worker`) to keep hot-reload cycles fast during development.

```
┌──────────────┐   ┌──────────────┐   ┌────────────────────┐
│   Browser    │──▶│   Vite + React│─▶│   FastAPI (Port 8000)  │
│   (5173)     │   │   (Vite)      │   │   + Uvicorn        │
└──────────────┘   └──────────────┘   └─────────┬──────────┘
                                                │
                                            ┌──▼───┐
                                            │ DB   │  SQLite or PostgreSQL
                                            └──┬───┘
                                               │
                                               ▼
                                          ┌──────────────┐
                                          │ Eval Worker  │  Python process
                                          │   (async)    │  — resume parsing
                                          └──────────────┘     + scoring
```


﻿# RecruitAI

RecruitAI is a screening workspace for reviewing resumes against a job description and evaluating candidate fit.

## Requirements

- Node.js 18+
- Python 3.11+
- npm

## Environment setup

Copy the example environment file in the project root:

```powershell
Copy-Item .env.example .env
```

Create a persistent local signing key once. The backend loads it from the Git-ignored `.env.local`, so Uvicorn reloads do not invalidate your session:

```powershell
python -c "from pathlib import Path; import secrets; p=Path('.env.local'); p.write_text(f'AUTH_SECRET_KEY={secrets.token_urlsafe(48)}\n', encoding='utf-8') if not p.exists() else None"
```

Production deployments must provide their own `AUTH_SECRET_KEY` through the deployment environment.

### Database

The default `DATABASE_URL` in `.env.example` uses SQLite at `backend/data/screening.db`. The app creates the data directory, tables, and schema migrations when the backend starts; SQLite needs no separate service.

For a local PostgreSQL installation, set `DATABASE_URL` and `POSTGRES_SERVICE_NAME` in `.env`, for example:

```env
DATABASE_URL=postgresql+psycopg2://USER:PASSWORD@localhost:5432/recruitai
POSTGRES_SERVICE_NAME=postgresql-x64-18
START_POSTGRES_SERVICE=true
```

`npm run backend` starts that local service through `npm run db:start`. For a remote or separately managed PostgreSQL server, set `START_POSTGRES_SERVICE=false` so the script skips local service startup.

Notes:
- `.env` is tracked in this checkout; keep private credentials in the Git-ignored `.env.local`.
- No external API key is needed for the default local screening workflow.

## Install

### Frontend

```powershell
npm install
```

### Backend

On Windows, from the project root:

```powershell
python -m venv backend\.venv
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
```

On macOS or Linux, use Python 3.11 from the project root:

```sh
python3.11 -m venv backend/.venv
backend/.venv/bin/python -m pip install -r backend/requirements.txt
```

## Run

### Start the frontend

```powershell
npm run frontend
```

Open:

```text
http://127.0.0.1:5173
```

### Start the backend

```sh
npm run backend
```

On macOS and Linux, start your PostgreSQL service first if `DATABASE_URL` points to PostgreSQL. For a Homebrew PostgreSQL 15 installation, use `brew services start postgresql@15`.

The API starts the resume evaluation worker in its own background thread by default (`RUN_EVALUATION_WORKER=true`). To run it as a separate process, set `RUN_EVALUATION_WORKER=false`, start the backend, then run this in another terminal:

```powershell
npm run backend:worker
```

Use one resume evaluation worker at a time. The separate worker command is for use when automatic worker startup is disabled.

API docs:

```text
http://127.0.0.1:8000/docs
```

## Project setup notes

- Demo account seeding is disabled by default. Register through the app, or enable local demo seeding with `SEED_DEMO_USER=true` and a `DEMO_USER_PASSWORD` in `.env`.
- The backend is a minimal screening API for the project flow.
- No external AI key is required for the default setup.

## Before using real applicant data

- Set `VITE_PRIVACY_CONTACT_EMAIL` for the production frontend. Review the public `/privacy` notice against your actual hosting, AI provider, email provider, backups, and data retention practices.
- Include a notice in your application process that explains AI-assisted screening, who receives the information, and how long it is retained. If Ontario’s public job posting rules apply, disclose AI use in the job posting itself. See the [Ontario job posting requirements](https://www.ontario.ca/document/your-guide-employment-standards-act-0/requirements-related-publicly-advertised-job).
- Decide and document how long the hiring organization keeps résumés and evaluations. Assign someone to handle access, correction, and deletion requests and remove expired files, results, exports, and backups according to that schedule. The workspace’s delete actions cover workspace records and stored files. The retention worker only runs enabled database policies.
- Review the configured AI provider before sending candidate data and check its restrictions on retention, location, and reuse. Keep development and public demos on synthetic data.
- For an applicant-facing notice, start with language such as “We use AI-assisted screening to compare your résumé with this role’s requirements. Our hiring team reviews the results.” Add your actual recipients, retention period, and privacy contact before publishing it.
- API clients uploading résumés must obtain the uploader’s confirmation and submit `X-Resume-Upload-Authorized: true` with the file request. RecruitAI records that confirmation in the upload audit event.

## Personal AI provider keys

Use **AI settings** in the signed-in header to choose Groq, OpenAI, Google Gemini, Anthropic Claude, xAI Grok, Mistral, or OpenRouter for preferred-qualification suggestions. The form preselects the deployment’s provider and model until you save your own settings. Enter a model ID and an API key that can access it. Claude models must support tool use. The other providers require models that support structured JSON output. Suggestions send the job description to the selected provider, and the provider may charge the key owner for usage.

Set a persistent backend-only `AI_KEY_ENCRYPTION_SECRET` in production or in the ignored `.env.local` file. Generate one with `python -c "import secrets; print(secrets.token_urlsafe(48))"`. Keep it separate from database backups. Replacing or losing it makes existing saved keys unreadable. Remove a saved key in AI settings to return to the configured deployment default.

## Useful commands

```powershell
npm run typecheck
npm run lint
npm run build
npm run test:backend
```

Backend development test dependencies can be installed with:

```sh
python3.11 -m pip install -r backend/requirements-dev.txt
```

## Production release checklist

This repository does not assume a hosting provider. Deploy the frontend as static assets behind HTTPS
and run the FastAPI backend with a production WSGI/server process manager (for example, multiple
Uvicorn workers behind a reverse proxy). Run migrations/schema startup and the worker according to
the platform's process model.

Before release:

- Set `APP_ENV=production`, unique `AUTH_SECRET_KEY` and `AI_KEY_ENCRYPTION_SECRET` values (both at least
  32 characters), and a production `DATABASE_URL` for PostgreSQL.
- Set `APP_BASE_URL` to the public HTTPS frontend URL and `CORS_ORIGINS` to explicit HTTPS origins.
  Wildcards and local origins are rejected in production.
- Configure persistent storage for `UPLOAD_DIR`, database backups, logs, and secrets.
- Configure SendGrid (`SENDGRID_API_KEY`, `SENDGRID_FROM_EMAIL`) and verify password/reset/invitation
  email delivery.
- Configure and verify health checks against `/health`; this endpoint checks database connectivity.
- Run `npm run typecheck`, `npm run lint`, `npm run build`, and `npm run test:backend` before deployment.
- Review privacy, retention, applicant consent, AI-provider, backup, and incident-response practices
  described above. SQLite is intentionally rejected in `APP_ENV=production`.
