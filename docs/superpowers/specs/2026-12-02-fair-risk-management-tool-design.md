# FAIR Risk Management Tool — Design Specification

**Date:** 2026-12-02  
**Version:** 1.0  
**Status:** Approved for Implementation Planning

---

## 1. Product Overview

A multi-organisation, multi-user, wizard-led cyber risk management application based on the **FAIR (Factor Analysis of Information Risk)** methodology. Designed for Nigerian financial institutions with embedded regulatory frameworks (CBN, NITDA, NDPA 2023).

**Core value:** Transforms spreadsheet-based FAIR assessments into a guided, AI-assisted, simulation-capable platform with audit trail and executive dashboards.

---

## 2. Architecture

### 2.1 Multi-Tenancy Model

- **Organisation** = isolated tenant (one bank/financial institution)
- **Row-level security** via `org_id` on all tables
- **Users** belong to exactly one organisation
- **Data isolation** enforced at database and API layer

### 2.2 User Roles

| Role | Permissions |
|------|-------------|
| Org Admin | Manage users, org settings, full risk register access |
| Risk Officer | Create/edit scenarios, assign controls, run simulations |
| Auditor | Read-only access to all scenarios and evidence |
| Executive | Dashboard view only (risk appetite, residual risk heatmap) |
| Viewer | Read-only access to assigned scenarios |

### 2.3 Authentication

- **Azure AD (Entra ID)** via OIDC / MSAL.js
- Organisations provisioned by domain claim or admin invitation
- Token-based API auth with org-scoped claims

---

## 3. Wizard-Led Risk Assessment Flow (6 Steps)

### Step 1: Organisation & Context
- Org auto-selected from user's token
- Define assessment scope: asset/system name, business unit, criticality

### Step 2: Scenario Definition
- Scenario ID auto-generated (SCN-XX)
- Threat actor selection (Cybercriminal, Insider, Nation-State, etc.)
- Asset at risk (linked to CMDB or free text)

### Step 3: Frequency Input (TEF)
- **Threat Event Frequency**: min / most-likely / max events per year
- AI pre-populates from:
  - Org profile (sector, size, geography)
  - Public sources (Verizon DBIR, CBN Fraud Reports, NITDA, Sophos, etc.)
- Every value shows **basis + source + confidence** inline

### Step 4: Vulnerability Input
- Probability of loss given threat event: min / most-likely / max %
- AI suggests based on:
  - Control coverage (from Control Library)
  - Industry benchmarks
  - Historical org incidents

### Step 5: Loss Magnitude
- **Primary Loss** (direct): min / most-likely / max (₦)
- **Secondary Loss** (indirect/reputational/regulatory): min / most-likely / max (₦)
- AI pre-fills from:
  - NDPA 2023 penalties
  - IBM Cost of Data Breach benchmarks (Nigeria-adjusted)
  - Coveware ransomware data

### Step 6: Control Selection & Simulation
- Select controls from **Control Library** (20+ predefined, extensible)
- Each control shows: TEF Red, Vuln Red, LM Red, Cost, Status
- AI recommends optimal control set for risk appetite
- **Run Monte Carlo** (configurable iterations, default 1,000)
- Results: Average Risk, P90, P95, Residual vs Appetite, Risk Ranking

---

## 4. AI-Assisted Inputs (Fool-Proof UX)

### 4.1 Auto-Population with Justifications
- On new scenario creation, **all fields pre-filled** by AI
- Each value displays:
  - **Suggested value** (editable)
  - **Basis**: "Verizon DBIR 2024 — Nigerian banks: 20-30 phishing attempts/month"
  - **Source**: Link to public report or internal data
  - **Confidence**: High / Medium / Low

### 4.2 Auto-Appearing Suggestion Panel
- Slides in when user focuses any input field
- Context-aware: shows relevant suggestions for that specific field
- Dismisses on click-away or Esc; never blocks workflow
- Accept with one click; edit inline

### 4.3 Step-by-Step Validation
- Wizard validates each step before "Next" enabled
- Green checkmarks for completed steps
- Critical missing data = hard block with inline AI suggestion to fix
- No silent failures; always explain *why* and *how to fix*

### 4.4 Onboarding Risk Profile Questionnaire
- First login: 5 questions
  1. Sector (Banking, Insurance, Fintech, etc.)
  2. Annual revenue band
  3. Staff count
  4. Geographic footprint
  5. Regulatory exposure (CBN, NITDA, NDPA, PCI-DSS, etc.)
- Seeds AI suggestions and risk appetite defaults (₦50M default, editable)

---

## 5. Data Model

