# Internship Tracker

A full-stack application for managing internship applications. A candidate browses listings, applies, and tracks the status of their applications; an admin manages the listings — with **AI-assisted listing creation** (an LLM pre-fills the form from a pasted job post) — and views a statistics dashboard.

## Table of contents

- [Features](#features)
- [Tech stack](#tech-stack)
- [Architecture](#architecture)
- [Data model](#data-model)
- [AI-assisted listing extraction](#ai-assisted-listing-extraction)
- [Installation](#installation)
- [Running the tests](#running-the-tests)
- [API documentation](#api-documentation)
- [Security](#security)
- [Quality & results](#quality--results)
- [Roadmap](#roadmap)
- [License](#license)

## Features

- JWT authentication with two roles (candidate / admin)
- Listings page with filters (type, duration, city) and pagination
- Listing detail page with one-click application
- User profile: edit personal info, upload CV and cover letter
- Application tracking with status (sent → interview → accepted / rejected)
- Admin area: full CRUD on listings, statistics dashboard
- **AI-assisted listing creation**: the admin pastes a job post copied from LinkedIn, Indeed or an email; an LLM extracts the structured fields and pre-fills the form, highlighting the fields that still need to be checked
- Interactive API documentation (Swagger)

## Tech stack

| Layer | Technologies |
|---|---|
| Frontend | React 19, TypeScript, Tailwind CSS v4, React Router, Axios |
| Backend | NestJS 12, TypeScript, Mongoose, Passport-JWT, class-validator |
| Generative AI | LangChain.js, LangGraph.js, Ollama (Qwen 2.5 7B, local), Zod |
| Database | MongoDB Atlas |
| Testing | Vitest (backend), Vitest + React Testing Library (frontend), Playwright (e2e) |
| DevOps | Docker (multi-stage builds), docker-compose, GitHub Actions, Trivy |
| Quality / security | Helmet, @nestjs/throttler, bcrypt, ESLint, Swagger/OpenAPI |

## Architecture

![Overall architecture](docs/architecture.png)

The frontend calls the backend through Axios, attaching the JWT in the `Authorization` header. The backend verifies that token and the user's role on every protected route, then talks to MongoDB through Mongoose.

The AI features live in a dedicated NestJS module (`backend/src/ai`). It calls the LLM through LangChain.js, so the model provider is a configuration choice: a local Ollama model during development, a hosted provider in production, without code changes.

## Data model

**User** — email, password (hashed), role (`candidat` / `admin`), first name, last name, phone, CV, cover letter

**Offre** (listing) — company, title, description, type (on-site / hybrid / remote), duration, city, skills, application deadline, publication date

**Candidature** (application) — user, listing, status (`sent` → `interview` → `accepted` / `rejected`), date, notes

## AI-assisted listing extraction

### How it works

1. The admin pastes the text of a job post into the creation form and clicks **"Pré-remplir avec l'IA"**.
2. `POST /ai/extract-offre` (admin only) sends the text to the LLM with a **JSON schema (Zod)** enforced through structured output: title, company, skills, city, work mode, duration, application deadline.
3. The answer goes through **deterministic business rules in code** (`normaliserExtraction`), not trusted as-is.
4. The form is pre-filled; fields the AI could not fill are listed as **"to check"**. The admin reviews and publishes (human in the loop).

### Extraction graph (LangGraph)

```mermaid
flowchart LR
    S([START]) --> E[extraire<br/>structured extraction<br/>+ normalization]
    E -->|company found| F([END])
    E -->|company missing| C[completerEntreprise<br/>targeted question<br/>+ grounding check]
    C --> F
```

The second LLM call only happens when the company is missing, so most listings pay for a single call.

### Reliability: the LLM extracts, the code decides

| Layer | Role |
|---|---|
| Prompt | Precise per-field rules, "never invent missing information" |
| Schema (Zod + constrained decoding) | Guarantees the **shape** of the answer (fields, types, allowed values) |
| Business rules in code | Duration outside 1/2/6 months → `null`; non-ISO date → `null`; `"null"`/`"n/a"` strings → `null`; duplicate skills removed |
| **Grounding check** | Company and city must appear as whole words in the source text, otherwise they are treated as hallucinations (`"Tunis"` is not found in `"Tunisia"`) |
| DTO validation | NestJS rejects malformed data on creation |
| Human review | The admin checks the pre-filled form before publishing |

### Evaluation

The extraction is measured on a dataset of **12 job posts** (`backend/eval/`: 10 real posts, 2 synthetic ones to cover application deadlines), with a hand-written ground truth (`attendu.json`). Each improvement was measured against the same dataset:

| Version | Field accuracy | Skills recall | Avg. time / post |
|---|---|---|---|
| Baseline extraction | 94 % (51/54) | 74 % | ~20 s |
| + grounding check | 96 % (52/54) | 74 % | ~26 s |
| + LangGraph targeted question | **98 % (53/54)** | 74 % | ~27 s |

Times are measured locally on CPU (no GPU) with Qwen 2.5 7B. Skills recall depends on a partly subjective ground truth and should be read as an indication.

Run the evaluation (requires Ollama running; skipped in CI):

```bash
cd backend
EVAL_LLM=1 npx vitest run src/ai/evaluation.spec.ts            # bash
$env:EVAL_LLM="1"; npx vitest run src/ai/evaluation.spec.ts    # PowerShell
```

Results are written to `backend/eval/resultats.json`.

## Installation

### Prerequisites

- Node.js 24+
- A MongoDB cluster (Atlas or local)
- [Ollama](https://ollama.com) for the AI features, with the model pulled: `ollama pull qwen2.5:7b`

### Backend

```bash
cd backend
npm install
```

Create a `.env` file at the root of `backend/` with the following variables (set your own values — this file must never be committed):

```
MONGODB_URI=
JWT_SECRET=
PORT=3000

# Optional — AI features (defaults shown)
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=qwen2.5:7b
OLLAMA_TIMEOUT_MS=120000
```

Start the server:

```bash
npm run start:dev
```

If Ollama is not running, the rest of the application works normally; the AI endpoint returns a clear `503 Service Unavailable`.

### Frontend

```bash
cd frontend
npm install
npm run dev
```

The app is served on `http://localhost:5173`. The backend URL is read from the `VITE_API_BASE_URL` environment variable (default: `http://localhost:3000`).

### With Docker

```bash
docker compose up --build -d
```

Builds and starts the backend (port 3000) and the frontend served by nginx (port 8080), using multi-stage images.

## Running the tests

**Backend** (Vitest):

```bash
cd backend
npm run test        # unit tests
npm run test:cov    # with coverage
```

**Frontend** (Vitest + React Testing Library):

```bash
cd frontend
npm run test        # unit and component tests
npm run test:cov    # with coverage (via vitest.config.ts)
```

**End-to-end tests** (Playwright, requires both backend and frontend running):

```bash
cd frontend
npx playwright test
```

AI tests never call a real model: the LLM is mocked, so they are fast and deterministic. The quality of the real model is measured separately by the [evaluation](#evaluation).

## API documentation

Once the backend is running, interactive Swagger documentation is available at `http://localhost:3000/api`, with built-in Bearer authentication to test protected routes directly from the UI.

## Security

Measures aligned with the OWASP Top 10:

- `Helmet` for secure HTTP headers
- Rate limiting (`@nestjs/throttler`, 10 req/min/IP) against brute-force attacks
- Passwords hashed with `bcrypt`
- User role always enforced server-side, never trusted from the client
- Dedicated `/users/me` route (instead of a generic `PATCH /users/:id`) with a restricted DTO, preventing privilege escalation
- Strict input validation (`class-validator`) on every DTO
- Secrets kept in environment variables, never committed
- Container images scanned by Trivy in CI (builds fail on HIGH/CRITICAL vulnerabilities)

AI-specific measures (with the OWASP Top 10 for LLM applications in mind):

- AI endpoint restricted to admins, with input length limited (10,000 characters)
- Prompt-injection impact contained: the output is constrained by a schema, validated in code and reviewed by a human; the LLM has no access to tools or data
- Internal errors logged server-side only; clients receive a generic `503` message

## Quality & results

- **Test coverage** (statements): 87.6% backend (Vitest, AI module at 100%), 92.6% frontend (Vitest + React Testing Library)
- **Playwright e2e tests**: 3 critical flows (registration, application with the mandatory-CV business rule, full admin CRUD)
- **Lighthouse** (mobile, production build): 99 Performance / 100 Accessibility / 100 Best Practices
- **Accessibility**: labels associated with every form field, `aria-label` on filters and file inputs, `role="status"` on AI feedback
- **AI extraction**: 98% field accuracy on a 12-post evaluation dataset
- **CI** (GitHub Actions, on every push): lint, tests, build and Trivy scan for both services

## Roadmap

Built in phases. Done:

- [x] Phase 1 — MVP + quality layer (tests, Lighthouse, accessibility, OWASP, Swagger)
- [x] Externalize the frontend's `API_BASE_URL` into a Vite environment variable
- [x] Dockerization (multi-stage builds) + `docker-compose`
- [x] CI with GitHub Actions (lint, tests, build, Trivy vulnerability scan)
- [x] AI-assisted listing extraction (LangChain.js, LangGraph.js, evaluation)

Next up:

- [ ] Semantic search for candidates (RAG: embeddings, MongoDB Atlas Vector Search)
- [ ] Infrastructure as Code with Terraform on AWS (free tier)
- [ ] Deployment to a hardened Ubuntu server (nginx reverse proxy, HTTPS, automated backups) + deploy job in CI
- [ ] Prometheus/Grafana monitoring
- [ ] Kubernetes orchestration (k3s + Helm)

## License

MIT — see the [LICENSE](LICENSE) file.

---

Built by [Yossra Manai](https://github.com/manaiyossra).