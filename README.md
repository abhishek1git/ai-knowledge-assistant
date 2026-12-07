# AI Knowledge & Decision Assistant

A multi-tenant SaaS MVP. Each organization uploads PDFs, gets a secure public assistant URL and embed code, and visitors ask questions that are answered **from that organization's documents only**, with page-level references.

The point of the project: **an LLM is not used for everything.** The LLM understands and explains; small deterministic *System 1* decision models decide; application logic combines and routes.

**Stack:** React 18 + Vite · Node.js 20+ (Express, ESM) · PostgreSQL 16 · Anthropic Claude (LLM) · in-repo System 1 decision engine.

---

## 1. Setup

**Prerequisites:** Node.js ≥ 20, Docker (or any PostgreSQL 14+), optionally an Anthropic API key.

```bash
git clone <repo> && cd ai-knowledge-assistant
npm install && npm run install:all         # root tooling, then backend + frontend
cp backend/.env.example backend/.env     # then edit JWT_SECRET and (optionally) ANTHROPIC_API_KEY
cp frontend/.env.example frontend/.env
npm run db:up                            # PostgreSQL via docker compose
npm run seed                             # migrates, creates 2 demo orgs + uploads their PDFs, writes demo/external-site.html
npm run dev                              # API :4000, web :5173
```

Open http://localhost:5173 and sign in with `admin@northfield.test` / `Demo#Passw0rd1` (or `admin@meridian.test`). Open `demo/external-site.html` in a browser to see both assistants embedded in an external page.


| Variable (backend/.env) | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `JWT_SECRET` | Signs admin sessions (≥ 16 chars; use 48 random bytes in production) |
| `DATABASE_SSL` | `true` only when connecting to a managed DB over its external URL |
| `ANTHROPIC_API_KEY` | Enables the LLM. **Empty = degraded mode** (retrieval + System 1 + extractive answers; no decomposition) |
| `LLM_MODEL_FAST` / `LLM_MODEL_ANSWER` | Cheap model for decomposition, stronger model for the final answer |
| `MIN_EVIDENCE_SCORE` | Answer-vs-"not in knowledge base" threshold (default 0.45) |
| `APP_PUBLIC_URL`, `CORS_ORIGIN` | Frontend origin: used to build assistant/embed URLs and to restrict admin CORS |
| `EXPOSE_TRACE` | Return the per-answer processing trace to visitors (nice for demos) |

**Commands:** `npm test` (unit + API + isolation tests, needs the DB) · `npm run eval` (runs the 17 sample questions) · `npm --prefix backend run generate:pdfs` (regenerates sample PDFs).

---

## 2. Architecture

```mermaid
flowchart LR
  subgraph Client
    D[Dashboard SPA<br/>React] -- JWT --> API
    W[Embedded assistant<br/>iframe / widget.js] -- assistant token --> API
  end
  subgraph API[Node.js / Express]
    R[Routes + validation] --> S[Services]
    S --> ORCH[Ask orchestrator]
    ORCH --> S1[System 1 models<br/>classify · boolean · choice · score]
    ORCH --> LLM[LLM: decompose / answer]
    S --> ING[PDF ingestion<br/>extract · chunk · index]
  end
  API --> PG[(PostgreSQL<br/>orgs · users · documents · chunks tsvector · logs)]
  ING --> PG
```

### Question pipeline (`POST /api/ask`)

```mermaid
sequenceDiagram
  participant V as Visitor widget
  participant A as Orchestrator
  participant DB as PostgreSQL (org-scoped)
  participant S1 as System 1 models
  participant L as LLM
  V->>A: {token, question}
  A->>DB: resolve org from token (401 if invalid)
  A->>S1: classify question (choice, no LLM)
  A->>DB: full-text retrieval WHERE organization_id = org
  A->>S1: evidence score → below threshold? answer "not in KB", STOP (no LLM call)
  alt multi-condition question
    A->>L: decompose → rules + user facts (JSON, schema-validated)
    par independent decisions
      A->>S1: Boolean x N conditions
      A->>S1: Choice (which tier)
    end
    A->>S1: Score (policy support)
    A->>A: combine → eligible / not eligible / undetermined
  end
  A->>L: answer from sources (+ authoritative decisions)
  A-->>V: answer + references [File.pdf — Page n] + trace
```

### Where each kind of intelligence is used