```
Organisation
  ├─ id (UUID)
  ├─ name
  ├─ domain (for Azure AD mapping)
  ├─ risk_appetite_annual_ngn (default 50,000,000)
  ├─ sector
  ├─ size_band
  ├─ geography
  ├─ regulatory_flags (jsonb)
  └─ created_at

User
  ├─ id (UUID)
  ├─ org_id (FK)
  ├─ azure_ad_oid
  ├─ email
  ├─ role (enum: admin, risk_officer, auditor, executive, viewer)
  └─ created_at

RiskScenario
  ├─ id (UUID)
  ├─ org_id (FK)
  ├─ scenario_id (SCN-01, SCN-02, ...)
  ├─ name
  ├─ asset_at_risk
  ├─ threat_actor
  ├─ tef_min, tef_likely, tef_max
  ├─ vuln_min, vuln_likely, vuln_max
  ├─ primary_loss_min, primary_loss_likely, primary_loss_max
  ├─ secondary_loss_min, secondary_loss_likely, secondary_loss_max
  ├─ inherent_risk_avg (computed)
  ├─ residual_risk_avg (computed after controls)
  ├─ control_effectiveness_pct (computed)
  ├─ risk_level (enum: low, medium, high, critical)
  ├─ status (draft, reviewed, approved)
  ├─ created_by (FK User)
  ├─ created_at
  └─ updated_at

Control
  ├─ id (UUID)
  ├─ control_id (CTRL-001, CTRL-002, ...)
  ├─ name
  ├─ category (Technical, Administrative, Transfer)
  ├─ tef_reduction (0-1)
  ├─ vuln_reduction (0-1)
  ├─ lm_reduction (0-1)
  ├─ cost_ngn
  ├─ status (Implemented, Partial, Not Implemented)
  ├─ source_references (text[])
  └─ is_custom (boolean)

ScenarioControl (join)
  ├─ scenario_id (FK)
  ├─ control_id (FK)
  ├─ implemented (boolean)
  └─ notes

SimulationRun
  ├─ id (UUID)
  ├─ scenario_id (FK)
  ├─ iterations (int, default 1000)
  ├─ avg_risk_ngn
  ├─ p90_risk_ngn
  ├─ p95_risk_ngn
  ├─ max_risk_ngn
  ├─ risk_reduction_ngn
  ├─ appetite_remaining_ngn
  ├─ status (pending, running, completed, failed)
  ├─ results_json (full distribution)
  ├─ started_at
  └─ completed_at
```

---

## 6. Component Architecture

### 6.1 Frontend (React + TypeScript + Vite)

| Component | Purpose |
|-----------|---------|
| `WizardShell` | Stepper, progress, validation gate, step persistence |
| `ScenarioBuilder` | 6-step form with Zod schemas per step |
| `AISuggestionPanel` | Auto-appear, basis display, accept/edit, confidence badge |
| `ControlLibrary` | Searchable, filterable table with effectiveness sliders |
| `SimulationRunner` | Config iterations, trigger job, poll WebSocket/SSE for results |
| `DashboardExecutive` | Read-only: appetite gauge, risk ranking bars, P90/P95, heatmap |
| `DashboardRiskOfficer` | Interactive: scenario list, drill-down, re-run simulation |
| `RiskProfileOnboarding` | 5-question questionnaire on first login |
| `OrgSettings` | Risk appetite, users, Azure AD domain mapping |

**Forms:** React Hook Form + Zod (schema-driven, step validation)

**Charts:** Recharts / Chart.js
- Horizontal bar: Risk ranking by residual exposure
- Gauge: Risk appetite vs residual
- Histogram: Monte Carlo distribution

### 6.2 Backend API (Fastify + Prisma + PostgreSQL)

**Endpoints:**
- `POST /api/scenarios` — create draft
- `PATCH /api/scenarios/:id/step/:step` — save step
- `POST /api/scenarios/:id/simulate` — enqueue simulation job
- `GET /api/scenarios/:id/simulation/:runId` — poll results
- `GET /api/controls` — list library
- `POST /api/ai/suggest` — AI suggestion endpoint (field + context → suggestion + basis)
- `GET /api/dashboard/executive` — aggregated org metrics

**Auth middleware:** Validates Azure AD JWT, extracts org_id, enforces role permissions.

### 6.3 AI/ML Microservice (FastAPI + Python)

- **Monte Carlo Engine:** Vectorized NumPy simulation (10k iterations < 1s)
- **Suggestion Service:** Rules + embeddings over public data corpus
  - Inputs: field name, org profile, current values, control coverage
  - Output: suggested min/likely/max + basis array + confidence
- **Training data:** Curated public sources (CBN, NITDA, Verizon DBIR, IBM, Sophos, MITRE ATT&CK, Coveware, NDPA, Gartner)

### 6.4 Async Processing (BullMQ + Redis)

- Simulation jobs queued, processed by Python worker
- WebSocket/SSE for real-time progress updates
- Results stored in `SimulationRun.results_json`

---

## 7. Regulatory Framework Embedding

| Framework | Embedded As |
|-----------|-------------|
| CBN Cybersecurity Framework 2024 | Control mappings, risk appetite guidance |
| CBN RBS Framework 2025 | Scenario templates for banking |
| NITDA Data Protection Guidelines 2024 | TEF/Vuln benchmarks |
| NDPA 2023 / NDPC | Secondary loss calculations (penalties) |
| NIBSS Fraud Statistics 2024 | Nigerian TEF baselines |
| ISO 27001 / NIST CSF | Control library categorization |
| MITRE ATT&CK v14 | Threat actor / technique mapping |

---

## 8. Non-Functional Requirements

| Requirement | Target |
|-------------|--------|
| Multi-org isolation | Row-level security + API scoping |
| Simulation latency | < 3s for 10k iterations |
| AI suggestion latency | < 500ms p95 |
| Concurrent users per org | 50+ |
| Data residency | Nigeria (configurable region) |
| Audit trail | All scenario changes, simulation runs, approvals |
| Backup / DR | Daily PG dump, RPO 24h, RTO 4h |

---

## 9. Deployment

- **Local dev:** Docker Compose (Postgres, Redis, API, AI service, Frontend)
- **Production:** Kubernetes (Helm charts) or managed services
- **CI/CD:** GitHub Actions → container registry → K8s
- **Secrets:** Azure Key Vault / HashiCorp Vault

---

## 10. Open Questions for Implementation Planning

1. **AI model hosting:** Self-hosted (llama.cpp / vLLM) vs API (OpenAI/Azure OpenAI)?
2. **Public data corpus:** Pre-load at build time or fetch via scheduled job?
3. **Control library extensibility:** UI for custom controls or admin-only API?
4. **Export formats:** PDF executive report, Excel risk register, JSON for audit?
5. **Notification:** Email/Teams alerts for simulation completion, appetite breach?

---

**End of Design Specification**

*Next step: Invoke `writing-plans` skill to create detailed implementation plan.*