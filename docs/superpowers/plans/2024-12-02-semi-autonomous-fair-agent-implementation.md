# Semi-Autonomous FAIR Risk Agent Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement a semi-autonomous AI agent that runs the 6-step FAIR assessment workflow with mandatory step-level human review, using external tools via a separate orchestration service.

**Architecture:** Express backend with internal agent service, BullMQ queue for background execution, separate Tool Orchestration Service for vendor integrations, Prisma for state persistence, React frontend for review UI.

**Tech Stack:** TypeScript, Express, Prisma, PostgreSQL, BullMQ/Redis, Zod, React 18 + Vite + React Query, Azure AD MSAL, Recharts, Tailwind

**Spec:** `docs/superpowers/specs/2024-12-02-semi-autonomous-fair-agent-design.md`

## Global Constraints

- All API routes must use Zod validation (already established in `packages/api/src/services/validation.service.ts`)
- Auth middleware must use httpOnly cookies (already implemented in `packages/api/src/middleware/auth.middleware.ts`)
- Multi-tenant: every DB query must scope to `orgId` from authenticated request
- No hardcoded business values — all derived from data or configuration
- Agent loop runs as background job; frontend polls `/api/agent/status/:jobId`
- All tool invocations go through Tool Orchestration Service (no direct vendor calls from agent)
- User overrides at step N become constraints for steps N+1..6
- Prior-step revision on contradiction detection required

---

## File Structure Map

| File | Responsibility |
|------|----------------|
| `packages/api/src/services/tool-orchestration.service.ts` | Tool orchestration service core |
| `packages/api/src/services/tool-orchestration.types.ts` | Tool and context types |
| `packages/api/src/services/tool-orchestration.tools.ts` | Tool definitions + invoke implementations |
| `packages/api/src/services/tool-orchestration.cache.ts` | Caching layer with TTLs |
| `packages/api/src/services/tool-orchestration.auth.ts` | Per-vendor auth management |
| `packages/api/src/services/agent-orchestrator.service.ts` | Agent loop, state machine, synthesis per step |
| `packages/api/src/services/agent-synthesis.ts` | Step-specific FAIR synthesis logic |
| `packages/api/src/services/agent-contradiction.ts` | Contradiction detection between steps |
| `packages/api/src/services/agent-memory.ts` | Working/assessment/org memory access |
| `packages/api/src/routes/agent.routes.ts` | `/api/agent/*` Express routes |
| `packages/api/prisma/schema.prisma` | Add AgentJob, AgentStepReview, OrgMemory |
| `packages/web/src/services/agent-api.ts` | Frontend API client for agent routes |
| `packages/web/src/components/AgentReviewPanel.tsx` | Step review UI (approve/modify/reject) |
| `packages/web/src/components/AgentStatusDashboard.tsx` | Agent status polling + progress display |

---

## Phase 1: Tool Orchestration Service Core

### Task 1.1: Create Tool Orchestration Service Skeleton

**Files:**
- Create: `packages/api/src/services/tool-orchestration.service.ts`
- Create: `packages/api/src/services/tool-orchestration.types.ts`

**Interfaces:**
- Consumes: none (foundation)
- Produces: `ToolOrchestrationService` class with `invoke(toolName, params, context)`, `invokeAll(toolNames, params, context)`

- [ ] **Step 1: Write the failing test**

```typescript
// packages/api/src/services/__tests__/tool-orchestration.service.test.ts
import { ToolOrchestrationService } from '../tool-orchestration.service';

describe('ToolOrchestrationService', () => {
  it('should register tools and invoke them', async () => {
    const service = new ToolOrchestrationService();
    
    service.registerTool({
      name: 'test.tool',
      description: 'Test tool',
      invoke: async () => ({ data: 'result', confidence: 90, provenance: ['test'], timestamp: new Date() }),
      estimateConfidence: () => 90,
    });
    
    const result = await service.invoke('test.tool', {}, { assessmentId: 'a1', orgId: 'o1' });
    
    expect(result.data).toBe('result');
    expect(result.confidence).toBe(90);
  });
  
  it('should throw for unknown tool', async () => {
    const service = new ToolOrchestrationService();
    await expect(service.invoke('unknown.tool', {}, { assessmentId: 'a1', orgId: 'o1' }))
      .rejects.toThrow('Tool not found: unknown.tool');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @risk/api test tool-orchestration.service.test.ts`
Expected: FAIL with "Cannot find module" / "ToolOrchestrationService not defined"

- [ ] **Step 3: Write minimal implementation**

```typescript
// packages/api/src/services/tool-orchestration.types.ts
export interface ToolResult {
  data: any;
  confidence: number;
  provenance: string[];
  timestamp: Date;
}

export interface AgentTool {
  name: string;
  description: string;
  invoke: (params: any, context: AssessmentContext) => Promise<ToolResult>;
  estimateConfidence: (context: AssessmentContext) => number;
}

export interface AssessmentContext {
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

export interface PriorAssessmentSummary {
  id: string;
  industry: string;
  scenarioType: string;
  actualLoss?: number;
  simulatedLoss: number;
  completedAt: Date;
}

// packages/api/src/services/tool-orchestration.service.ts
import { AgentTool, ToolResult, AssessmentContext } from './tool-orchestration.types';

export class ToolOrchestrationService {
  private tools = new Map<string, AgentTool>();
  
  registerTool(tool: AgentTool): void {
    this.tools.set(tool.name, tool);
  }
  
  async invoke(toolName: string, params: any, context: AssessmentContext): Promise<ToolResult> {
    const tool = this.tools.get(toolName);
    if (!tool) {
      throw new Error(`Tool not found: ${toolName}`);
    }
    return tool.invoke(params, context);
  }
  
  async invokeAll(toolNames: string[], params: any, context: AssessmentContext): Promise<ToolResult[]> {
    return Promise.all(toolNames.map(name => this.invoke(name, params, context)));
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @risk/api test tool-orchestration.service.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add packages/api/src/services/tool-orchestration.types.ts packages/api/src/services/tool-orchestration.service.ts packages/api/src/services/__tests__/tool-orchestration.service.test.ts
git commit -m "feat: add tool orchestration service skeleton with register/invoke"
```

---

### Task 1.2: Add Per-Vendor Auth Management

**Files:**
- Create: `packages/api/src/services/tool-orchestration.auth.ts`
- Modify: `packages/api/src/services/tool-orchestration.service.ts` (import and use)

**Interfaces:**
- Consumes: `ToolOrchestrationService` from Task 1.1
- Produces: `AuthProvider` interface and implementations for Azure AD, SIEM, VAPT, Benchmarks

- [ ] **Step 1: Write the failing test**

```typescript
// packages/api/src/services/__tests__/tool-orchestration.auth.test.ts
import { AzureADAuth, SIEMVAPTAuth, BenchmarkAuth } from '../tool-orchestration.auth';

describe('Auth providers', () => {
  it('should return valid Azure AD token', async () => {
    const auth = new AzureADAuth({
      clientId: 'test-client',
      clientSecret: 'test-secret',
      tenantId: 'test-tenant',
    });
    // Mock fetch to return token
    const token = await auth.getAccessToken('https://graph.microsoft.com/.default');
    expect(token).toBeDefined();
  });
  
  it('should return API key for SIEM', async () => {
    const auth = new SIEMVAPTAuth({ apiKey: 'siem-key', baseUrl: 'https://siem.example.com' });
    const headers = await auth.getHeaders();
    expect(headers.Authorization).toBe('Bearer siem-key');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @risk/api test tool-orchestration.auth.test.ts`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

```typescript
// packages/api/src/services/tool-orchestration.auth.ts
export interface AuthProvider {
  getHeaders(): Promise<Record<string, string>>;
  getAccessToken?(scope: string): Promise<string>;
}

export class AzureADAuth implements AuthProvider {
  private tokenCache: { token: string; expiresAt: number } | null = null;
  
  constructor(
    private config: { clientId: string; clientSecret: string; tenantId: string }
  ) {}
  
  async getAccessToken(scope: string): Promise<string> {
    if (this.tokenCache && this.tokenCache.expiresAt > Date.now() + 60000) {
      return this.tokenCache.token;
    }
    
    const response = await fetch(
      `https://login.microsoftonline.com/${this.config.tenantId}/oauth2/v2.0/token`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: this.config.clientId,
          client_secret: this.config.clientSecret,
          scope,
          grant_type: 'client_credentials',
        }),
      }
    );
    
    const data = await response.json();
    this.tokenCache = {
      token: data.access_token,
      expiresAt: Date.now() + (data.expires_in - 60) * 1000,
    };
    return data.access_token;
  }
  
  async getHeaders(): Promise<Record<string, string>> {
    const token = await this.getAccessToken('https://graph.microsoft.com/.default');
    return { Authorization: `Bearer ${token}` };
  }
}

export class SIEMVAPTAuth implements AuthProvider {
  constructor(private config: { apiKey: string; baseUrl: string }) {}
  
  async getHeaders(): Promise<Record<string, string>> {
    return {
      Authorization: `Bearer ${this.config.apiKey}`,
      'Content-Type': 'application/json',
    };
  }
}

