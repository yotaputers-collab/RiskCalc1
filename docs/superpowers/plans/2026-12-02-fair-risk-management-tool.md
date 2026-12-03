# FAIR Risk Management Tool — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver a multi-organisation, multi-user, wizard-led FAIR-based cyber risk management application with AI-assisted inputs, Monte Carlo simulation, executive dashboards, and Azure AD integration.

**Architecture:** Greenfield full-stack product: React SPA frontend, Fastify + Prisma + PostgreSQL backend API, FastAPI Python AI/ML microservice, BullMQ + Redis async simulation queue.

**Tech Stack:** TypeScript + React + Vite + React Hook Form + Zod + Recharts; Fastify + Prisma + PostgreSQL; FastAPI + Python + NumPy; BullMQ + Redis; Docker Compose / Kubernetes.

**Spec:** `docs/superpowers/specs/2026-12-02-fair-risk-management-tool-design.md`

## Global Constraints

- Multi-tenancy: every record scoped by `org_id`; database + API enforced isolation.
- Monte Carlo: simulation of 10,000 iterations completes in < 3s; default run = 1,000 iterations.
- AI suggestions: p95 latency < 500ms; every suggestion must include basis/source/confidence.
- Data residency: default region Nigeria (configurable).
- Audit trail: all scenario mutations and simulation runs must be recorded.
- Wizard: step-by-step validation with green checkmarks; hard block only on critical missing data; AI suggestion always offered to fix.
- Wizard steps: (1) Organisation & Context, (2) Scenario Definition, (3) TEF, (4) Vulnerability, (5) Loss Magnitude, (6) Controls & Simulation.
- Control library: controls CTRL-001–CTRL-020 plus custom; fields: `tef_reduction`, `vuln_reduction`, `lm_reduction` (0–1), `cost_ngn`, `status` (Implemented/Partial/Not Implemented), `source_references`.
- Default risk appetite: ₦50,000,000/year; editable per organisation.
- User roles: admin, risk_officer, auditor, executive, viewer.

---

## Implementation Tasks

### Task 1: Scaffold monorepo and local dev environment

**Files:**
- Create: `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml` (generated), `docker-compose.yml`, `.env.example`, `.gitignore`, `README.md`, `turbo.json` (optional, simple pipelines only)
- Create: `apps/web/package.json` (+ placeholder), `apps/api/package.json` (+ placeholder), `services/ai/package.json` (+ placeholder)

**Interfaces:**
- Consumes: none (greenfield)
- Produces: runnable workspace; `docker compose config -q` validates

- [ ] **Step 1: Write the failing test**

```bash
# test: expect docker compose file to be valid
docker compose config -q
```

- [ ] **Step 2: Run test to verify it fails**

Run: `docker compose config -q`
Expected: FAIL (no docker-compose.yml)

- [ ] **Step 3: Write minimal implementation**

Create `docker-compose.yml` with services: db (postgres), redis, api, ai, web (nginx/vite dev).

- [ ] **Step 4: Run test to verify it passes**