| Concern | Component | Why |
|---|---|---|
| Route the question (direct / policy / procedural / multi-condition / comparison / greeting) | **System 1 classifier** (weighted-feature softmax) | Instant, free, deterministic; decides whether to spend LLM calls |
| "Do we even have knowledge for this?" | **System 1 score** (rare-term coverage + FTS rank) | Prevents hallucinated answers; skips the LLM entirely when evidence is weak |
| Turn a messy question + policy text into rules and user facts | **LLM** (fast model, JSON, schema-validated) | Natural-language understanding |
| `gpa >= 3.5`, `year >= 2`, `sports % < 50` | **System 1 Boolean** model ×N, run in parallel | Exact, auditable, tri-state (`pass`/`fail`/`unknown`), never guesses missing facts |
| Which tier applies (Gold/Silver/Bronze) | **System 1 Choice** model | Ordered, rule-based selection |
| How strongly the facts satisfy the policy | **System 1 Score** (policy support 0..1) | Quantifies partial matches |
| Combine decisions, handle failures, route, log | **Application logic** (`decision/engine.js`, `ask.service.js`) | Overall verdict; failed models degrade to `unknown`, never to `pass` |
| Explain the outcome with citations | **LLM** (stronger model) | Natural-language generation, told the decisions are authoritative |

Decision models share an async `run(input)` interface, so any of them can be swapped for a remote specialized model (Laya, TypeSafe Jev, etc.) without touching the orchestrator. Independent models run with `Promise.all`, each with a timeout and isolated failure.

### Project structure

```
backend/src
  config/        env validation (zod), limits (10 docs / 20 pages / 10 MB)
  db/            pool, transactional helper, SQL migrations
  middleware/    admin JWT auth, error handler
  routes/        auth · documents · assistant+usage (admin) · public (ask)
  services/      auth, pdf, chunker, documents, retrieval, ask (orchestrator), assistant, usage
  decision/      facts, engine (parallel + combine), models/ (classifier, boolean, tier choice, scores)
  llm/           client (single choke point), planner (decompose), answerer
  utils/         errors, trace, text
backend/scripts  seed, eval, sample-PDF generator
backend/tests    decision unit tests + API/isolation/pipeline tests
frontend/src     pages/ (auth, dashboard, public assistant) · components/ · lib/ (api, auth)
sample-data      2 organizations, 6 PDFs, 17 test questions
demo             external page that embeds both assistants
```

---

### Deploying
A `render.yaml` Blueprint is included. Step-by-step instructions: backend = Render Web Service (root dir `backend`), frontend = Render Static Site (root dir `frontend`, needs a `/*` → `/index.html` rewrite), database = Render Postgres. Set `VITE_API_URL` (frontend) and `APP_PUBLIC_URL` + `CORS_ORIGIN` (backend) to each other's URLs.

## 3. Knowledge base

1. **Validate**: `.pdf` extension, `%PDF-` magic bytes, ≤ 10 MB (multer + service), ≤ 20 pages, ≤ 10 docs per org (re-checked inside a transaction holding a row lock to avoid race conditions), password-protected / corrupt / image-only PDFs rejected with specific messages.
2. **Extract** text per page with `pdfjs-dist`.
3. **Chunk** per page (~900 chars, 2-line overlap). A chunk never spans pages, so each maps to exactly one citation.
4. **Index** into `chunks` with a generated `tsvector` column + GIN index.
5. **Retrieve** with PostgreSQL full-text search (`to_tsquery` OR-query on distinctive terms, `ts_rank_cd`), always `WHERE organization_id = $org`, top 6.
6. **Reference**: the LLM cites `[S1]` tags; the backend renumbers them and returns `{document, page, snippet}` only for chunks actually cited.

## 4. AI architecture details

- **Decomposition output** (validated with zod; invalid output → degraded path, not a crash): `needs_decisions`, `user_facts`, `conditions[]` (`field`, `operator`, `value`), `choices[]` (ordered options). The prompt forbids inventing thresholds and forbids inventing user facts, so missing facts surface as `unknown` and the answer asks for exactly those.
- **Combination:** any `fail` → *not eligible*; else any `unknown` → *undetermined* (+ list of missing facts); else *eligible*. Tier selection and policy-support score are reported alongside.
- **Graceful degradation:** LLM down → extractive grounded answer; decomposition fails → normal grounded answer without decisions; a decision model throws/times out → that condition becomes `unknown`.
- **Why not one prompt?** Eligibility is a deterministic function of explicit rules. Doing it with System 1 models makes it testable (see `tests/decision.test.js`), auditable (the UI shows each rule ✓/✗/?), cheaper, and independent of LLM arithmetic mistakes.

## 5. Security