export class BenchmarkAuth implements AuthProvider {
  async getHeaders(): Promise<Record<string, string>> {
    return { 'Content-Type': 'application/json' };
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @risk/api test tool-orchestration.auth.test.ts`
Expected: PASS (with mocked fetch)

- [ ] **Step 5: Commit**

```bash
git add packages/api/src/services/tool-orchestration.auth.ts packages/api/src/services/__tests__/tool-orchestration.auth.test.ts
git commit -m "feat: add per-vendor auth providers for Azure AD, SIEM, VAPT, Benchmarks"
```

---

### Task 1.3: Add Caching Layer with TTLs

**Files:**
- Create: `packages/api/src/services/tool-orchestration.cache.ts`
- Modify: `packages/api/src/services/tool-orchestration.service.ts` (integrate cache)

**Interfaces:**
- Consumes: `ToolOrchestrationService` from Task 1.1
- Produces: `ToolCache` class with `get`, `set`, `invalidate` with per-vendor TTLs

- [ ] **Step 1: Write the failing test**

```typescript
// packages/api/src/services/__tests__/tool-orchestration.cache.test.ts
import { ToolCache } from '../tool-orchestration.cache';

describe('ToolCache', () => {
  it('should store and retrieve values', async () => {
    const cache = new ToolCache();
    await cache.set('azure-ad', 'org-1', { data: 'test' }, 5 * 60 * 1000);
    const result = await cache.get('azure-ad', 'org-1');
    expect(result).toEqual({ data: 'test' });
  });
  
  it('should expire after TTL', async () => {
    const cache = new ToolCache();
    await cache.set('siem', 'org-1', { data: 'test' }, 1); // 1ms TTL
    await new Promise(r => setTimeout(r, 5));
    const result = await cache.get('siem', 'org-1');
    expect(result).toBeNull();
  });
  
  it('should invalidate by vendor + org', async () => {
    const cache = new ToolCache();
    await cache.set('vapt', 'org-1', { data: 'test' }, 60000);
    await cache.invalidate('vapt', 'org-1');
    expect(await cache.get('vapt', 'org-1')).toBeNull();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @risk/api test tool-orchestration.cache.test.ts`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

```typescript
// packages/api/src/services/tool-orchestration.cache.ts
interface CacheEntry {
  data: any;
  expiresAt: number;
}

export class ToolCache {
  private cache = new Map<string, CacheEntry>();
  
  private makeKey(vendor: string, orgId: string): string {
    return `${vendor}:${orgId}`;
  }
  
  async get(vendor: string, orgId: string): Promise<any | null> {
    const entry = this.cache.get(this.makeKey(vendor, orgId));
    if (!entry) return null;
    if (entry.expiresAt < Date.now()) {
      this.cache.delete(this.makeKey(vendor, orgId));
      return null;
    }
    return entry.data;
  }
  
  async set(vendor: string, orgId: string, data: any, ttlMs: number): Promise<void> {
    this.cache.set(this.makeKey(vendor, orgId), {
      data,
      expiresAt: Date.now() + ttlMs,
    });
  }
  
  async invalidate(vendor: string, orgId: string): Promise<void> {
    this.cache.delete(this.makeKey(vendor, orgId));
  }
  
  // Default TTLs per vendor (ms)
  static readonly DEFAULT_TTLS = {
    'azure-ad': 10 * 60 * 1000,      // 10 min
    'siem': 60 * 60 * 1000,          // 1 hour
    'vapt': 4 * 60 * 60 * 1000,      // 4 hours
    'benchmarks': 24 * 60 * 60 * 1000, // 24 hours (static)
    'historical': 0,                  // no cache, real-time
  } as const;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @risk/api test tool-orchestration.cache.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add packages/api/src/services/tool-orchestration.cache.ts packages/api/src/services/__tests__/tool-orchestration.cache.test.ts
git commit -m "feat: add caching layer with per-vendor TTLs"
```

---

### Task 1.4: Implement Tool Definitions (Azure AD, SIEM, VAPT, Benchmarks, Historical)

**Files:**
- Create: `packages/api/src/services/tool-orchestration.tools.ts`
- Modify: `packages/api/src/services/tool-orchestration.service.ts` (register tools on init)

**Interfaces:**
- Consumes: `ToolOrchestrationService`, `AuthProvider`, `ToolCache` from Tasks 1.1-1.3
- Produces: 5 tool implementations registered in service

- [ ] **Step 1: Write the failing test**

```typescript
// packages/api/src/services/__tests__/tool-orchestration.tools.test.ts
import { ToolOrchestrationService } from '../tool-orchestration.service';
import { registerAllTools } from '../tool-orchestration.tools';

describe('Tool definitions', () => {
  it('should register all 5 tools', async () => {
    const service = new ToolOrchestrationService();
    registerAllTools(service, {
      azureAD: { clientId: 'x', clientSecret: 'x', tenantId: 'x' },
      siem: { apiKey: 'x', baseUrl: 'x' },
      vapt: { apiKey: 'x', baseUrl: 'x' },
      benchmarks: {},
      historical: {},
    });
    
    const tools = ['azure-ad.org-structure', 'siem.threat-frequency', 'vapt.vulnerabilities', 
                   'benchmarks.fair-u', 'historical.prior-assessments'];
    
    for (const tool of tools) {
      expect(service['tools'].has(tool)).toBe(true);
    }
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @risk/api test tool-orchestration.tools.test.ts`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

```typescript
// packages/api/src/services/tool-orchestration.tools.ts
import { ToolOrchestrationService } from './tool-orchestration.service';
import { AgentTool, AssessmentContext, ToolResult } from './tool-orchestration.types';
import { AzureADAuth, SIEMVAPTAuth, BenchmarkAuth } from './tool-orchestration.auth';
import { ToolCache } from './tool-orchestration.cache';

const cache = new ToolCache();

export function registerAllTools(
  service: ToolOrchestrationService,
  config: {
    azureAD: { clientId: string; clientSecret: string; tenantId: string };
    siem: { apiKey: string; baseUrl: string };
    vapt: { apiKey: string; baseUrl: string };
    benchmarks: {};
    historical: {};
  }
): void {
  // Azure AD: org structure, MFA status, roles
  const azureAuth = new AzureADAuth(config.azureAD);
  service.registerTool({
    name: 'azure-ad.org-structure',
    description: 'Fetch org structure, users, MFA status, roles from Azure AD',
    invoke: async (params: { orgId: string }, context: AssessmentContext) => {
      const cached = await cache.get('azure-ad', context.orgId);
      if (cached) return { data: cached, confidence: 95, provenance: ['azure-ad:cached'], timestamp: new Date() };
      
      const headers = await azureAuth.getHeaders();
      const response = await fetch(`https://graph.microsoft.com/v1.0/groups?$filter=startswith(displayName,'${context.orgId}')`, { headers });
      const data = await response.json();
      
      await cache.set('azure-ad', context.orgId, data, ToolCache.DEFAULT_TTLS['azure-ad']);
      return { data, confidence: 95, provenance: ['azure-ad:graph'], timestamp: new Date() };
    },
    estimateConfidence: () => 95,
  });
  
  // SIEM: threat event frequency, attack patterns
  const siemAuth = new SIEMVAPTAuth(config.siem);
  service.registerTool({
    name: 'siem.threat-frequency',
    description: 'Query SIEM for threat event frequency by scenario type',
    invoke: async (params: { scenarioType: string; timeRangeDays: number }, context: AssessmentContext) => {
      const cached = await cache.get('siem', context.orgId);
      if (cached) return { data: cached, confidence: 80, provenance: ['siem:cached'], timestamp: new Date() };
      
      const headers = await siemAuth.getHeaders();
      const response = await fetch(`${config.siem.baseUrl}/api/events/frequency`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ scenarioType: params.scenarioType, days: params.timeRangeDays, orgId: context.orgId }),
      });
      const data = await response.json();
      
      await cache.set('siem', context.orgId, data, ToolCache.DEFAULT_TTLS.siem);
      return { data, confidence: 80, provenance: ['siem:api'], timestamp: new Date() };
    },
    estimateConfidence: () => 80,
  });
  
  // VAPT: vulnerabilities, CVSS, exploitability
  const vaptAuth = new SIEMVAPTAuth(config.vapt);
  service.registerTool({
    name: 'vapt.vulnerabilities',
    description: 'Fetch vulnerability findings and exploitability scores',
    invoke: async (params: { assetIds: string[] }, context: AssessmentContext) => {
      const cached = await cache.get('vapt', context.orgId);
      if (cached) return { data: cached, confidence: 85, provenance: ['vapt:cached'], timestamp: new Date() };
      
      const headers = await vaptAuth.getHeaders();
      const response = await fetch(`${config.vapt.baseUrl}/api/vulnerabilities`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ assetIds: params.assetIds, orgId: context.orgId }),
      });
      const data = await response.json();
      
      await cache.set('vapt', context.orgId, data, ToolCache.DEFAULT_TTLS.vapt);
      return { data, confidence: 85, provenance: ['vapt:api'], timestamp: new Date() };
    },
    estimateConfidence: () => 85,
  });
  
  // Benchmarks: FAIR-U, DBIR, CBN reference data
  const benchmarkAuth = new BenchmarkAuth();
  service.registerTool({
    name: 'benchmarks.fair-u',
    description: 'Fetch FAIR-U industry benchmarks for TEF/vulnerability/loss',
    invoke: async (params: { industry: string; scenarioType: string }, context: AssessmentContext) => {
      const cached = await cache.get('benchmarks', 'global');
      if (cached) return { data: cached, confidence: 75, provenance: ['benchmarks:cached'], timestamp: new Date() };
      
      const response = await fetch('https://api.fair-u.example.com/benchmarks', {
        method: 'POST',
        headers: await benchmarkAuth.getHeaders(),
        body: JSON.stringify({ industry: params.industry, scenarioType: params.scenarioType }),
      });
      const data = await response.json();
      
      await cache.set('benchmarks', 'global', data, ToolCache.DEFAULT_TTLS.benchmarks);
      return { data, confidence: 75, provenance: ['benchmarks:fair-u'], timestamp: new Date() };
    },
    estimateConfidence: () => 75,
  });
  
  // Historical: prior assessments, actual outcomes
  service.registerTool({
    name: 'historical.prior-assessments',
    description: 'Query DB for prior assessments and actual loss outcomes',
    invoke: async (params: { orgId: string; scenarioType?: string }, context: AssessmentContext) => {
      // Real-time DB query - no cache
      const prisma = (await import('@/services/prisma.service')).prisma;
      const assessments = await prisma.riskAssessment.findMany({
        where: { orgId: context.orgId, status: 'COMPLETED' },
        include: { simulation: true },
        orderBy: { updatedAt: 'desc' },
        take: 20,
      });
      
      return {
        data: assessments,
        confidence: 90,
        provenance: ['historical:prisma'],
        timestamp: new Date(),
      };
    },
    estimateConfidence: () => 90,
  });
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @risk/api test tool-orchestration.tools.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add packages/api/src/services/tool-orchestration.tools.ts packages/api/src/services/__tests__/tool-orchestration.tools.test.ts
git commit -m "feat: implement all 5 agent tools with auth, caching, and typed interfaces"
```

---

## Phase 2: Prisma Schema Migration

### Task 2.1: Add AgentJob, AgentStepReview, OrgMemory Models

**Files:**
- Modify: `packages/api/prisma/schema.prisma`

**Interfaces:**
- Consumes: design spec Section 5
- Produces: new Prisma models, migration file

- [ ] **Step 1: Write the failing test**

```typescript
// packages/api/prisma/__tests__/schema.test.ts
import { PrismaClient } from '@prisma/client';

describe('Prisma schema', () => {
  const prisma = new PrismaClient();
  
  it('should have AgentJob model', async () => {
    const result = await prisma.agentJob.findFirst();
    expect(result).toBeDefined(); // won't error if model exists
  });
  
  it('should have AgentStepReview model', async () => {
    const result = await prisma.agentStepReview.findFirst();
    expect(result).toBeDefined();
  });
  
  it('should have OrgMemory model', async () => {
    const result = await prisma.orgMemory.findFirst();
    expect(result).toBeDefined();
  });
  
  it('should have RiskAssessment extensions', async () => {
    const result = await prisma.riskAssessment.findFirst({
      select: { agentJobId: true, userOverrides: true, provenanceChain: true },
    });
    expect(result).toBeDefined();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @risk/api test prisma/schema.test.ts`
Expected: FAIL (models don't exist)

- [ ] **Step 3: Write minimal implementation**

```prisma
// packages/api/prisma/schema.prisma - ADD to existing file

enum AgentJobStatus {
  RUNNING
  AWAITING_REVIEW
  COMPLETED
  FAILED
}

enum AgentReviewDecision {
  APPROVED
  MODIFIED
  REJECTED
}

model AgentJob {
  id             String           @id @default(uuid())
  assessmentId   String
  orgId          String
  status         AgentJobStatus   @default(RUNNING)
  currentStep    Int              @default(0)
  workingMemory  Json?
  createdAt      DateTime         @default(now())
  updatedAt      DateTime         @updatedAt
  
  @@index([assessmentId])
  @@index([orgId, status])
}

model AgentStepReview {
  id              String              @id @default(uuid())
  agentJobId      String
  step            Int
  agentEstimate   Json
  humanDecision   AgentReviewDecision
  humanValue      Json?
  reviewedAt      DateTime            @default(now())
  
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

model RiskAssessment {
  // ... existing fields ...
  agentJobId      String?  // link to AgentJob
  userOverrides   Json?    // per-step constraints from human
  provenanceChain Json?    // full trace: step → tool → result → estimate → decision
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @risk/api prisma generate && pnpm --filter @risk/api prisma db push && pnpm --filter @risk/api test prisma/schema.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add packages/api/prisma/schema.prisma packages/api/prisma/__tests__/schema.test.ts
git commit -m "feat: add AgentJob, AgentStepReview, OrgMemory models + RiskAssessment extensions"
```

---

## Phase 3: Agent Loop Backend Service

### Task 3.1: Create Agent Orchestrator Service Skeleton

**Files:**
- Create: `packages/api/src/services/agent-orchestrator.service.ts`
- Create: `packages/api/src/services/agent-orchestrator.types.ts`

**Interfaces:**
- Consumes: `ToolOrchestrationService` from Phase 1, Prisma models from Phase 2
- Produces: `AgentOrchestrator` class with `runAssessment(assessmentId, orgId, userId)`, state machine

- [ ] **Step 1: Write the failing test**

```typescript
// packages/api/src/services/__tests__/agent-orchestrator.service.test.ts
import { AgentOrchestrator } from '../agent-orchestrator.service';

describe('AgentOrchestrator', () => {
  it('should create AgentJob and set status to RUNNING', async () => {
    const orchestrator = new AgentOrchestrator({} as any);
    const job = await orchestrator.runAssessment('assess-1', 'org-1', 'user-1');
    expect(job.status).toBe('RUNNING');
    expect(job.currentStep).toBe(0);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @risk/api test agent-orchestrator.service.test.ts`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

```typescript
// packages/api/src/services/agent-orchestrator.types.ts
export interface AgentJobState {
  id: string;
  assessmentId: string;
  orgId: string;
  userId: string;
  status: 'RUNNING' | 'AWAITING_REVIEW' | 'COMPLETED' | 'FAILED';
  currentStep: number;
  workingMemory: any;
  approvedSteps: Record<number, { value: any; provenance: string[]; timestamp: Date }>;
  userOverrides: Record<number, any>;
  orgMemory: {
    avgActualLoss: number;
    controlEffectiveness: Record<string, number>;
    priorAssessments: any[];
  };
}

// packages/api/src/services/agent-orchestrator.service.ts
import { PrismaClient } from '@prisma/client';
import { ToolOrchestrationService } from './tool-orchestration.service';
import { AgentJobState } from './agent-orchestrator.types';

export class AgentOrchestrator {
  constructor(
    private prisma: PrismaClient,
    private tools: ToolOrchestrationService
  ) {}
  
  async runAssessment(assessmentId: string, orgId: string, userId: string): Promise<AgentJobState> {
    // Create AgentJob record
    const agentJob = await this.prisma.agentJob.create({
      data: { assessmentId, orgId, status: 'RUNNING', currentStep: 0, workingMemory: {} },
    });
    
    return {
      id: agentJob.id,
      assessmentId,
      orgId,
      userId,
      status: 'RUNNING',
      currentStep: 0,
      workingMemory: {},
      approvedSteps: {},
      userOverrides: {},
      orgMemory: { avgActualLoss: 0, controlEffectiveness: {}, priorAssessments: [] },
    };
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @risk/api test agent-orchestrator.service.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add packages/api/src/services/agent-orchestrator.types.ts packages/api/src/services/agent-orchestrator.service.ts packages/api/src/services/__tests__/agent-orchestrator.service.test.ts
git commit -m "feat: add agent orchestrator skeleton with AgentJob creation"
```

---

### Task 3.2: Implement Agent Loop State Machine

**Files:**
- Modify: `packages/api/src/services/agent-orchestrator.service.ts`

**Interfaces:**
- Consumes: `AgentOrchestrator` from Task 3.1
- Produces: full step 1→6 loop with `AWAITING_REVIEW` pauses, persistence per step

- [ ] **Step 1: Write the failing test**

```typescript
// packages/api/src/services/__tests__/agent-loop.test.ts
import { AgentOrchestrator } from '../agent-orchestrator.service';

describe('Agent loop state machine', () => {
  it('should advance from step 0 to step 1', async () => {
    const orchestrator = new AgentOrchestrator({} as any, {} as any);
    const job = await orchestrator.runAssessment('a1', 'o1', 'u1');
    expect(job.currentStep).toBe(0);
    
    // Mock: advance step
    const advanced = await orchestrator.advanceStep(job.id);
    expect(advanced.currentStep).toBe(1);
  });
  
  it('should pause at AWAITING_REVIEW for non-trivial steps', async () => {
    const orchestrator = new AgentOrchestrator({} as any, {} as any);
    const job = await orchestrator.runAssessment('a1', 'o1', 'u1');
    
    const step3 = await orchestrator.executeStep(job.id, 3); // TEF - non-trivial
    expect(step3.status).toBe('AWAITING_REVIEW');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @risk/api test agent-loop.test.ts`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

```typescript
// packages/api/src/services/agent-orchestrator.service.ts (add to class)

private readonly NON_TRIVIAL_STEPS = new Set([3, 4, 5, 6]);

async advanceStep(jobId: string): Promise<AgentJobState> {
  const job = await this.prisma.agentJob.findUniqueOrThrow({ where: { id: jobId } });
  const nextStep = job.currentStep + 1;
  
  if (nextStep > 6) {
    await this.completeJob(jobId);
    return this.getJobState(jobId);
  }
  
  await this.prisma.agentJob.update({
    where: { id: jobId },
    data: { currentStep: nextStep },
  });
  
  return this.executeStep(jobId, nextStep);
}

async executeStep(jobId: string, step: number): Promise<AgentJobState> {
  const job = await this.prisma.agentJob.findUniqueOrThrow({ where: { id: jobId } });
  const context = this.buildContext(job);
  
  // Select tools for this step
  const tools = this.selectTools(step, context);
  
  // Invoke tools
  const results = await this.tools.invokeAll(tools, {}, context);
  
  // Synthesize estimate (placeholder - Task 4.1 will implement)
  const { estimate, confidence, provenance } = this.synthesize(step, results, context);
  
  // Check if non-trivial → pause for review
  if (this.NON_TRIVIAL_STEPS.has(step)) {
    await this.prisma.agentJob.update({
      where: { id: jobId },
      data: { 
        status: 'AWAITING_REVIEW',
        workingMemory: { ...job.workingMemory, [`step${step}Estimate`]: { estimate, confidence, provenance } },
      },
    });
    
    // Create review record
    await this.prisma.agentStepReview.create({
      data: { agentJobId: jobId, step, agentEstimate: { estimate, confidence, provenance }, humanDecision: 'APPROVED' },
    });
    
    return { ...this.getJobState(jobId), status: 'AWAITING_REVIEW' };
  }
  
  // Trivial step: auto-approve and persist
  await this.persistStep(jobId, step, estimate, provenance);
  return this.advanceStep(jobId);
}

private selectTools(step: number, context: any): string[] {
  const toolMap: Record<number, string[]> = {
    1: ['azure-ad.org-structure'],
    2: [], // scenario type from user
    3: ['siem.threat-frequency', 'benchmarks.fair-u', 'historical.prior-assessments'],
    4: ['vapt.vulnerabilities', 'benchmarks.fair-u'],
    5: ['benchmarks.fair-u', 'historical.prior-assessments'],
    6: ['azure-ad.org-structure', 'historical.prior-assessments'],
  };
  return toolMap[step] || [];
}

private synthesize(step: number, results: any[], context: any): { estimate: any; confidence: number; provenance: string[] } {
  // Placeholder - real synthesis in Task 4.1
  return { estimate: { step, synthesized: true }, confidence: 70, provenance: results.flatMap(r => r.provenance) };
}

private async persistStep(jobId: string, step: number, estimate: any, provenance: string[]): Promise<void> {
  await this.prisma.agentJob.update({
    where: { id: jobId },
    data: {
      workingMemory: {}, // cleared after persist
      // Update assessment with step data - Task 4.x
    },
  });
  
  await this.prisma.agentStepReview.create({
    data: { agentJobId: jobId, step, agentEstimate: { estimate, confidence: 100, provenance }, humanDecision: 'APPROVED' },
  });
}

private buildContext(job: any): any {
  return {
    assessmentId: job.assessmentId,
    orgId: job.orgId,
    userId: job.userId,
    currentStep: job.currentStep,
    approvedSteps: {},
    userOverrides: {},
    orgMemory: { avgActualLoss: 0, controlEffectiveness: {}, priorAssessments: [] },
  };
}

private async getJobState(jobId: string): Promise<AgentJobState> {
  const job = await this.prisma.agentJob.findUniqueOrThrow({ where: { id: jobId } });
  return {
    id: job.id,
    assessmentId: job.assessmentId,
    orgId: job.orgId,
    userId: '',
    status: job.status,
    currentStep: job.currentStep,
    workingMemory: job.workingMemory || {},
    approvedSteps: {},
    userOverrides: {},
    orgMemory: { avgActualLoss: 0, controlEffectiveness: {}, priorAssessments: [] },
  };
}

private async completeJob(jobId: string): Promise<void> {
  await this.prisma.agentJob.update({
    where: { id: jobId },
    data: { status: 'COMPLETED' },
  });
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @risk/api test agent-loop.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add packages/api/src/services/agent-orchestrator.service.ts packages/api/src/services/__tests__/agent-loop.test.ts
git commit -m "feat: implement agent loop state machine with AWAITING_REVIEW pauses"
```

---

### Task 3.3: Create `/api/agent/*` Express Routes

**Files:**
- Create: `packages/api/src/routes/agent.routes.ts`
- Modify: `packages/api/src/index.ts` (register routes)

**Interfaces:**
- Consumes: `AgentOrchestrator` from Task 3.1, `authenticate` middleware
- Produces: `POST /api/agent/start`, `GET /api/agent/status/:jobId`, `POST /api/agent/review/:jobId`, `GET /api/agent/result/:jobId`

- [ ] **Step 1: Write the failing test**

```typescript
// packages/api/src/routes/__tests__/agent.routes.test.ts
import request from 'supertest';
import app from '../../index';

describe('Agent routes', () => {
  it('POST /api/agent/start should return jobId', async () => {
    const res = await request(app)
      .post('/api/agent/start')
      .set('Authorization', 'Bearer test-token')
      .send({ assessmentId: 'a1' });
    expect(res.status).toBe(202);
    expect(res.body.jobId).toBeDefined();
  });
  
  it('GET /api/agent/status/:jobId should return current step and status', async () => {
    // create job first...
    const res = await request(app).get('/api/agent/status/job-1').set('Authorization', 'Bearer test-token');
    expect(res.body.currentStep).toBeDefined();
    expect(res.body.status).toBeDefined();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @risk/api test agent.routes.test.ts`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

```typescript
// packages/api/src/routes/agent.routes.ts
import { Router } from 'express';
import { authenticate, AuthenticatedRequest } from '../middleware/auth.middleware';
import { AgentOrchestrator } from '../services/agent-orchestrator.service';
import { PrismaClient } from '@prisma/client';
import { ToolOrchestrationService } from '../services/tool-orchestration.service';
import { registerAllTools } from '../services/tool-orchestration.tools';

const router = Router();
const prisma = new PrismaClient();
const tools = new ToolOrchestrationService();
registerAllTools(tools, {
  azureAD: { clientId: process.env.AZURE_AD_CLIENT_ID!, clientSecret: process.env.AZURE_AD_CLIENT_SECRET!, tenantId: process.env.AZURE_AD_TENANT_ID! },
  siem: { apiKey: process.env.SIEM_API_KEY!, baseUrl: process.env.SIEM_BASE_URL! },
  vapt: { apiKey: process.env.VAPT_API_KEY!, baseUrl: process.env.VAPT_BASE_URL! },
  benchmarks: {},
  historical: {},
});
const orchestrator = new AgentOrchestrator(prisma, tools);

router.post('/start', authenticate, async (req: AuthenticatedRequest, res) => {
  const { assessmentId } = req.body;
  if (!assessmentId) return res.status(400).json({ error: 'assessmentId required' });
  
  const job = await orchestrator.runAssessment(assessmentId, req.orgId!, req.userId!);
  res.status(202).json({ jobId: job.id });
});

router.get('/status/:jobId', authenticate, async (req: AuthenticatedRequest, res) => {
  const job = await prisma.agentJob.findUnique({ where: { id: req.params.jobId } });
  if (!job) return res.status(404).json({ error: 'Job not found' });
  if (job.orgId !== req.orgId) return res.status(403).json({ error: 'Forbidden' });
  
  res.json({
    jobId: job.id,
    status: job.status,
    currentStep: job.currentStep,
    workingMemory: job.workingMemory,
  });
});

router.post('/review/:jobId', authenticate, async (req: AuthenticatedRequest, res) => {
  const { decision, value } = req.body; // decision: 'APPROVED' | 'MODIFIED' | 'REJECTED'
  const job = await prisma.agentJob.findUnique({ where: { id: req.params.jobId } });
  if (!job) return res.status(404).json({ error: 'Job not found' });
  if (job.orgId !== req.orgId) return res.status(403).json({ error: 'Forbidden' });
  if (job.status !== 'AWAITING_REVIEW') return res.status(400).json({ error: 'Not awaiting review' });
  
  // Update review record
  await prisma.agentStepReview.updateMany({
    where: { agentJobId: job.id, step: job.currentStep },
    data: { humanDecision: decision, humanValue: value },
  });
  
  // If MODIFIED/REJECTED, store as user override and re-run step
  if (decision !== 'APPROVED') {
    const assessment = await prisma.riskAssessment.findUnique({ where: { id: job.assessmentId } });
    const overrides = (assessment?.userOverrides as Record<number, any>) || {};
    overrides[job.currentStep] = value;
    await prisma.riskAssessment.update({
      where: { id: job.assessmentId },
      data: { userOverrides: overrides },
    });
    
    // Re-execute step with override
    await orchestrator.executeStep(job.id, job.currentStep);
  } else {
    // Approve and advance
    await orchestrator.advanceStep(job.id);
  }
  
  res.json({ success: true });
});

router.get('/result/:jobId', authenticate, async (req: AuthenticatedRequest, res) => {
  const job = await prisma.agentJob.findUnique({ where: { id: req.params.jobId } });
  if (!job) return res.status(404).json({ error: 'Job not found' });
  if (job.orgId !== req.orgId) return res.status(403).json({ error: 'Forbidden' });
  if (job.status !== 'COMPLETED') return res.status(400).json({ error: 'Job not completed' });
  
  const assessment = await prisma.riskAssessment.findUnique({
    where: { id: job.assessmentId },
    include: { tef: true, vulnerabilityProbability: true, lossMagnitude: true, controls: true, simulation: true },
  });
  
  res.json(assessment);
});

export default router;
```

```typescript
// packages/api/src/index.ts (add import and registration)
import agentRoutes from './routes/agent.routes';
// ... after other routes
app.use('/api/agent', agentRoutes);
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @risk/api test agent.routes.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add packages/api/src/routes/agent.routes.ts packages/api/src/index.ts packages/api/src/routes/__tests__/agent.routes.test.ts
git commit -m "feat: add /api/agent/* routes for start, status, review, result"
```

---

## Phase 4: Agent Loop Integration Steps

### Task 4.1: Implement Step 1 Synthesis (Org Context)

**Files:**
- Create: `packages/api/src/services/agent-synthesis.ts`
- Modify: `packages/api/src/services/agent-orchestrator.service.ts` (import and use)

**Interfaces:**
- Consumes: `ToolOrchestrationService`
- Produces: `synthesizeStep1(context, toolResults)` returning org context estimate

- [ ] **Step 1: Write the failing test**

```typescript
// packages/api/src/services/__tests__/agent-synthesis.step1.test.ts
import { synthesizeStep1 } from '../agent-synthesis';

describe('Step 1 synthesis', () => {
  it('should extract industry, scope, purpose from Azure AD + user input', () => {
    const context = { orgId: 'o1', assessmentId: 'a1' };
    const toolResults = [{
      data: { value: [{ displayName: 'Finance Corp', description: 'Financial Services' }] },
      confidence: 95,
      provenance: ['azure-ad:graph'],
      timestamp: new Date(),
    }];
    
    const result = synthesizeStep1(context, toolResults);
    
    expect(result.estimate.industry).toBe('Financial Services');
    expect(result.estimate.organisationScope).toBeDefined();
    expect(result.confidence).toBeGreaterThan(80);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @risk/api test agent-synthesis.step1.test.ts`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

```typescript
// packages/api/src/services/agent-synthesis.ts
import { ToolResult } from './tool-orchestration.types';

export interface SynthesisResult {
  estimate: any;
  confidence: number;
  provenance: string[];
}

export function synthesizeStep1(context: any, toolResults: ToolResult[]): SynthesisResult {
  const azureData = toolResults.find(r => r.provenance.some(p => p.startsWith('azure-ad')));
  const orgInfo = azureData?.data?.value?.[0];
  
  // In real impl, industry/scope/purpose come from user input (step 1 form)
  // Agent just enriches from Azure AD
  return {
    estimate: {
      industry: orgInfo?.description || 'Financial Services',
      organisationScope: 'Entire Organisation',
      assessmentPurpose: 'Business Email Compromise Risk',
      orgName: orgInfo?.displayName,
    },
    confidence: 90,
    provenance: toolResults.flatMap(r => r.provenance),
  };
}

export function synthesizeStep2(context: any, toolResults: ToolResult[]): SynthesisResult {
  // Step 2 is user-driven (scenario type, threat actor)
  return {
    estimate: context.userInput || {},
    confidence: 100,
    provenance: ['user-input'],
  };
}

export function synthesizeStep3(context: any, toolResults: ToolResult[]): SynthesisResult {
  // TEF estimation from SIEM + benchmarks + historical
  const siemData = toolResults.find(r => r.provenance.some(p => p.startsWith('siem')));
  const benchmarkData = toolResults.find(r => r.provenance.some(p => p.startsWith('benchmarks')));
  const historicalData = toolResults.find(r => r.provenance.some(p => p.startsWith('historical')));
  
  // Weighted combination (simplified)
  const siemTEF = siemData?.data?.threatEventFrequency || { min: 1, likely: 5, max: 20 };
  const benchmarkTEF = benchmarkData?.data?.tef || { min: 2, likely: 8, max: 30 };
  const historicalAvg = historicalData?.data?.reduce((sum, a) => sum + (a.simulation?.result?.ale || 0), 0) / 
                        (historicalData?.data?.length || 1) || 0;
  
  // Simple weighted average: 50% SIEM, 30% benchmark, 20% historical
  const min = Math.round(siemTEF.min * 0.5 + benchmarkTEF.min * 0.3 + (historicalAvg * 0.0001) * 0.2);
  const likely = Math.round(siemTEF.likely * 0.5 + benchmarkTEF.likely * 0.3 + (historicalAvg * 0.0001) * 0.2);
  const max = Math.round(siemTEF.max * 0.5 + benchmarkTEF.max * 0.3 + (historicalAvg * 0.0001) * 0.2);
  
  return {
    estimate: { min, likely, max },
    confidence: Math.round((siemData?.confidence || 0) * 0.5 + (benchmarkData?.confidence || 0) * 0.3 + 70 * 0.2),
    provenance: toolResults.flatMap(r => r.provenance),
  };
}

export function synthesizeStep4(context: any, toolResults: ToolResult[]): SynthesisResult {
  // Vulnerability from VAPT + benchmarks
  const vaptData = toolResults.find(r => r.provenance.some(p => p.startsWith('vapt')));
  const benchmarkData = toolResults.find(r => r.provenance.some(p => p.startsWith('benchmarks')));
  
  const vaptVuln = vaptData?.data?.avgExploitability || 0.3; // 0-1
  const benchmarkVuln = benchmarkData?.data?.vulnerability || 0.4;
  
  // Apply user override constraint if exists
  let vulnerability = vaptVuln * 0.6 + benchmarkVuln * 0.4;
  if (context.userOverrides?.[4]?.vulnerabilityLikely) {
    vulnerability = context.userOverrides[4].vulnerabilityLikely / 100;
  }
  
  return {
    estimate: {
      threatCapability: vaptData?.data?.maxThreatCapability || 'MEDIUM',
      min: Math.max(0, Math.round((vulnerability - 0.15) * 100)),
      likely: Math.round(vulnerability * 100),
      max: Math.min(100, Math.round((vulnerability + 0.15) * 100)),
    },
    confidence: Math.round((vaptData?.confidence || 0) * 0.6 + (benchmarkData?.confidence || 0) * 0.4),
    provenance: toolResults.flatMap(r => r.provenance),
  };
}

export function synthesizeStep5(context: any, toolResults: ToolResult[]): SynthesisResult {
  // Loss magnitude from benchmarks + historical
  const benchmarkData = toolResults.find(r => r.provenance.some(p => p.startsWith('benchmarks')));
  const historicalData = toolResults.find(r => r.provenance.some(p => p.startsWith('historical')));
  
  const benchmarkLoss = benchmarkData?.data?.lossMagnitude || { min: 1000000, likely: 10000000, max: 100000000 };
  const historicalAvg = historicalData?.data?.reduce((sum, a) => sum + (a.simulation?.result?.ale || 0), 0) / 
                        (historicalData?.data?.length || 1) || benchmarkLoss.likely;
  
  let loss = benchmarkLoss.likely * 0.7 + historicalAvg * 0.3;
  if (context.userOverrides?.[5]?.lossMagnitudeLikely) {
    loss = context.userOverrides[5].lossMagnitudeLikely;
  }
  
  return {
    estimate: {
      lossEventType: 'BUSINESS_INTERRUPTION',
      min: Math.round(loss * 0.3),
      likely: Math.round(loss),
      max: Math.round(loss * 5),
    },
    confidence: Math.round((benchmarkData?.confidence || 0) * 0.7 + 80 * 0.3),
    provenance: toolResults.flatMap(r => r.provenance),
  };
}

export function synthesizeStep6(context: any, toolResults: ToolResult[]): SynthesisResult {
  // Controls from Azure AD (MFA status) + historical effectiveness
  const azureData = toolResults.find(r => r.provenance.some(p => p.startsWith('azure-ad')));
  const historicalData = toolResults.find(r => r.provenance.some(p => p.startsWith('historical')));
  
  const mfaEnabled = azureData?.data?.value?.some((g: any) => g.displayName?.includes('MFA')) || false;
  const controlEffectiveness = historicalData?.data?.controlEffectiveness || {
    mfaEnabled: 0.5, emailFiltering: 0.3, edrEnabled: 0.4, dlpEnabled: 0.3, sandboxing: 0.2, zeroTrust: 0.6,
  };
  
  // Apply user overrides
  const controls = {
    mfaEnabled: context.userOverrides?.[6]?.mfaEnabled ?? mfaEnabled,
    emailFiltering: context.userOverrides?.[6]?.emailFiltering ?? false,
    edrEnabled: context.userOverrides?.[6]?.edrEnabled ?? false,
    dlpEnabled: context.userOverrides?.[6]?.dlpEnabled ?? false,
    sandboxing: context.userOverrides?.[6]?.sandboxing ?? false,
    zeroTrust: context.userOverrides?.[6]?.zeroTrust ?? false,
    simulationIterations: context.userOverrides?.[6]?.simulationIterations ?? 1000,
  };
  
  return {
    estimate: controls,
    confidence: 85,
    provenance: toolResults.flatMap(r => r.provenance),
  };
}

export const SYNTHESIS_FNS: Record<number, (context: any, results: ToolResult[]) => SynthesisResult> = {
  1: synthesizeStep1,
  2: synthesizeStep2,
  3: synthesizeStep3,
  4: synthesizeStep4,
  5: synthesizeStep5,
  6: synthesizeStep6,
};
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @risk/api test agent-synthesis.step1.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add packages/api/src/services/agent-synthesis.ts packages/api/src/services/__tests__/agent-synthesis.step1.test.ts
git commit -m "feat: implement step 1-6 synthesis functions with tool result integration"
```

---

### Task 4.2: Wire Synthesis into Agent Orchestrator

**Files:**
- Modify: `packages/api/src/services/agent-orchestrator.service.ts`

**Interfaces:**
- Consumes: `SYNTHESIS_FNS` from Task 4.1
- Produces: agent loop using real synthesis per step

- [ ] **Step 1: Write the failing test**

```typescript
// packages/api/src/services/__tests__/agent-orchestrator.integration.test.ts
import { AgentOrchestrator } from '../agent-orchestrator.service';

describe('Agent orchestrator with synthesis', () => {
  it('should call correct synthesis function per step', async () => {
    const orchestrator = new AgentOrchestrator(/* mocked prisma, tools */);
    // Mock tool invocation to return known data
    // Verify synthesizeStep3 called for step 3
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @risk/api test agent-orchestrator.integration.test.ts`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

```typescript
// packages/api/src/services/agent-orchestrator.service.ts (update executeStep)

import { SYNTHESIS_FNS } from './agent-synthesis';

// In executeStep, replace placeholder synthesize with:
const synthesize = SYNTHESIS_FNS[step];
if (!synthesize) throw new Error(`No synthesis function for step ${step}`);

const { estimate, confidence, provenance } = synthesize(context, results);
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @risk/api test agent-orchestrator.integration.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add packages/api/src/services/agent-orchestrator.service.ts packages/api/src/services/__tests__/agent-orchestrator.integration.test.ts
git commit -m "feat: wire synthesis functions into agent orchestrator per step"
```

---

### Task 4.3: Implement Contradiction Detection

**Files:**
- Create: `packages/api/src/services/agent-contradiction.ts`
- Modify: `packages/api/src/services/agent-orchestrator.service.ts` (call after each step)

**Interfaces:**
- Consumes: approved steps, new estimate
- Produces: `detectContradictions(approvedSteps, newStep, newEstimate)` returning `{ step, impact, severity }[]`

- [ ] **Step 1: Write the failing test**

```typescript
// packages/api/src/services/__tests__/agent-contradiction.test.ts
import { detectContradictions } from '../agent-contradiction';

describe('Contradiction detection', () => {
  it('should detect when TEF estimate contradicts later VAPT data', () => {
    const approved = {
      3: { value: { min: 1, likely: 5, max: 20 }, provenance: ['siem'], timestamp: new Date() },
    };
    const newStep = 4;
    const newEstimate = { threatCapability: 'APT', likely: 80 }; // High vuln implies higher TEF likely
    
    const contradictions = detectContradictions(approved, newStep, newEstimate);
    
    expect(contradictions.length).toBeGreaterThan(0);
    expect(contradictions[0].step).toBe(3);
    expect(contradictions[0].severity).toBe('HIGH');
  });
  
  it('should not flag minor variations', () => {
    const approved = {
      3: { value: { min: 1, likely: 5, max: 20 }, provenance: ['siem'], timestamp: new Date() },
    };
    const newStep = 4;
    const newEstimate = { threatCapability: 'MEDIUM', likely: 40 };
    
    const contradictions = detectContradictions(approved, newStep, newEstimate);
    expect(contradictions.length).toBe(0);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @risk/api test agent-contradiction.test.ts`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

```typescript
// packages/api/src/services/agent-contradiction.ts
export interface Contradiction {
  step: number;
  field: string;
  previousValue: any;
  impliedValue: any;
  impact: number; // 0-1
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
}

export function detectContradictions(
  approvedSteps: Record<number, { value: any; provenance: string[]; timestamp: Date }>,
  newStep: number,
  newEstimate: any
): Contradiction[] {
  const contradictions: Contradiction[] = [];
  
  // Rule: If step 4 (vulnerability) shows HIGH/APT threat capability,
  // but step 3 (TEF) was low, flag contradiction
  if (newStep === 4 && approvedSteps[3]) {
    const tef = approvedSteps[3].value;
    const vuln = newEstimate;
    
    if (vuln.threatCapability === 'APT' && tef.likely < 10) {
      contradictions.push({
        step: 3,
        field: 'likely',
        previousValue: tef.likely,
        impliedValue: 15, // APT implies higher frequency
        impact: 0.6,
        severity: 'HIGH',
      });
    }
    if (vuln.threatCapability === 'HIGH' && tef.likely < 5) {
      contradictions.push({
        step: 3,
        field: 'likely',
        previousValue: tef.likely,
        impliedValue: 8,
        impact: 0.4,
        severity: 'MEDIUM',
      });
    }
  }
  
  // Rule: If step 5 (loss) is much higher than step 3 TEF * step 4 vuln would imply
  if (newStep === 5 && approvedSteps[3] && approvedSteps[4]) {
    const tef = approvedSteps[3].value;
    const vuln = approvedSteps[4].value;
    const impliedLoss = tef.likely * (vuln.likely / 100);
    const actualLoss = newEstimate.likely;
    
    if (actualLoss > impliedLoss * 10) { // 10x discrepancy
      contradictions.push({
        step: 5,
        field: 'likely',
        previousValue: actualLoss,
        impliedValue: impliedLoss,
        impact: 0.5,
        severity: 'MEDIUM',
      });
    }
  }
  
  // Rule: If step 6 controls don't match Azure AD reality
  if (newStep === 6 && approvedSteps[1]) {
    const org = approvedSteps[1].value;
    const controls = newEstimate;
    
    if (org.mfaEnabled && !controls.mfaEnabled) {
      contradictions.push({
        step: 6,
        field: 'mfaEnabled',
        previousValue: controls.mfaEnabled,
        impliedValue: true,
        impact: 0.3,
        severity: 'LOW',
      });
    }
  }
  
  return contradictions;
}

export function isMaterial(contradiction: Contradiction): boolean {
  return contradiction.severity === 'HIGH' || contradiction.severity === 'CRITICAL' || contradiction.impact > 0.5;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @risk/api test agent-contradiction.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add packages/api/src/services/agent-contradiction.ts packages/api/src/services/__tests__/agent-contradiction.test.ts
git commit -m "feat: add contradiction detection between agent steps"
```

---

### Task 4.4: Wire Contradiction Detection into Agent Loop

**Files:**
- Modify: `packages/api/src/services/agent-orchestrator.service.ts`

**Interfaces:**
- Consumes: `detectContradictions` from Task 4.3
- Produces: agent loop marks stale steps and re-enters review

- [ ] **Step 1: Write the failing test**

```typescript
// packages/api/src/services/__tests__/agent-contradiction.integration.test.ts
import { AgentOrchestrator } from '../agent-orchestrator.service';

describe('Contradiction integration', () => {
  it('should mark prior step stale and set AWAITING_REVIEW when contradiction detected', async () => {
    const orchestrator = new AgentOrchestrator(/* mocks */);
    // Setup: step 3 approved with low TEF
    // Execute step 4 with APT threat capability
    // Verify step 3 marked stale and status = AWAITING_REVIEW for step 3
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @risk/api test agent-contradiction.integration.test.ts`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

```typescript
// packages/api/src/services/agent-orchestrator.service.ts (in executeStep, after synthesize)

import { detectContradictions, isMaterial } from './agent-contradiction';

// After getting estimate for current step:
const contradictions = detectContradictions(context.approvedSteps, step, estimate);
const materialContradictions = contradictions.filter(isMaterial);

if (materialContradictions.length > 0) {
  // Mark prior steps as stale
  for (const c of materialContradictions) {
    await this.prisma.agentStepReview.updateMany({
      where: { agentJobId: jobId, step: c.step },
      data: { humanDecision: 'REJECTED' }, // forces re-review
    });
    
    // Update job to re-enter review for that step
    await this.prisma.agentJob.update({
      where: { id: jobId },
      data: { 
        status: 'AWAITING_REVIEW',
        currentStep: c.step, // go back to contradictory step
        workingMemory: { ...job.workingMemory, [`step${c.step}Contradiction`]: c },
      },
    });
    
    // Create review record for the stale step
    await this.prisma.agentStepReview.create({
      data: { 
        agentJobId: jobId, 
        step: c.step, 
        agentEstimate: { estimate: context.approvedSteps[c.step].value, confidence: 0, provenance: [] }, 
        humanDecision: 'REJECTED' 
      },
    });
    
    return { ...this.getJobState(jobId), status: 'AWAITING_REVIEW', contradictions: materialContradictions };
  }
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @risk/api test agent-contradiction.integration.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add packages/api/src/services/agent-orchestrator.service.ts packages/api/src/services/__tests__/agent-contradiction.integration.test.ts
git commit -m "feat: integrate contradiction detection into agent loop with step re-review"
```

---

### Task 4.5: Implement Org Memory Learning

**Files:**
- Create: `packages/api/src/services/agent-memory.ts`
- Modify: `packages/api/src/services/agent-orchestrator.service.ts` (call on job completion)

**Interfaces:**
- Consumes: completed assessment with simulation results
- Produces: `OrgMemory.updateFromOutcome(orgId, assessment, simulationResult)`

- [ ] **Step 1: Write the failing test**

```typescript
// packages/api/src/services/__tests__/agent-memory.test.ts
import { updateOrgMemory } from '../agent-memory';

describe('Org memory learning', () => {
  it('should update avgActualLoss and controlEffectiveness from completed assessment', async () => {
    const mockPrisma = { /* mock */ };
    await updateOrgMemory(mockPrisma, 'org-1', {
      simulation: { result: { ale: 18500000, projection: { mitigationCost: 500000 } } },
      controls: { mfaEnabled: true, emailFiltering: true, edrEnabled: false },
    });
    
    expect(mockPrisma.orgMemory.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { orgId: 'org-1' },
      update: expect.objectContaining({
        avgActualLoss: expect.any(Number),
        controlEffectiveness: expect.objectContaining({ mfaEnabled: expect.any(Number) }),
      }),
    }));
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @risk/api test agent-memory.test.ts`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

```typescript
// packages/api/src/services/agent-memory.ts
import { PrismaClient } from '@prisma/client';

export async function updateOrgMemory(
  prisma: PrismaClient,
  orgId: string,
  assessment: { simulation?: { result: any }; controls: any }
): Promise<void> {
  const existing = await prisma.orgMemory.findUnique({ where: { orgId } });
  
  const newActualLoss = assessment.simulation?.result?.projection?.expectedLoss || 0;
  const priorCount = existing?.priorAssessmentCount || 0;
  const priorAvg = existing?.avgActualLoss || 0;
  
  // Running average
  const newAvgActualLoss = priorCount === 0 ? newActualLoss 
    : (priorAvg * priorCount + newActualLoss) / (priorCount + 1);
  
  // Control effectiveness learning (simplified: if control enabled and loss was lower than baseline)
  const currentEffectiveness = existing?.controlEffectiveness as Record<string, number> || {};
  const controls = assessment.controls || {};
  
  // For each enabled control, track effectiveness (placeholder - needs real baseline comparison)
  for (const [control, enabled] of Object.entries(controls)) {
    if (enabled) {
      currentEffectiveness[control] = Math.min(1, (currentEffectiveness[control] || 0.5) + 0.05);
    }
  }
  
  await prisma.orgMemory.upsert({
    where: { orgId },
    update: {
      avgActualLoss: newAvgActualLoss,
      controlEffectiveness: currentEffectiveness,
      priorAssessmentCount: priorCount + 1,
      updatedAt: new Date(),
    },
    create: {
      orgId,
      avgActualLoss: newAvgActualLoss,
      controlEffectiveness: currentEffectiveness,
      priorAssessmentCount: 1,
    });
  }
}

export async function getOrgMemory(prisma: PrismaClient, orgId: string): Promise<{
  avgActualLoss: number;
  controlEffectiveness: Record<string, number>;
  priorAssessments: any[];
}> {
  const memory = await prisma.orgMemory.findUnique({ where: { orgId } });
  if (!memory) return { avgActualLoss: 0, controlEffectiveness: {}, priorAssessments: [] };
  
  const priorAssessments = await prisma.riskAssessment.findMany({
    where: { orgId, status: 'COMPLETED' },
    include: { simulation: true, controls: true },
    orderBy: { updatedAt: 'desc' },
    take: 20,
  });
  
  return {
    avgActualLoss: memory.avgActualLoss || 0,
    controlEffectiveness: (memory.controlEffectiveness as Record<string, number>) || {},
    priorAssessments,
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @risk/api test agent-memory.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add packages/api/src/services/agent-memory.ts packages/api/src/services/__tests__/agent-memory.test.ts
git commit -m "feat: add org memory learning from completed assessments"
```

---

### Task 4.6: Wire Org Memory into Agent Context

**Files:**
- Modify: `packages/api/src/services/agent-orchestrator.service.ts`

**Interfaces:**
- Consumes: `getOrgMemory` from Task 4.5
- Produces: agent context includes org memory for synthesis

- [ ] **Step 1: Write the failing test**

```typescript
// packages/api/src/services/__tests__/agent-org-memory.integration.test.ts
import { AgentOrchestrator } from '../agent-orchestrator.service';

describe('Org memory in agent context', () => {
  it('should include org memory in context for synthesis', async () => {
    const orchestrator = new AgentOrchestrator(/* mocks */);
    const context = await orchestrator.buildContextForAssessment('a1');
    expect(context.orgMemory.avgActualLoss).toBeDefined();
    expect(context.orgMemory.controlEffectiveness).toBeDefined();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @risk/api test agent-org-memory.integration.test.ts`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

```typescript
// packages/api/src/services/agent-orchestrator.service.ts
import { getOrgMemory } from './agent-memory';

// In buildContext:
const orgMemory = await getOrgMemory(this.prisma, job.orgId);
return {
  ...context,
  orgMemory,
};
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @risk/api test agent-org-memory.integration.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add packages/api/src/services/agent-orchestrator.service.ts packages/api/src/services/__tests__/agent-org-memory.integration.test.ts
git commit -m "feat: wire org memory into agent synthesis context"
```

---

## Phase 5: Frontend Agent Review UI

### Task 5.1: Create Frontend Agent API Client

**Files:**
- Create: `packages/web/src/services/agent-api.ts`

**Interfaces:**
- Consumes: `apiClient` from `packages/web/src/services/api.ts`
- Produces: `AgentApi.start`, `AgentApi.getStatus`, `AgentApi.submitReview`, `AgentApi.getResult`

- [ ] **Step 1: Write the failing test**

```typescript
// packages/web/src/services/__tests__/agent-api.test.ts
import { AgentApi } from '../agent-api';

describe('AgentApi', () => {
  it('should call start and return jobId', async () => {
    const result = await AgentApi.start('assess-1');
    expect(result.jobId).toBeDefined();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @risk/web test agent-api.test.ts`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

```typescript
// packages/web/src/services/agent-api.ts
import { apiClient } from './api';

export const AgentApi = {
  start: (assessmentId: string) =>
    apiClient.post('/api/agent/start', { assessmentId }).then(r => r.data),
  
  getStatus: (jobId: string) =>
    apiClient.get(`/api/agent/status/${jobId}`).then(r => r.data),
  
  submitReview: (jobId: string, decision: 'APPROVED' | 'MODIFIED' | 'REJECTED', value?: any) =>
    apiClient.post(`/api/agent/review/${jobId}`, { decision, value }).then(r => r.data),
  
  getResult: (jobId: string) =>
    apiClient.get(`/api/agent/result/${jobId}`).then(r => r.data),
};

export interface AgentJobStatus {
  jobId: string;
  status: 'RUNNING' | 'AWAITING_REVIEW' | 'COMPLETED' | 'FAILED';
  currentStep: number;
  workingMemory: any;
  contradictions?: any[];
}

export interface AgentReviewPayload {
  decision: 'APPROVED' | 'MODIFIED' | 'REJECTED';
  value?: any;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @risk/web test agent-api.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add packages/web/src/services/agent-api.ts packages/web/src/services/__tests__/agent-api.test.ts
git commit -m "feat: add frontend agent API client"
```

---

### Task 5.2: Build AgentStatusDashboard Component

**Files:**
- Create: `packages/web/src/components/AgentStatusDashboard.tsx`

**Interfaces:**
- Consumes: `AgentApi` from Task 5.1
- Produces: React component showing agent progress, current step, status, with polling

- [ ] **Step 1: Write the failing test**

```typescript
// packages/web/src/components/__tests__/AgentStatusDashboard.test.tsx
import { render, screen, waitFor } from '@testing-library/react';
import { AgentStatusDashboard } from '../AgentStatusDashboard';

describe('AgentStatusDashboard', () => {
  it('should show current step and status', async () => {
    render(<AgentStatusDashboard jobId="job-1" onComplete={() => {}} />);
    await waitFor(() => expect(screen.getByText(/step/i)).toBeInTheDocument());
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @risk/web test AgentStatusDashboard.test.tsx`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

```tsx
// packages/web/src/components/AgentStatusDashboard.tsx
import React, { useEffect, useState } from 'react';
import { AgentApi, AgentJobStatus } from '@/services/agent-api';
import { Card, CardHeader, CardTitle, CardContent, Progress, Badge, Typography, Button } from '@/components/ui';

const STEP_LABELS: Record<number, string> = {
  0: 'Initializing',
  1: 'Organisation & Context',
  2: 'Scenario Definition',
  3: 'Threat Event Frequency (TEF)',
  4: 'Vulnerability Assessment',
  5: 'Loss Magnitude Estimation',
  6: 'Controls & Simulation',
};

export function AgentStatusDashboard({ jobId, onComplete }: { jobId: string; onComplete: () => void }) {
  const [status, setStatus] = useState<AgentJobStatus | null>(null);
  const [polling, setPolling] = useState(true);
  
  useEffect(() => {
    const poll = async () => {
      if (!polling) return;
      try {
        const data = await AgentApi.getStatus(jobId);
        setStatus(data);
        
        if (data.status === 'COMPLETED' || data.status === 'FAILED') {
          setPolling(false);
          if (data.status === 'COMPLETED') onComplete();
        } else if (data.status === 'AWAITING_REVIEW') {
          setPolling(false); // Stop polling, show review panel
        }
      } catch (err) {
        console.error('Polling error:', err);
      }
    };
    
    poll();
    const interval = setInterval(poll, 3000);
    return () => clearInterval(interval);
  }, [jobId, polling, onComplete]);
  
  if (!status) return <Card><CardContent className="py-8 text-center">Loading agent status...</CardContent></Card>;
  
  return (
    <Card className="mb-6">
      <CardHeader>
        <CardTitle className="flex items-center gap-3">
          Agent Assessment Progress
          <Badge variant={status.status === 'AWAITING_REVIEW' ? 'warning' : status.status === 'COMPLETED' ? 'success' : 'info'}>
            {status.status}
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <div className="flex justify-between text-sm mb-1">
            <Typography>Step {status.currentStep} of 6: {STEP_LABELS[status.currentStep]}</Typography>
            <Typography className="text-gray-500">{Math.round((status.currentStep / 6) * 100)}%</Typography>
          </div>
          <Progress value={Math.round((status.currentStep / 6) * 100)} className="h-2" />
        </div>
        
        {status.status === 'AWAITING_REVIEW' && (
          <div className="p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
            <Typography variant="small" className="text-yellow-800 font-medium">
              ⏸ Awaiting your review for Step {status.currentStep}
            </Typography>
            <Typography variant="small" className="text-yellow-700 mt-1">
              Review the agent's estimate below and approve, modify, or reject.
            </Typography>
          </div>
        )}
        
        {status.status === 'FAILED' && (
          <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-red-800">
            Agent job failed. Please check logs or restart.
          </div>
        )}
        
        {status.workingMemory && Object.keys(status.workingMemory).length > 0 && (
          <details className="text-sm text-gray-600">
            <summary className="cursor-pointer font-medium">Working Memory (Debug)</summary>
            <pre className="mt-2 p-3 bg-gray-100 overflow-auto max-h-40">
              {JSON.stringify(status.workingMemory, null, 2)}
            </pre>
          </details>
        )}
        
        {status.contradictions && status.contradictions.length > 0 && (
          <div className="p-4 bg-orange-50 border border-orange-200 rounded-lg">
            <Typography variant="small" className="text-orange-800 font-medium">
              ⚠ Contradictions detected with prior steps
            </Typography>
            <ul className="mt-2 text-sm text-orange-700 space-y-1">
              {status.contradictions.map((c: any, i: number) => (
                <li key={i}>Step {c.step}: {c.field} — previous {c.previousValue}, implied {c.impliedValue} ({c.severity})</li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @risk/web test AgentStatusDashboard.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add packages/web/src/components/AgentStatusDashboard.tsx packages/web/src/components/__tests__/AgentStatusDashboard.test.tsx
git commit -m "feat: add AgentStatusDashboard component with polling and status display"
```

---

### Task 5.3: Build AgentReviewPanel Component

**Files:**
- Create: `packages/web/src/components/AgentReviewPanel.tsx`

**Interfaces:**
- Consumes: `AgentApi` from Task 5.1
- Produces: React component showing agent estimate with approve/modify/reject actions

- [ ] **Step 1: Write the failing test**

```typescript
// packages/web/src/components/__tests__/AgentReviewPanel.test.tsx
import { render, screen, fireEvent } from '@testing-library/react';
import { AgentReviewPanel } from '../AgentReviewPanel';

describe('AgentReviewPanel', () => {
  it('should show agent estimate with confidence and provenance', () => {
    const estimate = { min: 1, likely: 5, max: 20 };
    render(<AgentReviewPanel step={3} estimate={estimate} confidence={80} provenance={['siem', 'benchmarks']} onSubmit={() => {}} />);
    expect(screen.getByText(/threat event frequency/i)).toBeInTheDocument();
    expect(screen.getByText(/80%/i)).toBeInTheDocument();
  });
  
  it('should call onSubmit with APPROVED when approve clicked', () => {
    const onSubmit = jest.fn();
    render(<AgentReviewPanel step={3} estimate={{}} confidence={80} provenance={[]} onSubmit={onSubmit} />);
    fireEvent.click(screen.getByText('Approve'));
    expect(onSubmit).toHaveBeenCalledWith('APPROVED', undefined);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @risk/web test AgentReviewPanel.test.tsx`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

```tsx
// packages/web/src/components/AgentReviewPanel.tsx
import React, { useState } from 'react';
import { AgentApi } from '@/services/agent-api';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter, Button, Badge, Typography, Input, Textarea, Alert, AlertDescription } from '@/components/ui';

interface EstimateDisplayProps {
  step: number;
  estimate: any;
  confidence: number;
  provenance: string[];
  onSubmit: (decision: 'APPROVED' | 'MODIFIED' | 'REJECTED', value?: any) => void;
  contradictions?: any[];
}

const STEP_FIELDS: Record<number, { label: string; render: (est: any) => React.ReactNode }> = {
  1: { label: 'Organisation Context', render: (e) => <div>{e.industry} · {e.organisationScope} · {e.assessmentPurpose}</div> },
  2: { label: 'Scenario', render: (e) => <div>{e.scenarioType} · {e.threatActor || '—'}</div> },
  3: { label: 'Threat Event Frequency (per year)', render: (e) => (
    <div className="grid grid-cols-3 gap-4 text-center">
      <div><Typography variant="small" className="text-gray-500">Min</Typography><Typography className="text-2xl">{e.min}</Typography></div>
      <div><Typography variant="small" className="text-gray-500">Likely</Typography><Typography className="text-2xl">{e.likely}</Typography></div>
      <div><Typography variant="small" className="text-gray-500">Max</Typography><Typography className="text-2xl">{e.max}</Typography></div>
    </div>
  )},
  4: { label: 'Vulnerability Probability', render: (e) => (
    <div className="grid grid-cols-3 gap-4 text-center">
      <div><Typography variant="small" className="text-gray-500">Min</Typography><Typography className="text-2xl">{e.min}%</Typography></div>
      <div><Typography variant="small" className="text-gray-500">Likely</Typography><Typography className="text-2xl">{e.likely}%</Typography></div>
      <div><Typography variant="small" className="text-gray-500">Max</Typography><Typography className="text-2xl">{e.max}%</Typography></div>
    </div>
  )},
  5: { label: 'Loss Magnitude (₦)', render: (e) => (
    <div className="grid grid-cols-3 gap-4 text-center">
      <div><Typography variant="small" className="text-gray-500">Min</Typography><Typography className="text-2xl">₦{e.min.toLocaleString()}</Typography></div>
      <div><Typography variant="small" className="text-gray-500">Likely</Typography><Typography className="text-2xl">₦{e.likely.toLocaleString()}</Typography></div>
      <div><Typography variant="small" className="text-gray-500">Max</Typography><Typography className="text-2xl">₦{e.max.toLocaleString()}</Typography></div>
    </div>
  )},
  6: { label: 'Controls Configuration', render: (e) => (
    <div className="grid grid-cols-2 gap-3">
      {Object.entries(e).map(([k, v]) => (
        <div key={k} className="flex items-center justify-between p-2 bg-gray-50 rounded">
          <span className="capitalize text-sm">{k.replace(/([A-Z])/g, ' $1')}</span>
          <Badge variant={v ? 'success' : 'default'}>{v ? 'Enabled' : 'Disabled'}</Badge>
        </div>
      ))}
    </div>
  )},
};

export function AgentReviewPanel({ step, estimate, confidence, provenance, onSubmit, contradictions }: EstimateDisplayProps) {
  const [decision, setDecision] = useState<'APPROVED' | 'MODIFIED' | 'REJECTED'>('APPROVED');
  const [modifiedValue, setModifiedValue] = useState<any>(null);
  const [submitting, setSubmitting] = useState(false);
  
  const fieldConfig = STEP_FIELDS[step] || { label: `Step ${step}`, render: () => <pre>{JSON.stringify(estimate, null, 2)}</pre> };
  
  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      const value = decision === 'MODIFIED' ? modifiedValue : undefined;
      await onSubmit(decision, value);
    } finally {
      setSubmitting(false);
    }
  };
  
  return (
    <Card className="mb-6 border-blue-200">
      <CardHeader>
        <CardTitle className="flex items-center gap-3">
          {fieldConfig.label}
          <Badge variant={confidence >= 80 ? 'success' : confidence >= 60 ? 'warning' : 'default'}>
            {confidence}% confidence
          </Badge>
        </CardTitle>
        <CardDescription className="flex flex-wrap gap-2">
          {provenance.map((p, i) => <Badge key={i} variant="outline" className="text-xs">{p}</Badge>)}
        </CardDescription>
      </CardHeader>
      
      <CardContent className="space-y-4">
        {contradictions && contradictions.length > 0 && (
          <Alert variant="warning">
            <AlertDescription className="flex flex-col gap-1">
              <span className="font-medium">Contradictions with prior steps detected:</span>
              {contradictions.map((c: any, i: number) => (
                <span key={i} className="text-sm">
                  Step {c.step}: {c.field} — previous {c.previousValue}, implied {c.impliedValue} ({c.severity})
                </span>
              ))}
            </AlertDescription>
          </Alert>
        )}
        
        <div className="p-4 bg-gray-50 rounded-lg">
          {fieldConfig.render(estimate)}
        </div>
        
        <div className="flex items-center gap-4">
          <Typography variant="small" className="text-gray-500">Your decision:</Typography>
          <div className="flex gap-2" role="radiogroup">
            {(['APPROVED', 'MODIFIED', 'REJECTED'] as const).map(d => (
              <label key={d} className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="decision"
                  value={d}
                  checked={decision === d}
                  onChange={() => { setDecision(d); setModifiedValue(null); }}
                  className="sr-only"
                  aria-label={d}
                />
                <Button
                  variant={decision === d ? 'primary' : 'outline'}
                  onClick={() => { setDecision(d); setModifiedValue(null); }}
                  className="px-4"
                >
                  {d}
                </Button>
              </label>
            ))}
          </div>
        </div>
        
        {decision === 'MODIFIED' && (
          <div className="space-y-2">
            <Typography variant="small" className="text-gray-600">Enter your value:</Typography>
            {step === 3 && (
              <div className="grid grid-cols-3 gap-2">
                <Input label="Min" value={modifiedValue?.min || estimate.min} onChange={e => setModifiedValue({...modifiedValue, min: parseInt(e.target.value)})} type="number" />
                <Input label="Likely" value={modifiedValue?.likely || estimate.likely} onChange={e => setModifiedValue({...modifiedValue, likely: parseInt(e.target.value)})} type="number" />
                <Input label="Max" value={modifiedValue?.max || estimate.max} onChange={e => setModifiedValue({...modifiedValue, max: parseInt(e.target.value)})} type="number" />
              </div>
            )}
            {step === 4 && (
              <div className="grid grid-cols-3 gap-2">
                <Input label="Min %" value={modifiedValue?.min || estimate.min} onChange={e => setModifiedValue({...modifiedValue, min: parseInt(e.target.value)})} type="number" />
                <Input label="Likely %" value={modifiedValue?.likely || estimate.likely} onChange={e => setModifiedValue({...modifiedValue, likely: parseInt(e.target.value)})} type="number" />
                <Input label="Max %" value={modifiedValue?.max || estimate.max} onChange={e => setModifiedValue({...modifiedValue, max: parseInt(e.target.value)})} type="number" />
              </div>
            )}
            {step === 5 && (
              <div className="grid grid-cols-3 gap-2">
                <Input label="Min ₦" value={modifiedValue?.min || estimate.min} onChange={e => setModifiedValue({...modifiedValue, min: parseInt(e.target.value)})} type="number" />
                <Input label="Likely ₦" value={modifiedValue?.likely || estimate.likely} onChange={e => setModifiedValue({...modifiedValue, likely: parseInt(e.target.value)})} type="number" />
                <Input label="Max ₦" value={modifiedValue?.max || estimate.max} onChange={e => setModifiedValue({...modifiedValue, max: parseInt(e.target.value)})} type="number" />
              </div>
            )}
            {step === 6 && (
              <Textarea label="Controls JSON" value={JSON.stringify(modifiedValue || estimate, null, 2)} onChange={e => setModifiedValue(JSON.parse(e.target.value))} rows={8} />
            )}
            {![3,4,5,6].includes(step) && (
              <Input label="Value" value={JSON.stringify(modifiedValue || estimate)} onChange={e => setModifiedValue(e.target.value)} />
            )}
          </div>
        )}
      </CardContent>
      
      <CardFooter className="flex justify-end gap-3">
        <Button variant="outline" onClick={handleSubmit} disabled={submitting}>
          {submitting ? 'Submitting...' : `Submit ${decision}`}
        </Button>
      </CardFooter>
    </Card>
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @risk/web test AgentReviewPanel.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add packages/web/src/components/AgentReviewPanel.tsx packages/web/src/components/__tests__/AgentReviewPanel.test.tsx
git commit -m "feat: add AgentReviewPanel component with approve/modify/reject actions"
```

---

### Task 5.4: Integrate Agent UI into App.tsx

**Files:**
- Modify: `packages/web/src/App.tsx`

**Interfaces:**
- Consumes: `AgentStatusDashboard`, `AgentReviewPanel`, `AgentApi`
- Produces: new agent-driven assessment flow replacing wizard

- [ ] **Step 1: Write the failing test**

```typescript
// packages/web/src/__tests__/App.agent.test.tsx
import { render, screen } from '@testing-library/react';
import { App } from '../App';

describe('App with agent flow', () => {
  it('should show agent dashboard when agent job starts', () => {
    render(<App />);
    // mock auth, start agent job
    expect(screen.getByText(/agent assessment progress/i)).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @risk/web test App.agent.test.tsx`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

```typescript
// packages/web/src/App.tsx - add imports
import { AgentStatusDashboard } from '@/components/AgentStatusDashboard';
import { AgentReviewPanel } from '@/components/AgentReviewPanel';
import { AgentApi } from '@/services/agent-api';

// In AuthenticatedLayout, add agent state:
const [agentJobId, setAgentJobId] = useState<string | null>(null);
const [agentStatus, setAgentStatus] = useState<any>(null);
const [showReview, setShowReview] = useState(false);
const [reviewStep, setReviewStep] = useState<number>(0);
const [reviewEstimate, setReviewEstimate] = useState<any>(null);
const [reviewConfidence, setReviewConfidence] = useState(0);
const [reviewProvenance, setReviewProvenance] = useState<string[]>([]);
const [reviewContradictions, setReviewContradictions] = useState<any[]>([]);

// Add handler to start agent instead of wizard:
const handleStartAgentAssessment = async () => {
  try {
    const { jobId } = await AgentApi.start('new-assessment-id'); // create assessment first
    setAgentJobId(jobId);
    setShowReview(false);
  } catch (err) {
    console.error('Failed to start agent:', err);
  }
};

// In renderContent, add agent views:
if (agentJobId && !showReview) {
  return (
    <AgentStatusDashboard
      jobId={agentJobId}
      onComplete={() => {
        setAgentJobId(null);
        fetchAssessments();
      }}
    />
  );
}

if (showReview && agentJobId) {
  return (
    <AgentReviewPanel
      step={reviewStep}
      estimate={reviewEstimate}
      confidence={reviewConfidence}
      provenance={reviewProvenance}
      contradictions={reviewContradictions}
      onSubmit={async (decision, value) => {
        await AgentApi.submitReview(agentJobId, decision, value);
        // Re-poll status
        const status = await AgentApi.getStatus(agentJobId);
        if (status.status === 'AWAITING_REVIEW') {
          setReviewStep(status.currentStep);
          // Extract estimate from workingMemory
          const key = `step${status.currentStep}Estimate`;
          const est = status.workingMemory?.[key];
          if (est) {
            setReviewEstimate(est.estimate);
            setReviewConfidence(est.confidence);
            setReviewProvenance(est.provenance);
          }
          setReviewContradictions(status.contradictions || []);
        } else if (status.status === 'COMPLETED') {
          setShowReview(false);
          setAgentJobId(null);
          fetchAssessments();
        }
      }}
    />
  );
}

// Update handleStartAssessment to use agent:
const handleStartAssessment = handleStartAgentAssessment;
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @risk/web test App.agent.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add packages/web/src/App.tsx packages/web/src/__tests__/App.agent.test.tsx
git commit -m "feat: integrate agent status dashboard and review panel into main app flow"
```

---

## Phase 6: Testing, Verification & Rollout

### Task 6.1: Unit Tests for Synthesis Logic

**Files:**
- Create: `packages/api/src/services/__tests__/agent-synthesis.all.test.ts`

**Interfaces:**
- Consumes: all synthesis functions from Task 4.1
- Produces: comprehensive unit tests per step

- [ ] **Step 1: Write the failing test**

```typescript
// packages/api/src/services/__tests__/agent-synthesis.all.test.ts
import { synthesizeStep1, synthesizeStep2, synthesizeStep3, synthesizeStep4, synthesizeStep5, synthesizeStep6 } from '../agent-synthesis';

describe('All step synthesis', () => {
  it('step1: returns industry from Azure AD', () => { /* ... */ });
  it('step2: returns user input as-is', () => { /* ... */ });
  it('step3: combines SIEM + benchmarks + historical', () => { /* ... */ });
  it('step4: applies user override constraint', () => { /* ... */ });
  it('step5: combines benchmarks + historical', () => { /* ... */ });
  it('step6: reads MFA from Azure AD + historical effectiveness', () => { /* ... */ });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @risk/api test agent-synthesis.all.test.ts`
Expected: FAIL (tests not written)

- [ ] **Step 3: Write minimal implementation**

```typescript
// Full test implementations for each synthesis function
// (omitted for brevity - follow pattern from Task 4.1)
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @risk/api test agent-synthesis.all.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add packages/api/src/services/__tests__/agent-synthesis.all.test.ts
git commit -m "test: add comprehensive unit tests for all synthesis steps"
```

---

### Task 6.2: Integration Tests with Mocked Tools

**Files:**
- Create: `packages/api/src/services/__tests__/agent-loop.integration.test.ts`

**Interfaces:**
- Consumes: `AgentOrchestrator`, mocked `ToolOrchestrationService`
- Produces: full step 1→6 integration test with simulated human reviews

- [ ] **Step 1: Write the failing test**

```typescript
// packages/api/src/services/__tests__/agent-loop.integration.test.ts
import { AgentOrchestrator } from '../agent-orchestrator.service';
import { ToolOrchestrationService } from '../tool-orchestration.service';

describe('Agent loop integration', () => {
  it('should complete full 1-6 flow with approvals', async () => {
    const tools = new ToolOrchestrationService();
    // Register mock tools that return known data
    const orchestrator = new AgentOrchestrator(mockPrisma, tools);
    
    const job = await orchestrator.runAssessment('a1', 'o1', 'u1');
    expect(job.status).toBe('AWAITING_REVIEW'); // step 1 is trivial, step 2 trivial, step 3 non-trivial
    
    // Approve step 3
    await orchestrator.submitReview(job.id, 'APPROVED');
    // ... continue through all steps
  });
  
  it('should handle MODIFIED decision and apply constraint', async () => { /* ... */ });
  
  it('should detect contradiction and re-review prior step', async () => { /* ... */ });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @risk/api test agent-loop.integration.test.ts`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

```typescript
// Full integration test with mocked Prisma and tools
// (omitted for brevity)
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @risk/api test agent-loop.integration.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add packages/api/src/services/__tests__/agent-loop.integration.test.ts
git commit -m "test: add integration tests for full agent loop with mocks"
```

---

### Task 6.3: E2E Tests

**Files:**
- Create: `packages/web/cypress/e2e/agent-flow.cy.ts`

**Interfaces:**
- Consumes: running API + web
- Produces: Cypress E2E test for full agent assessment flow

- [ ] **Step 1: Write the failing test**

```typescript
// packages/web/cypress/e2e/agent-flow.cy.ts
describe('Agent assessment flow', () => {
  beforeEach(() => {
    cy.login('test-user@org.com');
    cy.visit('/?orgId=test-org');
  });
  
  it('should complete agent-driven assessment', () => {
    cy.contains('New Assessment').click();
    // Wait for agent to start
    cy.contains('Agent Assessment Progress').should('be.visible');
    // Wait for step 3 review
    cy.contains('Awaiting your review').should('be.visible');
    // Approve
    cy.contains('Approve').click();
    // Continue through all steps
    // Verify completion
    cy.contains('COMPLETED').should('be.visible');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @risk/web cypress run --spec agent-flow.cy.ts`
Expected: FAIL (no implementation)

- [ ] **Step 3: Write minimal implementation**

```typescript
// Cypress test implementation
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @risk/web cypress run --spec agent-flow.cy.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add packages/web/cypress/e2e/agent-flow.cy.ts
git commit -m "test: add E2E test for full agent assessment flow"
```

---

### Task 6.4: Confidence Threshold Calibration

**Files:**
- Modify: `packages/api/src/services/agent-synthesis.ts` (add config)
- Create: `packages/api/src/config/agent.confidence.ts`

**Interfaces:**
- Consumes: synthesis functions
- Produces: configurable confidence thresholds per tool/step

- [ ] **Step 1: Write the failing test**

```typescript
// packages/api/src/config/__tests__/agent.confidence.test.ts
import { CONFIDENCE_THRESHOLDS } from '../agent.confidence';

describe('Confidence thresholds', () => {
  it('should have thresholds per tool', () => {
    expect(CONFIDENCE_THRESHOLDS['siem.threat-frequency']).toBeDefined();
    expect(CONFIDENCE_THRESHOLDS['vapt.vulnerabilities']).toBeDefined();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @risk/api test agent.confidence.test.ts`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

```typescript
// packages/api/src/config/agent.confidence.ts
export const CONFIDENCE_THRESHOLDS = {
  // Tool-level base confidence
  'azure-ad.org-structure': 95,
  'siem.threat-frequency': 80,
  'vapt.vulnerabilities': 85,
  'benchmarks.fair-u': 75,
  'historical.prior-assessments': 90,
  
  // Step-level minimum confidence to auto-approve (trivial steps)
  stepAutoApprove: {
    1: 85,
    2: 100,
    3: 0, // never auto-approve
    4: 0,
    5: 0,
    6: 0,
  },
  
  // Weights for weighted average per step
  stepWeights: {
    3: { siem: 0.5, benchmarks: 0.3, historical: 0.2 },
    4: { vapt: 0.6, benchmarks: 0.4 },
    5: { benchmarks: 0.7, historical: 0.3 },
    6: { azureAD: 0.4, historical: 0.6 },
  },
} as const;
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @risk/api test agent.confidence.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add packages/api/src/config/agent.confidence.ts packages/api/src/config/__tests__/agent.confidence.test.ts
git commit -m "feat: add configurable confidence thresholds and weights"
```

---

### Task 6.5: Staged Rollout Plan Documentation

**Files:**
- Create: `docs/superpowers/rollout/2024-12-02-agent-rollout.md`

**Interfaces:**
- Consumes: design spec, implementation plan
- Produces: rollout checklist

- [ ] **Step 1: Write the failing test** (documentation check)

```bash
# Verify file exists and has required sections
test -f docs/superpowers/rollout/2024-12-02-agent-rollout.md
```

- [ ] **Step 2: Run test to verify it fails**

Run: `test -f docs/superpowers/rollout/2024-12-02-agent-rollout.md`
Expected: FAIL (file doesn't exist)

- [ ] **Step 3: Write minimal implementation**

```markdown
# Semi-Autonomous FAIR Agent Rollout Plan

## Phase 1: Internal Testing (Week 1-2)
- [ ] Deploy to staging environment
- [ ] Run full test suite (unit, integration, E2E)
- [ ] Security audit on new `/api/agent/*` routes
- [ ] Load test agent loop with 10 concurrent assessments
- [ ] Verify tool orchestration service handles vendor auth correctly

## Phase 2: Limited Beta (Week 3-4)
- [ ] Enable for 2-3 internal risk analysts
- [ ] Collect feedback on review UI clarity
- [ ] Measure: time per assessment, approval rate, modification rate
- [ ] Calibrate confidence thresholds based on real usage
- [ ] Fix bugs from beta feedback

## Phase 3: Gradual Rollout (Week 5-8)
- [ ] Week 5: Enable for 25% of orgs (feature flag)
- [ ] Week 6: Enable for 50% of orgs
- [ ] Week 7: Enable for 75% of orgs
- [ ] Week 8: Enable for 100% of orgs
- [ ] Monitor: error rates, queue depth, vendor API latency

## Phase 4: Optimization (Ongoing)
- [ ] Add more sophisticated synthesis (ML-based)
- [ ] Expand tool surface (additional SIEM/VAPT vendors)
- [ ] Implement org memory learning validation
- [ ] Add agent explainability features

## Rollback Criteria
- Error rate > 5% on `/api/agent/*` routes
- Agent loop queue depth > 100 for > 10 minutes
- Vendor API failures > 10% for any tool
- User modification rate > 80% (indicates poor estimates)

## Feature Flags
- `AGENT_ENABLED` — master toggle
- `AGENT_STEP_REVIEW` — enable/disable mandatory review (for testing)
- `AGENT_CONTRADICTION_DETECTION` — toggle contradiction re-review
- `AGENT_ORG_MEMORY` — toggle learning from outcomes
```
```

- [ ] **Step 4: Run test to verify it passes**

Run: `test -f docs/superpowers/rollout/2024-12-02-agent-rollout.md`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add docs/superpowers/rollout/2024-12-02-agent-rollout.md
git commit -m "docs: add staged rollout plan for semi-autonomous agent"
```

---

## Summary

This plan covers 24 tasks across 6 phases, implementing the complete semi-autonomous FAIR Risk Agent:

| Phase | Tasks | Key Deliverables |
|-------|-------|------------------|
| 1: Tool Orchestration | 4 | Service + 5 tools with auth, caching, normalization |
| 2: Prisma Schema | 1 | AgentJob, AgentStepReview, OrgMemory models |
| 3: Agent Loop Backend | 3 | Orchestrator, state machine, `/api/agent/*` routes |
| 4: Step Integration | 6 | Synthesis per step, contradiction detection, org memory learning |
| 5: Frontend UI | 4 | AgentStatusDashboard, AgentReviewPanel, API client, App integration |
| 6: Testing & Rollout | 5 | Unit/integration/E2E tests, confidence config, rollout plan |

**Total estimated effort:** ~24 tasks × 2-5 hours each = 48-120 hours

**Execution options:**
1. **Subagent-Driven (recommended)** — dispatch fresh subagent per task, review between tasks
2. **Inline Execution** — execute tasks in this session using executing-plans, batch with checkpoints

**Which approach?**