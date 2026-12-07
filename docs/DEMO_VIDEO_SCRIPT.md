# Demo video script (target 10–12 minutes)

Run `npm run seed` first so both demo organizations exist. Open the dashboard in one window and `demo/external-site.html` in another.

## 1. Product walkthrough (≈4 min)
1. **Register** a brand-new organization ("Demo Org") → lands on the dashboard.
2. **Knowledge base**: show the limits meter (10 docs / 20 pages / 10 MB). Upload a valid PDF. Then show errors: a `.txt` renamed to `.pdf` (invalid PDF), a 21-page PDF (page limit).
3. **Assistant** tab: copy the assistant URL, copy the iframe embed code, show the floating-button script, show "Generate new URL" invalidates the old link.
4. Sign out, sign in as `admin@northfield.test` (seeded). Open **external-site.html**: assistants embedded in a "third-party" page.
5. Ask direct / procedural / comparison questions. Point at the `[1]` citations and the `Scholarship_Rules.pdf — Page 2` chips.
6. Ask something not in the documents ("What is the dress code?"): show the "couldn't find this" answer and that the **Usage** tab counts it as *needs human review*.

## 2. Architecture (≈3 min) — use the diagram in README.md
Frontend (React) → `POST /api/ask` → tenant resolution → System 1 classification → PostgreSQL full-text retrieval (filtered by `organization_id`) → System 1 evidence score gate → LLM decomposition → parallel System 1 decisions → application-logic combiner → LLM answer → answer + page references.
Stress: **the LLM never decides eligibility**. It extracts rules and facts; deterministic models decide; the LLM explains.

## 3. AI decision flow (≈3 min)
Ask in the Northfield assistant:
> I'm in my 3rd year with a 3.6 GPA, taking 15 credits, and I have a Sports Scholarship covering 30% of tuition. Am I eligible for the Merit Scholarship, and which tier would I get?

Open **How was this answered?** and walk through: inputs → decomposition (4 conditions + tier choice + 4 user facts) → the 5 decision models running in parallel (Boolean ×4, Choice ×1) → Score (policy support) → combiner → verdict *Eligible, Bronze* → LLM explanation.
Then change the facts: sports award 60% → *Not eligible* (one failed condition, others pass). Then ask with only "my GPA is 3.9" → *Need more information* and the assistant asks for exactly the missing facts. Do not show prompts or hidden reasoning; show the data flow only.

## 4. Multi-tenant isolation (≈2 min)
- In `external-site.html` ask both assistants "What is the application fee?" → Northfield answers (page ref), Meridian says it can't find it.
- Ask Meridian "Am I eligible for the Merit Scholarship?" → can't find it.
- Terminal: `npm test` → highlight the `ISOLATION:` tests (assistant token rejected by admin APIs, cross-tenant document download/delete = 404, composite foreign key rejects cross-tenant chunks).