| Control | Implementation |
|---|---|
| Tenant isolation | Every query carries `organization_id`; tenant id comes from the verified JWT or the resolved assistant token, never from request parameters. Chunks have a **composite FK** `(document_id, organization_id)` so the database itself refuses cross-tenant rows. |
| Assistant token | 24 random bytes (`ast_…` base64url), unique, opaque (no credentials/content). Validated server-side per request (format check + DB lookup, generic 401). **Regenerate** invalidates the old URL instantly. |
| Token ≠ admin | Admin APIs accept only a signed JWT (`aud=kb-admin`); assistant tokens are rejected there (tested). The public API returns only the org display name and answers. |
| Admin auth | bcrypt (cost 12), JWT, rate-limited login/register, timing-equalized login, user re-checked in DB on each request. |
| Documents | Stored in PostgreSQL (not on disk), downloadable only via an authenticated, tenant-scoped endpoint. Original files are never sent to visitors, only short snippets. |
| Abuse | Rate limit on `/api/ask`, 500-char question cap, 20 KB JSON body limit, helmet, strict CORS on admin routes (open CORS only on the token-authenticated public routes). |

**Isolation is tested explicitly** (`backend/tests/api.test.js`, tests named `ISOLATION:`): token rejected by all admin APIs; org B cannot list/download/delete org A's documents (404); PDFs not on any public path; same questions give org A answers and org B "not found"; retrieved chunks all belong to the caller; DB rejects a cross-tenant chunk.

## 6. Major API endpoints

| Method & path | Auth | Description |
|---|---|---|
| `POST /api/auth/register` · `POST /api/auth/login` · `GET /api/auth/me` | – / – / JWT | Account |
| `GET /api/documents` · `POST /api/documents` (multipart `file`) | JWT | List / upload |
| `GET /api/documents/:id/file` · `DELETE /api/documents/:id` | JWT | Download / delete (tenant-scoped) |
| `GET /api/admin/assistant` · `POST /api/admin/assistant/regenerate` | JWT | URL + embed code / rotate token |
| `GET /api/admin/usage` | JWT | Counts: asked, answered, needs human review, decisions run |
| `GET /api/public/assistant/:token` | token | Organization display name |
| `POST /api/ask` `{token, question}` (or `X-Assistant-Token`) | token | Answer, `references[]`, `decisions`, `meta.trace` |

Errors always look like `{ "error": { "code", "message" } }` (`INVALID_PDF`, `FILE_TOO_LARGE`, `TOO_MANY_PAGES`, `DOCUMENT_LIMIT`, `NO_TEXT`, `INVALID_TOKEN`, `EMPTY_QUESTION`, `LLM_UNAVAILABLE`, …).

## 7. Test data & evaluation

Two organizations with different knowledge bases (`sample-data/`): **Northfield University** (Scholarship_Rules, Admissions_Guide, Student_Handbook) and **Meridian Logistics** (HR_Leave_Policy, Expense_Policy, Remote_Work_Policy). `sample-data/questions.json` holds 17 questions: direct information, policy, procedural, comparison, **4 multi-condition decisions** (eligible+tier, not-eligible, missing facts, remote-work), 2 not-in-KB, 2 cross-tenant probes. `npm run eval` runs them through the real pipeline and checks status, reference document/page, answer content and verdict.

## 8. Verification status (honest notes)

- Verified in development against a real PostgreSQL: **26 automated tests pass** (decision engine, chunking, citations, limits, auth, isolation, full pipeline with a *stubbed* LLM, degraded paths); frontend production build succeeds; `npm run eval` passes all retrieval/evidence-gate checks.
- LLM-dependent checks in `npm run eval` are reported as `SKIP` without an API key. **Run `npm run eval` with `ANTHROPIC_API_KEY` set** to validate real decomposition and answers. Model names are configurable via env because model IDs change.
- UI was built and compiled but not screenshot-reviewed in an automated browser here; do a quick visual pass.

## 9. Known limitations & production improvements

- Keyword (FTS) retrieval only: add pgvector embeddings + hybrid ranking and a reranker for paraphrased questions; the evidence threshold is a calibrated heuristic.
- Scanned/image PDFs need OCR. Original PDFs live in PostgreSQL (works on ephemeral hosts like Render); at scale use S3/GCS with signed URLs and virus scanning.
- Document processing is synchronous (fine for ≤ 20 pages); use a job queue for scale.
- Assistant token is a bearer capability stored in plaintext so the dashboard can re-display it; add per-token quotas, allowed-origin lists (CSP `frame-ancestors`), and optional expiry.
- Auth is intentionally simple (no email verification, password reset, MFA, refresh tokens, or httpOnly cookies).
- Decision models are in-process; for production put them behind a service interface and add evaluation sets and monitoring. Conversation memory (follow-up questions) is not implemented.