Run: `docker compose config -q`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add docker-compose.yml .env.example package.json pnpm-workspace.yaml
git commit -m "chore: scaffold monorepo and docker dev environment"
```

---

### Task 2: Database schema and migrations (Prisma + PostgreSQL)

**Files:**
- Create: `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/<timestamp>_init/migration.sql`
- Create: `apps/api/src/lib/prisma.ts`

**Interfaces:**
- Consumes: none
- Produces: `Organisation`, `User`, `RiskScenario`, `Control`, `ScenarioControl`, `SimulationRun` models with `org_id` scoping

- [ ] **Step 1: Write the failing test**

```ts
// tests/unit/prisma/schema.test.ts
import { PrismaClient } from '@prisma/client'
// expect PrismaClient to expose organisation model delegate
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @fair/api test`
Expected: FAIL (schema not generated)

- [ ] **Step 3: Write minimal implementation**

Write Prisma schema; run `prisma migrate dev --name init`.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @fair/api test`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add apps/api/prisma
git commit -m "feat(db): add multi-tenant prisma schema"
```

---

### Task 3: Auth scaffolding (Azure AD / Entra ID)

**Files:**
- Create: `apps/api/src/auth/azure-ad.ts` (Fastify plugin verifying JWT with org claim)
- Create: `apps/api/src/auth/roles.ts` (role guard helpers)
- Create: `apps/web/src/auth/msal.ts` (MSAL config scaffold)

**Interfaces:**
- Consumes: none
- Produces: `requireOrg` Fastify hook; `requireRole` helper

- [ ] **Step 1: Write the failing test**

```ts
// tests/unit/auth/roles.test.ts
expect(hasRole('risk_officer', ['admin'])).toBe(false)
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @fair/api test`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

Implement role helpers + Fastify hooks.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @fair/api test`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/auth apps/web/src/auth
git commit -m "feat(auth): add azure ad + role scaffolding"
```

---

### Task 4: AI suggestion service core (FastAPI + Python)

**Files:**
- Create: `services/ai/app/main.py`, `services/ai/app/suggestions.py`, `services/ai/app/data/public_sources.json`, `services/ai/tests/test_suggestions.py`

**Interfaces:**
- Consumes: none
- Produces: `getSuggestion(field, orgProfile, context) -> {value, basis[], source, confidence}`

- [ ] **Step 1: Write the failing test**

```python
def test_suggest_tef_phishing_nigerian_bank():
    result = get_suggestion("tef", org_profile={"sector": "banking", "geography": "Nigeria"})
    assert result["value"] is not None
    assert len(result["basis"]) > 0
    assert result["confidence"] in {"high", "medium", "low"}
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pytest services/ai/tests/test_suggestions.py -v`
Expected: FAIL (module not found)

- [ ] **Step 3: Write minimal implementation**

Implement suggestion service with seeded public-source rules.

- [ ] **Step 4: Run test to verify it passes**

Run: `pytest services/ai/tests/test_suggestions.py -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add services/ai
git commit -m "feat(ai): add FAIR suggestion service with basis tracking"
```

---

### Task 5: Monte Carlo simulation engine (FastAPI + Python)

**Files:**
- Create: `services/ai/app/simulation.py`, `services/ai/tests/test_simulation.py`

**Interfaces:**
- Consumes: TEF (min/likely/max), Vulnerability (min/likely/max), Loss (primary/secondary min/likely/max)
- Produces: `{avg, p90, p95, max, distribution}` with seedable determinism

- [ ] **Step 1: Write the failing test**

```python
def test_monte_carlo_deterministic_and_valid():
    result = run_monte_carlo(inputs, iterations=1000, seed=42)
    assert result["avg"] >= result["min"]
    assert result["p90"] >= result["avg"]
    assert result["p95"] >= result["p90"]
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pytest services/ai/tests/test_simulation.py -v`
Expected: FAIL (module not found)

- [ ] **Step 3: Write minimal implementation**

Implement Monte Carlo with NumPy (10k iterations < 3s).

- [ ] **Step 4: Run test to verify it passes**

Run: `pytest services/ai/tests/test_simulation.py -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add services/ai/app/simulation.py
git commit -m "feat(ai): add monte carlo simulation engine"
```

---

### Task 6: Backend API — scenarios, controls, simulation orchestration

**Files:**
- Create: `apps/api/src/scenarios/scenarios.routes.ts`, `apps/api/src/scenarios/scenarios.service.ts`
- Create: `apps/api/src/simulation/simulation.routes.ts`, `apps/api/src/simulation/simulation.service.ts`
- Create: `apps/api/src/controls/controls.routes.ts`

**Interfaces:**
- Consumes: Prisma client, AI suggestion service (internal call), simulation queue
- Produces: REST endpoints for wizard steps, simulation run lifecycle

- [ ] **Step 1: Write the failing test**

```ts
// tests/integration/scenarios.test.ts (Fastify inject)
const res = await app.inject({ method: 'POST', url: '/api/scenarios', payload: {...} })
expect(res.statusCode).toBe(201)
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @fair/api test`
Expected: FAIL (route not registered)

- [ ] **Step 3: Write minimal implementation**

Register routes with org scoping middleware.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @fair/api test`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/scenarios apps/api/src/simulation apps/api/src/controls
git commit -m "feat(api): add scenario and simulation endpoints"
```

---

### Task 7: Frontend — wizard shell and step components

**Files:**
- Create: `apps/web/src/components/wizard/WizardShell.tsx`, `WizardSteps.tsx`
- Create: `apps/web/src/components/wizard/steps/Step1_OrgContext.tsx`, `Step2_Scenario.tsx`, `Step3_TEF.tsx`, `Step4_Vulnerability.tsx`, `Step5_Loss.tsx`, `Step6_ControlsSimulation.tsx`

**Interfaces:**
- Consumes: Zod schemas per step, wizard context
- Produces: WizardShell with stepper, validation gate, persistence

- [ ] **Step 1: Write the failing test**

```tsx
// apps/web/src/components/wizard/__tests__/WizardShell.test.tsx
render(<WizardShell steps={6} />)
expect(screen.getAllByTestId('wizard-step-indicator').length).toBe(6)
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @fair/web test`
Expected: FAIL (component not found)

- [ ] **Step 3: Write minimal implementation**

Implement shell + steps.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @fair/web test`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/components/wizard
git commit -m "feat(web): add wizard shell and step components"
```

---

### Task 8: Frontend — AI suggestion panel and wizard validation

**Files:**
- Create: `apps/web/src/components/AISuggestionPanel.tsx`
- Create: `apps/web/src/components/wizard/validation/useWizardValidation.ts`
- Modify: step components to accept `aiSuggestion` / `onAcceptSuggestion`

**Interfaces:**
- Consumes: `AISuggestionPanel` props: `open`, `field`, `suggestion`, `basis[]`, `onAccept`
- Produces: validated step progression

- [ ] **Step 1: Write the failing test**

```tsx
render(<AISuggestionPanel suggestion={...} />)
expect(screen.getByText(/basis/i)).toBeInTheDocument()
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @fair/web test`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @fair/web test`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/components/AISuggestionPanel.tsx apps/web/src/components/wizard/validation
git commit -m "feat(web): add ai suggestion panel with basis display"
```

---

### Task 9: Frontend — control library, simulation runner, dashboards

**Files:**
- Create: `apps/web/src/components/ControlLibrary.tsx`
- Create: `apps/web/src/components/SimulationRunner.tsx`
- Create: `apps/web/src/components/dashboard/DashboardExecutive.tsx`
- Create: `apps/web/src/components/dashboard/DashboardRiskOfficer.tsx`

**Interfaces:**
- Consumes: control list API, simulation status API
- Produces: interactive UI wired to backend

- [ ] **Step 1: Write the failing test**

```tsx
render(<ControlLibrary controls={[]} onChange={jest.fn()} />)
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @fair/web test`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @fair/web test`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/components/ControlLibrary.tsx apps/web/src/components/SimulationRunner.tsx apps/web/src/components/dashboard
git commit -m "feat(web): add control library, simulation runner, dashboards"
```

---

### Task 10: Risk profile onboarding and MSAL login integration

**Files:**
- Create: `apps/web/src/components/RiskProfileOnboarding.tsx`
- Modify: `apps/web/src/auth/msal.ts` with auth hooks
- Create: `apps/web/src/pages/Login.tsx`

**Interfaces:**
- Consumes: MSAL authentication
- Produces: 5-question onboarding wizard feeding org profile

- [ ] **Step 1: Write the failing test**

```tsx
render(<RiskProfileOnboarding onComplete={jest.fn()} />)
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @fair/web test`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @fair/web test`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/components/RiskProfileOnboarding.tsx apps/web/src/pages/Login.tsx
git commit -m "feat(web): add risk profile onboarding and msal login"
```

---

### Task 11: Audit trail service

**Files:**
- Create: `apps/api/src/audit/audit.service.ts`, `apps/api/src/audit/audit.routes.ts`

**Interfaces:**
- Consumes: entity change events
- Produces: `audit_log` writes for scenario mutations and simulation runs

- [ ] **Step 1: Write the failing test**

```ts
expect(await auditService.record({ orgId, action: 'scenario.update', entityId })).toBeDefined()
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @fair/api test`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @fair/api test`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/audit
git commit -m "feat(api): add audit trail service"
```

---

### Task 12: End-to-end flow, deployment manifests, docs

**Files:**
- Create: `docker-compose.prod.yml`, `k8s/` manifests (deployment, service, ingress), updated `README.md`

**Interfaces:**
- Consumes: all prior tasks
- Produces: deployable stack

- [ ] **Step 1: Write the failing test**

```bash
docker compose -f docker-compose.prod.yml config -q
```

- [ ] **Step 2: Run test to verify it fails**

Run: `docker compose -f docker-compose.prod.yml config -q`
Expected: FAIL (file missing)

- [ ] **Step 3: Write minimal implementation**

- [ ] **Step 4: Run test to verify it passes**

Run: `docker compose -f docker-compose.prod.yml config -q`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add docker-compose.prod.yml k8s
git commit -m "chore: add production deployment manifests"
```

---

## Verification Strategy

- **Unit tests:** Vitest (web), Jest (api), PyTest (ai) — each task ends with green run.
- **Integration:** Fastify `inject` tests for API endpoints; Prisma migration checks.
- **E2E:** Playwright flow — login → onboarding → wizard step 1-6 → simulation → dashboard.
- **Performance:** Monte Carlo 10k iterations < 3s; AI suggestion p95 < 500ms.

## Risk Assessment (for the implementation itself)

| Risk | Mitigation |
|------|-----------|
| Scope creep across many tasks | Follow plan tasks strictly; no new subsystems without plan update |
| AI service integration complexity | Isolate behind interface; mock in web tests |
| Monte Carlo correctness | Deterministic seed + statistical assertions in tests |
| Multi-tenant data leak | org_id scoping in all queries + tests |

---

*Next step: execute via writing-plans recommendation — subagent-driven (fresh subagent per task, two-stage review) or inline execution.*
