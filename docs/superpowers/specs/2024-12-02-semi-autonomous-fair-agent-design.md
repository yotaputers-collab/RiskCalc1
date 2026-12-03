# Semi-Autonomous FAIR Risk Agent — Design Specification

**Date:** 2024-12-02  
**Status:** Approved — ready for implementation planning  
**Scope:** Convert the human-driven 6-step wizard into a semi-autonomous AI agent that runs the full FAIR assessment workflow with mandatory step-level human review.

---

## 1. Autonomy & Approval Model

### 1.1 Autonomy Level
**Semi-autonomous** — the agent drives the workflow end-to-end, computes estimates, and pauses only for mandatory human review at step boundaries where estimates are non-trivial.

### 1.2 Approval Flow (Hybrid, Option B)
- Agent auto-completes each step where it can compute a non-trivial estimate.
- **Always pauses at end of each step** for mandatory human review before persisting.
- Agent presents: recommendation + source/basis/confidence + provenance.
- Human actions: **Approve** / **Modify** / **Reject**.
- On **Approve** → agent persists value and proceeds to next step.
- On **Modify/Reject** → user's value becomes a **constraint** for downstream steps; agent re-runs synthesis with that constraint and re-presents.

### 1.3 Trivial vs. Non-Trivial Estimates
- **Trivial**: Steps where all inputs come directly from user (e.g., step 1 org context, step 2 scenario type). Agent skips review gate.
- **Non-trivial**: Steps requiring synthesis of external data, benchmarks, or FAIR calculations (steps 3–6). Always triggers review pause.

### 1.4 User Overrides as Constraints
When a human modifies an agent estimate, that value is recorded as a **constraint** in `userOverrides[step]`. All downstream agent synthesis passes receive this constraint and must respect it (e.g., user lowers TEF → vulnerability and loss magnitude estimates adjust within the new bound).

---

## 2. Agent Tool & Integration Architecture (Option C)

### 2.1 Tool Surface
All external data sources are first-class agent tools, called **autonomously** by the agent based on what each step requires.

| Tool | Access Pattern | Auth Model | Caching |
|------|----------------|------------|---------|
| Azure AD (org structure, MFA, roles) | Direct API call per assessment | App registration with scoped permissions | Short TTL (5–15 min) |
| SIEM (threat event freq, attack patterns) | Pre-researched bundle at assessment start + refresh on demand | Service account with read-only query access | 1-hour cache, invalidated on assessment change |
| VAPT/Scanner (vulns, CVSS, exploitability) | Pre-researched bundle + delta sync | API key per scanner vendor | 4-hour cache |
| Industry Benchmarks (CBN, DBIR, FAIR-U) | Pre-researched bundle at step 3/4 | Static reference data, no auth | Static, versioned |
| Internal Historical (prior assessments, incidents) | Direct DB query via Prisma | Same org-scoped auth as API | Real-time |

### 2.2 Tool Interface
```typescript
interface AgentTool {
  name: string;
  description: string;
  invoke: (params: any, context: AssessmentContext) => Promise<ToolResult>;
  estimateConfidence: (context: AssessmentContext) => number; // 0–100
}

interface ToolResult {
  data: any;
  confidence: number;
  provenance: string[];
  timestamp: Date;
}
```

### 2.3 Tool Orchestration Service
A **separate backend service** handles all vendor-specific protocols, auth, caching, rate limiting, and result normalization.

**Responsibilities:**
- Auth per vendor (service accounts, API keys, Azure app registration)
- Caching with TTLs per vendor
- Rate limiting and retry/backoff per vendor
- Normalizes all results into `ToolResult` shape with `confidence`, `provenance`, `timestamp`
- Exposes a single typed `invoke(toolName, params, assessmentContext)` interface to the agent

**Architecture:**
```
┌─────────────────┐     invoke(tool, params)     ┌──────────────────────┐
│  AI Agent Loop  │ ───────────────────────────► │  Tool Orchestration  │
│  (semi-auto)    │ ◄─────────────────────────── │      Service         │
└─────────────────┘      ToolResult + conf      └──────────────────────┘
                                                           │
                    ┌──────────────────────────────────────┼────────────────┐
                    ▼              ▼                ▼         ▼                ▼
              Azure AD         SIEM API        VAPT/Scanner  Benchmarks   Historical DB
```

---

## 3. Agent Loop, Memory & State

### 3.1 Memory Model (3 Layers)

| Layer | Content | Lifetime | Storage |
|-------|---------|----------|---------|
| **Working memory** | Current step's tool results, intermediate calculations, candidate estimates | Single step | In-process (agent loop) |
| **Assessment memory** | Approved values per step, user overrides (as constraints), provenance chain | Full assessment | Prisma DB (`RiskAssessment` + related tables) |
| **Org memory** | Historical patterns, prior assessment outcomes, org-specific control effectiveness | Cross-assessment | Prisma DB (aggregated queries) |

### 3.2 State Machine
```
DRAFT → [step 1..6 loop] → AWAITING_REVIEW(step N) → APPROVED(step N) → ... → COMPLETED
                ↑                    │
                └── REJECTED/MODIFIED ─┘ (re-run step with override as constraint)
```

### 3.3 Prior-Step Revision on Contradiction
When the agent reaches a later step and finds that newer data/estimates contradict an earlier approved step:
1. Detect the contradiction.
2. Quantify the impact/magnitude.
3. If material, mark the earlier step as **stale**.
4. Route it back through the mandatory human-review gate for that step.
5. After human approves revision, recompute dependent downstream steps and re-enter their review loops.

### 3.4 Org Memory Learning
After simulations complete and actual outcomes are recorded, the org memory layer stores learnings (e.g., mean actual BEC loss, control effectiveness) and feeds them back into future agent estimates, with provenance and adjusted confidence.

