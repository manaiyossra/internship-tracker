# Internship Tracker

A full-stack application for managing internship applications. Candidates browse listings, apply and track their applications; admins manage listings — with AI-assisted listing creation — and follow a statistics dashboard.

## Features

- JWT authentication with two roles (candidate / admin)
- Listings with filters (type, duration, city) and pagination
- One-click application, with CV and cover letter upload
- Application tracking (sent → interview → accepted / rejected)
- Admin area: listing management and statistics dashboard
- **AI-assisted listing creation**: paste a job post, and an LLM pre-fills the form for the admin to review
- Interactive API documentation (Swagger)

## Tech stack

| Layer | Technologies |
|---|---|
| Frontend | React 19, TypeScript, Tailwind CSS, React Router, Axios |
| Backend | NestJS, TypeScript, Mongoose, Passport-JWT |
| Generative AI | LangChain.js, LangGraph.js, Ollama (Qwen 2.5), Zod |
| Database | MongoDB Atlas |
| Testing | Vitest, React Testing Library, Playwright |
| DevOps | Docker, docker-compose, GitHub Actions, Trivy |

## Architecture

![Overall architecture](docs/architecture.png)

The React frontend calls the NestJS API with a JWT; the API checks the user's role on protected routes and stores data in MongoDB. AI features live in a dedicated backend module that calls the LLM through LangChain.js, so the model provider can be changed through configuration.

## AI-assisted listing extraction

The admin pastes the text of a job post; the backend asks the LLM for a structured result (title, company, skills, city, work mode, duration, deadline), validates it, and the form is pre-filled. Fields that could not be found are flagged for review before publishing.

```mermaid
flowchart LR
    S([Start]) --> E[Extract fields]
    E -->|company found| F([End])
    E -->|company missing| C[Ask a targeted question]
    C --> F
```

Evaluated on a dataset of 12 job posts: **98% of fields correctly extracted**. The evaluation can be re-run with `EVAL_LLM=1 npx vitest run src/ai/evaluation.spec.ts` in `backend/` (requires Ollama).

## Getting started

### Prerequisites

- Node.js 24+
- A MongoDB database (Atlas or local)
- [Ollama](https://ollama.com) with the `qwen2.5:7b` model, for the AI features

### Backend

```bash
cd backend
npm install
npm run start:dev
```

Create `backend/.env` (never commit it):

```
MONGODB_URI=
JWT_SECRET=
PORT=3000
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=qwen2.5:7b
```

### Frontend

```bash
cd frontend
npm install
npm run dev
```

The app runs on `http://localhost:5173`. The API URL is set with `VITE_API_BASE_URL` (default: `http://localhost:3000`).

### With Docker

```bash
docker compose up --build -d
```

## Tests

```bash
cd backend && npm run test:cov    # backend unit tests with coverage
cd frontend && npm run test:cov   # frontend unit and component tests with coverage
cd frontend && npx playwright test   # end-to-end tests (app must be running)
```

## API documentation

Swagger is available at `http://localhost:3000/api` once the backend is running.

## Security

- Role-based access control enforced server-side
- Input validation on every endpoint
- Hashed passwords, secure HTTP headers (Helmet) and rate limiting
- Secrets stored in environment variables
- Container images scanned for vulnerabilities in CI
- AI endpoint restricted to admins; AI output is validated and reviewed before saving

## Results

- Test coverage: 87.6% backend, 92.6% frontend
- Lighthouse: 99 Performance / 100 Accessibility / 100 Best Practices
- AI extraction: 98% field accuracy on a 12-post evaluation set
- CI on every push: lint, tests, build and vulnerability scan

## Roadmap

- [x] Full-stack MVP with tests, accessibility and security
- [x] Docker and CI with GitHub Actions
- [x] AI-assisted listing extraction
- [ ] Semantic search for candidates (RAG)
- [ ] Cloud deployment with Terraform on AWS
- [ ] Monitoring (Prometheus, Grafana) and Kubernetes (k3s, Helm)

## License

MIT — see [LICENSE](LICENSE).

---

Built by [Yossra Manai](https://github.com/manaiyossra).