### 3.4 Agent Loop Pseudocode
```typescript
for step in 1..6:
  context = buildContext(assessment, orgMemory, userOverrides)
  tools = selectTools(step, context)          // agent decides autonomously
  results = orchestrationService.invokeAll(tools, context)
  estimate, confidence = synthesize(results, context)
  if isNonTrivial(estimate):
    pause → present(estimate, confidence, provenance)
    wait for human: approve | modify | reject
    if modify/reject: userOverrides[step] = humanValue; re-synthesize with constraint
  persist(step, approvedValue, provenance)
```

---

## 4. Agent Runtime & API Surface

### 4.1 Agent Service
The agent runs as an **internal background service** within the Express backend, not a separate process. It is invoked via typed internal calls, not HTTP.

**Entry point:** `AgentOrchestrator.runAssessment(assessmentId, orgId, userId)`

**API surface for frontend:**
- `POST /api/agent/start` — starts agent loop for an assessment; returns immediately with jobId
- `GET /api/agent/status/:jobId` — polls current step, state, pending review
- `POST /api/agent/review/:jobId` — submits human decision (approve/modify/reject) for current step
- `GET /api/agent/result/:jobId` — returns final assessment + simulation results

**Background execution:** Uses existing BullMQ/Redis queue (`agent-jobs` queue) for long-running agent loops. Agent state (current step, working memory) persisted to DB for resumability.

### 4.2 Assessment Context Object
```typescript
interface AssessmentContext {
  assessmentId: string;
  orgId: string;
  userId: string;
  currentStep: number;
  approvedSteps: Record<number, { value: any; provenance: string[]; timestamp: Date }>;
  userOverrides: Record<number, any>;
  orgMemory: {
    avgActualLoss: number;
    controlEffectiveness: Record<string, number>;
    priorAssessments: PriorAssessmentSummary[];
  };
}
```

---

## 5. Data Model Changes (Prisma)

### 5.1 New Tables
```prisma
model AgentJob {
  id            String    @id @default(uuid())
  assessmentId  String
  orgId         String
  status        AgentJobStatus // RUNNING | AWAITING_REVIEW | COMPLETED | FAILED
  currentStep   Int       @default(0)
  workingMemory Json?     // serialized working memory
  createdAt     DateTime  @default(now())
  updatedAt     DateTime  @updatedAt
  @@index([assessmentId])
  @@index([orgId, status])
}

model AgentStepReview {
  id            String   @id @default(uuid())
  agentJobId    String
  step          Int
  agentEstimate Json     // { value, confidence, provenance, toolResults }
  humanDecision AgentReviewDecision // APPROVED | MODIFIED | REJECTED
  humanValue    Json?    // if MODIFIED
  reviewedAt    DateTime @default(now())
  @@index([agentJobId])
}

model OrgMemory {
  id                    String   @id @default(uuid())
  orgId                 String   @unique
  avgActualLoss         Float?
  controlEffectiveness  Json     // { controlName: effectiveness }
  priorAssessmentCount  Int      @default(0)
  updatedAt             DateTime @updatedAt
}
```

### 5.2 RiskAssessment Extensions
```prisma
model RiskAssessment {
  // ... existing fields ...
  agentJobId     String?    // link to AgentJob
  userOverrides  Json?      // per-step constraints from human
  provenanceChain Json?    // full trace: step → tool → result → estimate → decision
}
```

---

## 6. Error Handling & Resilience

| Failure Mode | Handling |
|--------------|----------|
| Tool orchestration timeout | Retry with backoff (max 3); on final failure, mark tool as unavailable, lower confidence, continue with remaining tools |
| Tool auth failure | Alert ops, mark tool unavailable, continue with cached data if within TTL |
| Agent loop crash mid-step | AgentJob state persisted → can resume from last persisted step |
| Contradiction detection fails silently | Unit test coverage on contradiction logic; add watchdog that re-evaluates prior steps after each step completes |
| Org memory stale | Refresh on every new assessment completion; TTL-based invalidation |

---

## 7. Testing Strategy

- **Unit tests:** Agent synthesis logic per step, constraint propagation, contradiction detection
- **Integration tests:** Agent loop with mocked tool orchestration service; full step 1→6 flow with simulated human reviews
- **Contract tests:** Tool orchestration service against vendor API contracts (SIEM, VAPT, Azure AD)
- **E2E tests:** Full assessment from `POST /api/agent/start` through simulation completion

---

## 8. Rollout Plan

| Phase | Scope | Gate |
|-------|-------|------|
| 1 | Tool orchestration service + core interfaces | Unit tests pass |
| 2 | Agent loop with steps 1–3 (TEF) | Integration tests pass |
| 3 | Steps 4–6 (vulnerability, loss, controls, simulation) | E2E tests pass |
| 4 | Org memory learning + prior-step revision | Manual verification on staging |
| 5 | Frontend agent status/review UI | UAT with risk analysts |

---

## 9. Open Questions (for implementation)

1. **Confidence scoring calibration** — what numeric thresholds map to "high/medium/low" confidence per tool?
2. **Provenance format** — standardize to `source:vendor:queryId:timestamp` or similar?
3. **Agent LLM provider** — reuse existing Azure OpenAI deployment or dedicated model?
4. **Prompt engineering** — where do step-specific prompts live (files, DB, config)?

---

## 10. Approval Log

| Section | Approved By | Date |
|---------|-------------|------|
| 1–3 (Autonomy, Tools, Memory) | User | 2024-12-02 |
| 4–10 (Runtime, Data Model, Testing, Rollout) | Pending | — |